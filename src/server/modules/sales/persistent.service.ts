import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { TenantSession } from "@/types/role";
import { getPrisma } from "@/server/shared/database/prisma";
import { addDecimalStrings, compareDecimalStrings, subtractDecimalStrings } from "@/server/modules/finance/decimal";
import { FinanceServiceError } from "@/server/modules/finance/errors";

type SalesLineInput = { productId: string; quantity: string | number; unitPrice: string | number };

function requireText(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) throw new FinanceServiceError(400, "INVALID_INPUT", `${field} is required.`);
  return value.trim();
}

async function lockBalance(tx: Prisma.TransactionClient, organizationId: string, warehouseId: string, productId: string): Promise<string> {
  await tx.$executeRaw`INSERT INTO "InventoryBalance" ("organizationId", "productId", "warehouseId", "quantity", "updatedAt") VALUES (${organizationId}, ${productId}, ${warehouseId}, 0, NOW()) ON CONFLICT ("organizationId", "productId", "warehouseId") DO NOTHING`;
  const rows = await tx.$queryRaw<Array<{ quantity: unknown }>>`SELECT "quantity"::text AS "quantity" FROM "InventoryBalance" WHERE "organizationId" = ${organizationId} AND "warehouseId" = ${warehouseId} AND "productId" = ${productId} FOR UPDATE`;
  return String(rows[0]?.quantity ?? "0.0000");
}

async function reservedElsewhere(tx: Prisma.TransactionClient, organizationId: string, warehouseId: string, productId: string): Promise<string> {
  const rows = await tx.$queryRaw<Array<{ quantity: unknown }>>`SELECT COALESCE(SUM(i."reservedQty"), 0)::text AS "quantity" FROM "SalesOrderItem" i JOIN "SalesOrder" o ON o."organizationId" = i."organizationId" AND o."id" = i."salesOrderId" WHERE i."organizationId" = ${organizationId} AND o."warehouseId" = ${warehouseId} AND i."productId" = ${productId} AND o."status" IN ('RESERVED', 'PACKED', 'DISPATCHED')`;
  return String(rows[0]?.quantity ?? "0.0000");
}

export function normalizeSalesOrderLines(lines: SalesLineInput[]) {
  if (!Array.isArray(lines) || !lines.length) throw new FinanceServiceError(400, "INVALID_LINES", "At least one order line is required.");
  const merged = new Map<string, { productId: string; quantity: string; unitPrice: string }>();
  for (const line of lines) {
    const productId = requireText(line.productId, "productId");
    if (!/^-?\d+(?:\.\d+)?$/.test(String(line.quantity)) || !/^-?\d+(?:\.\d+)?$/.test(String(line.unitPrice))) {
      throw new FinanceServiceError(400, "INVALID_LINE", "Quantity and unit price must be valid decimal numbers.");
    }
    const quantity = addDecimalStrings("0", String(line.quantity), 4);
    const unitPrice = addDecimalStrings("0", String(line.unitPrice), 6);
    if (compareDecimalStrings(quantity, "0", 4) <= 0 || compareDecimalStrings(unitPrice, "0", 6) < 0) throw new FinanceServiceError(400, "INVALID_LINE", "Quantities must be positive and prices cannot be negative.");
    if (merged.has(productId)) throw new FinanceServiceError(400, "DUPLICATE_PRODUCT", "Each product may appear only once per order.");
    merged.set(productId, { productId, quantity, unitPrice });
  }
  return [...merged.values()];
}

export async function listPersistentSalesOrders(organizationId: string, query?: string) {
  const prisma = getPrisma();
  return prisma.salesOrder.findMany({ where: { organizationId, ...(query ? { OR: [{ orderNumber: { contains: query, mode: "insensitive" } }, { customerName: { contains: query, mode: "insensitive" } }] } : {}) }, include: { items: { include: { product: { select: { id: true, sku: true, name: true } } } }, fulfillments: { include: { items: true }, orderBy: { createdAt: "desc" } }, warehouse: { select: { id: true, name: true, code: true } } }, orderBy: { createdAt: "desc" } });
}

export async function createPersistentSalesOrder(session: TenantSession, input: { customerName: string; customerEmail?: string; warehouseId: string; notes?: string; reserve: boolean; items: SalesLineInput[] }) {
  const organizationId = session.organizationId;
  const customerName = requireText(input.customerName, "customerName");
  const warehouseId = requireText(input.warehouseId, "warehouseId");
  const lines = normalizeSalesOrderLines(input.items);
  return getPrisma().$transaction(async (tx) => {
    const warehouse = await tx.warehouse.findUnique({ where: { organizationId_id: { organizationId, id: warehouseId } } });
    if (!warehouse || !warehouse.isActive) throw new FinanceServiceError(404, "WAREHOUSE_NOT_FOUND", "Active warehouse not found in this organization.");
    const products = await tx.product.findMany({ where: { organizationId, id: { in: lines.map((l) => l.productId) }, status: "ACTIVE" } });
    if (products.length !== lines.length) throw new FinanceServiceError(404, "PRODUCT_NOT_FOUND", "Every product must be active and belong to this organization.");
    const organization = await tx.organization.findUnique({ where: { id: organizationId }, select: { baseCurrencyCode: true } });
    const currencyCode = organization?.baseCurrencyCode ?? "USD";
    if (input.reserve) {
      for (const line of [...lines].sort((a, b) => a.productId.localeCompare(b.productId))) {
        const balance = await lockBalance(tx, organizationId, warehouseId, line.productId);
        const reserved = await reservedElsewhere(tx, organizationId, warehouseId, line.productId);
        const available = subtractDecimalStrings(balance, reserved, 4);
        if (compareDecimalStrings(available, line.quantity, 4) < 0) throw new FinanceServiceError(422, "INSUFFICIENT_STOCK", `Insufficient available inventory for ${line.productId}.`);
      }
    }
    await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE`;
    const count = await tx.salesOrder.count({ where: { organizationId } });
    const orderNumber = `SO-${new Date().getUTCFullYear()}-${String(count + 1).padStart(6, "0")}`;
    const order = await tx.salesOrder.create({ data: { organizationId, orderNumber, customerName, customerEmail: input.customerEmail?.trim() || null, warehouseId, currencyCode, orderDate: new Date(), status: input.reserve ? "RESERVED" : "PENDING", notes: input.notes?.trim() || null, createdByUserId: session.userId, items: { create: lines.map((line) => ({ organizationId, productId: line.productId, orderedQty: line.quantity, reservedQty: input.reserve ? line.quantity : "0", backorderQty: "0", unitPrice: line.unitPrice })) } }, include: { items: true } });
    await tx.auditLog.create({ data: { organizationId, actorUserId: session.userId, actorName: session.userName, actorRole: session.role, action: input.reserve ? "CREATE_AND_RESERVE_SALES_ORDER" : "CREATE_SALES_ORDER", resourceType: "SalesOrder", resourceId: order.id, status: "SUCCESS" } });
    return order;
  });
}

export async function reservePersistentSalesOrder(session: TenantSession, orderId: string) {
  return getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SalesOrder" WHERE "organizationId" = ${session.organizationId} AND "id" = ${orderId} FOR UPDATE`;
    const order = await tx.salesOrder.findUnique({ where: { organizationId_id: { organizationId: session.organizationId, id: orderId } }, include: { items: true } });
    if (!order) throw new FinanceServiceError(404, "SALES_ORDER_NOT_FOUND", "Sales order not found.");
    if (order.status !== "PENDING") throw new FinanceServiceError(409, "INVALID_STATUS_TRANSITION", "Only pending sales orders can be reserved.");
    for (const item of [...order.items].sort((a, b) => a.productId.localeCompare(b.productId))) {
      const balance = await lockBalance(tx, session.organizationId, order.warehouseId, item.productId);
      const reserved = await reservedElsewhere(tx, session.organizationId, order.warehouseId, item.productId);
      if (compareDecimalStrings(subtractDecimalStrings(balance, reserved, 4), item.orderedQty.toString(), 4) < 0) throw new FinanceServiceError(422, "INSUFFICIENT_STOCK", `Insufficient available inventory for ${item.productId}.`);
      await tx.salesOrderItem.update({ where: { organizationId_id: { organizationId: session.organizationId, id: item.id } }, data: { reservedQty: item.orderedQty, backorderQty: "0" } });
    }
    const updated = await tx.salesOrder.update({ where: { organizationId_id: { organizationId: session.organizationId, id: orderId } }, data: { status: "RESERVED" } });
    await tx.auditLog.create({ data: { organizationId: session.organizationId, actorUserId: session.userId, actorName: session.userName, actorRole: session.role, action: "RESERVE_SALES_ORDER", resourceType: "SalesOrder", resourceId: orderId, status: "SUCCESS" } });
    return updated;
  }, { isolationLevel: "Serializable" });
}

export async function cancelPersistentSalesOrder(session: TenantSession, orderId: string) {
  return getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SalesOrder" WHERE "organizationId" = ${session.organizationId} AND "id" = ${orderId} FOR UPDATE`;
    const order = await tx.salesOrder.findUnique({ where: { organizationId_id: { organizationId: session.organizationId, id: orderId } }, include: { items: true } });
    if (!order) throw new FinanceServiceError(404, "SALES_ORDER_NOT_FOUND", "Sales order not found.");
    if (["DISPATCHED", "DELIVERED", "CANCELLED"].includes(order.status)) throw new FinanceServiceError(409, "INVALID_STATUS_TRANSITION", "This sales order cannot be cancelled in its current status.");
    for (const item of order.items) await tx.salesOrderItem.update({ where: { organizationId_id: { organizationId: session.organizationId, id: item.id } }, data: { reservedQty: "0", backorderQty: subtractDecimalStrings(item.orderedQty.toString(), item.dispatchedQty.toString(), 4) } });
    const updated = await tx.salesOrder.update({ where: { organizationId_id: { organizationId: session.organizationId, id: orderId } }, data: { status: "CANCELLED" } });
    await tx.auditLog.create({ data: { organizationId: session.organizationId, actorUserId: session.userId, actorName: session.userName, actorRole: session.role, action: "CANCEL_SALES_ORDER", resourceType: "SalesOrder", resourceId: orderId, status: "SUCCESS" } });
    return updated;
  });
}

export async function recordPersistentPick(session: TenantSession, orderId: string, itemId: string, quantity: string) {
  const qty = addDecimalStrings("0", quantity, 4);
  if (compareDecimalStrings(qty, "0", 4) <= 0) throw new FinanceServiceError(400, "INVALID_QUANTITY", "Pick quantity must be positive.");
  return getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SalesOrder" WHERE "organizationId" = ${session.organizationId} AND "id" = ${orderId} FOR UPDATE`;
    const item = await tx.salesOrderItem.findFirst({ where: { organizationId: session.organizationId, salesOrderId: orderId, id: itemId }, include: { salesOrder: true } });
    if (!item) throw new FinanceServiceError(404, "SALES_ORDER_ITEM_NOT_FOUND", "Order item not found.");
    if (item.salesOrder.status !== "RESERVED" && item.salesOrder.status !== "PACKED") throw new FinanceServiceError(409, "INVALID_STATUS_TRANSITION", "Only reserved orders can be picked.");
    const next = addDecimalStrings(item.pickedQty.toString(), qty, 4);
    const remaining = subtractDecimalStrings(item.reservedQty.toString(), item.dispatchedQty.toString(), 4);
    if (compareDecimalStrings(next, remaining, 4) > 0) throw new FinanceServiceError(422, "PICK_EXCEEDS_RESERVATION", "Picked quantity exceeds the remaining reservation.");
    const updatedItem = await tx.salesOrderItem.update({ where: { organizationId_id: { organizationId: session.organizationId, id: itemId } }, data: { pickedQty: next } });
    await tx.salesOrder.update({ where: { organizationId_id: { organizationId: session.organizationId, id: orderId } }, data: { status: "PACKED" } });
    await tx.auditLog.create({ data: { organizationId: session.organizationId, actorUserId: session.userId, actorName: session.userName, actorRole: session.role, action: "PICK_SALES_ORDER_ITEM", resourceType: "SalesOrderItem", resourceId: itemId, status: "SUCCESS", metadata: { quantity: qty } } });
    return updatedItem;
  });
}
