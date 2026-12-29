import "server-only";
import { confirmSalesOrder, cancelSalesOrder } from "./sales.service";
import type { TenantSession } from "@/types/role";
import { getPrisma } from "@/server/shared/database/prisma";
import { addDecimalStrings, compareDecimalStrings, subtractDecimalStrings } from "@/server/modules/finance/decimal";
import { FinanceServiceError } from "@/server/modules/finance/errors";

type SalesLineInput = { productId: string; quantity: string | number; unitPrice: string | number };

function requireText(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) throw new FinanceServiceError(400, "INVALID_INPUT", `${field} is required.`);
  return value.trim();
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
  return getPrisma().salesOrder.findMany({
    where: { organizationId, ...(query ? { OR: [{ orderNumber: { contains: query, mode: "insensitive" } }, { customer: { name: { contains: query, mode: "insensitive" } } }] } : {}) },
    include: { customer: true, items: { include: { product: { select: { id: true, sku: true, name: true } } } }, fulfillments: { include: { items: true }, orderBy: { createdAt: "desc" } }, warehouse: { select: { id: true, name: true, code: true } } },
    orderBy: { createdAt: "desc" },
  });
}

export async function createPersistentSalesOrder(_session: TenantSession, _input: { customerName: string; customerEmail?: string; warehouseId: string; notes?: string; reserve: boolean; items: SalesLineInput[] }) {
  throw new FinanceServiceError(503, "SERVICE_UNAVAILABLE", "Use the canonical customer-linked sales order endpoint.");
}

export async function reservePersistentSalesOrder(session: TenantSession, orderId: string) {
  return confirmSalesOrder(session.organizationId, session.userId, requireText(orderId, "orderId"));
}

export async function cancelPersistentSalesOrder(session: TenantSession, orderId: string) {
  return cancelSalesOrder(session.organizationId, session.userId, requireText(orderId, "orderId"));
}

export async function recordPersistentPick(session: TenantSession, orderId: string, itemId: string, quantity: string) {
  const normalizedQuantity = addDecimalStrings("0", requireText(quantity, "quantity"), 4);
  if (compareDecimalStrings(normalizedQuantity, "0", 4) <= 0) throw new FinanceServiceError(400, "INVALID_QUANTITY", "Pick quantity must be positive.");
  const organizationId = session.organizationId;
  return getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SalesOrder" WHERE "organizationId" = ${organizationId} AND "id" = ${orderId} FOR UPDATE`;
    const item = await tx.salesOrderItem.findFirst({
      where: { organizationId, salesOrderId: orderId, id: itemId },
      include: { salesOrder: true, reservation: true },
    });
    if (!item) throw new FinanceServiceError(404, "SALES_ORDER_ITEM_NOT_FOUND", "Order item not found in this organization.");
    if (item.salesOrder.status !== "CONFIRMED") throw new FinanceServiceError(409, "INVALID_STATUS_TRANSITION", "Only confirmed, reserved sales orders can be picked.");
    const reservation = item.reservation;
    if (!reservation || reservation.organizationId !== organizationId || reservation.status !== "ACTIVE" || reservation.productId !== item.productId || reservation.warehouseId !== item.salesOrder.warehouseId || compareDecimalStrings(reservation.quantity.toString(), item.quantity.toString(), 4) !== 0) {
      throw new FinanceServiceError(409, "RESERVATION_MISMATCH", "An active matching reservation is required before picking.");
    }
    const remaining = subtractDecimalStrings(item.quantity.toString(), item.pickedQty.toString(), 4);
    if (compareDecimalStrings(normalizedQuantity, remaining, 4) > 0) throw new FinanceServiceError(422, "PICK_EXCEEDS_RESERVATION", "Picked quantity exceeds the remaining reserved quantity.");
    const pickedQty = addDecimalStrings(item.pickedQty.toString(), normalizedQuantity, 4);
    const updated = await tx.salesOrderItem.update({ where: { organizationId_id: { organizationId, id: item.id } }, data: { pickedQty } });
    await tx.auditLog.create({ data: { organizationId, actorUserId: session.userId, action: "sales.order.item.picked", entityType: "SalesOrderItem", entityId: item.id, metadata: { quantity: normalizedQuantity, pickedQty } } });
    return updated;
  }, { isolationLevel: "Serializable" });
}
