import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { parseUtcIsoDate } from "./ap-math";
import { assertFinancePermission, type VerifiedFinanceActor } from "./auth";
import { computeLayerValuation, planFifoConsumption } from "./costing-math";
import { addDecimalStrings, compareDecimalStrings, subtractDecimalStrings } from "./decimal";
import { FinanceServiceError } from "./errors";
import { resolveOpenAccountingPeriod } from "./period-guard";

function businessDate(value: string, field: string): Date {
  try { return parseUtcIsoDate(value); }
  catch { throw new FinanceServiceError(400, "INVALID_DATE", `Invalid ${field}; expected YYYY-MM-DD.`); }
}

async function lockBalance(tx: Prisma.TransactionClient, organizationId: string, warehouseId: string, productId: string) {
  await tx.$executeRaw`
    INSERT INTO "InventoryBalance" ("organizationId", "productId", "warehouseId", "quantity", "reservedQuantity", "updatedAt")
    VALUES (${organizationId}, ${productId}, ${warehouseId}, 0, 0, NOW())
    ON CONFLICT ("organizationId", "productId", "warehouseId") DO NOTHING
  `;
  const rows = await tx.$queryRaw<Array<{ quantity: string; reservedQuantity: string }>>`
    SELECT "quantity"::text AS "quantity", "reservedQuantity"::text AS "reservedQuantity"
    FROM "InventoryBalance"
    WHERE "organizationId" = ${organizationId} AND "warehouseId" = ${warehouseId} AND "productId" = ${productId}
    FOR UPDATE
  `;
  return rows[0] ?? { quantity: "0.0000", reservedQuantity: "0.0000" };
}

export interface CreateOpeningInventoryInput {
  warehouseId: string;
  productId: string;
  quantity: string;
  unitCost: string;
  currencyCode: string;
  businessDate: string;
  reference?: string;
  note?: string;
  idempotencyKey?: string;
}

export async function createOpeningInventoryCostLayer(prisma: PrismaClient, actor: VerifiedFinanceActor, input: CreateOpeningInventoryInput) {
  assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true });
  const quantity = addDecimalStrings("0", input.quantity, 4);
  const unitCost = addDecimalStrings("0", input.unitCost, 6);
  if (compareDecimalStrings(quantity, "0.0000", 4) <= 0) throw new FinanceServiceError(400, "INVALID_QUANTITY", "Opening quantity must be greater than zero.");
  if (compareDecimalStrings(unitCost, "0.000000", 6) < 0) throw new FinanceServiceError(400, "INVALID_UNIT_COST", "Opening unit cost cannot be negative.");
  const date = businessDate(input.businessDate, "businessDate");
  const currencyCode = input.currencyCode.trim().toUpperCase();
  const idempotencyKey = input.idempotencyKey?.trim() || undefined;

  return prisma.$transaction(async (tx) => {
    if (idempotencyKey) {
      const replay = await tx.inventoryCostEvent.findUnique({ where: { organizationId_idempotencyKey: { organizationId: actor.organizationId, idempotencyKey } }, include: { layer: true, stockMovement: true } });
      if (replay) return { layer: replay.layer, event: replay, movement: replay.stockMovement, idempotentReplay: true };
    }
    const [warehouse, product, currency] = await Promise.all([
      tx.warehouse.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: input.warehouseId } }, select: { id: true, isActive: true } }),
      tx.product.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: input.productId } }, select: { id: true, status: true } }),
      tx.currency.findUnique({ where: { code: currencyCode }, select: { code: true } }),
    ]);
    if (!warehouse) throw new FinanceServiceError(404, "WAREHOUSE_NOT_FOUND", "Warehouse not found in this organization.");
    if (!warehouse.isActive) throw new FinanceServiceError(422, "WAREHOUSE_INACTIVE", "Warehouse must be active.");
    if (!product) throw new FinanceServiceError(404, "PRODUCT_NOT_FOUND", "Product not found in this organization.");
    if (product.status !== "ACTIVE") throw new FinanceServiceError(422, "PRODUCT_INACTIVE", "Product must be active.");
    if (!currency) throw new FinanceServiceError(400, "UNKNOWN_CURRENCY", `Currency ${currencyCode} was not found.`);
    const organization = await tx.organization.findUnique({ where: { id: actor.organizationId }, select: { baseCurrencyCode: true } });
    if (!organization) throw new FinanceServiceError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
    if (!organization.baseCurrencyCode) throw new FinanceServiceError(422, "BASE_CURRENCY_NOT_CONFIGURED", "Configure the organization's base currency before posting an opening cost layer.");
    if (organization.baseCurrencyCode !== currencyCode) throw new FinanceServiceError(422, "BASE_CURRENCY_REQUIRED", `Opening cost must be provided in the organization's base currency (${organization.baseCurrencyCode}).`);
    const period = await resolveOpenAccountingPeriod(tx, actor.organizationId, date);
    const balance = await lockBalance(tx, actor.organizationId, input.warehouseId, input.productId);
    const nextQuantity = addDecimalStrings(balance.quantity, quantity, 4);
    const movement = await tx.stockMovement.create({ data: { organizationId: actor.organizationId, warehouseId: input.warehouseId, productId: input.productId, type: "OPENING", direction: "IN", quantity, balanceAfter: nextQuantity, reference: input.reference ?? "OPENING-BALANCE", note: input.note ?? null, idempotencyKey: idempotencyKey ? `MOV:${idempotencyKey}` : null, createdByUserId: actor.userId, businessDate: date, occurredAt: date } });
    const layer = await tx.inventoryCostLayer.create({ data: { organizationId: actor.organizationId, warehouseId: input.warehouseId, productId: input.productId, sourceType: "OPENING", sourceId: movement.id, receivedAt: date, originalQty: quantity, remainingQty: quantity, originalUnitCost: unitCost, effectiveUnitCost: unitCost, currencyCode, isClosed: false } });
    const event = await tx.inventoryCostEvent.create({ data: { organizationId: actor.organizationId, warehouseId: input.warehouseId, productId: input.productId, layerId: layer.id, eventType: "OPENING_COST", quantityDelta: quantity, unitCost, valueDelta: computeLayerValuation(quantity, unitCost), stockMovementId: movement.id, referenceType: "OPENING_BALANCE", referenceId: movement.id, idempotencyKey: idempotencyKey ?? null, businessDate: date, periodId: period?.id ?? null, note: input.note ?? null, createdByUserId: actor.userId } });
    await tx.inventoryBalance.update({ where: { organizationId_productId_warehouseId: { organizationId: actor.organizationId, productId: input.productId, warehouseId: input.warehouseId } }, data: { quantity: nextQuantity } });
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, action: "inventory.opening_cost_layer.created", entityType: "InventoryCostLayer", entityId: layer.id, metadata: { warehouseId: input.warehouseId, productId: input.productId, quantity, unitCost, currencyCode } } });
    return { layer, event, movement, idempotentReplay: false };
  });
}

export async function dispatchFulfillmentWithFifoCogs(prisma: PrismaClient, actor: VerifiedFinanceActor, input: {
  salesOrderId: string; fulfillmentNo: string; dispatchDate: string; idempotencyKey?: string;
  items: Array<{ salesOrderItemId: string; quantity: string }>;
}) {
  assertFinancePermission(actor, "SALES_FULFILLMENT_WRITE", { isMutation: true });
  const date = businessDate(input.dispatchDate, "dispatchDate");
  const fulfillmentNo = input.fulfillmentNo.trim();
  const idempotencyKey = input.idempotencyKey?.trim() || undefined;
  if (!fulfillmentNo || !input.items.length || new Set(input.items.map((item) => item.salesOrderItemId)).size !== input.items.length) throw new FinanceServiceError(400, "INVALID_FULFILLMENT_ITEMS", "Fulfillment number and unique nonempty items are required.");

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SalesOrder" WHERE "organizationId" = ${actor.organizationId} AND "id" = ${input.salesOrderId} FOR UPDATE`;
    if (idempotencyKey) {
      const replay = await tx.fulfillment.findUnique({ where: { organizationId_idempotencyKey: { organizationId: actor.organizationId, idempotencyKey } }, include: { items: true } });
      if (replay) {
        if (replay.salesOrderId !== input.salesOrderId) throw new FinanceServiceError(409, "IDEMPOTENCY_KEY_REUSED", "Idempotency key belongs to another sales order.");
        return { fulfillment: replay, consumptions: [], events: [], totalCogsBase: replay.items.reduce((sum, item) => addDecimalStrings(sum, item.totalCogsBase.toString(), 4), "0.0000"), idempotentReplay: true };
      }
    }
    const priorNumber = await tx.fulfillment.findUnique({ where: { organizationId_fulfillmentNo: { organizationId: actor.organizationId, fulfillmentNo } }, include: { items: true } });
    if (priorNumber) {
      if (priorNumber.salesOrderId !== input.salesOrderId) throw new FinanceServiceError(409, "FULFILLMENT_NUMBER_REUSED", "Fulfillment number belongs to another sales order.");
      return { fulfillment: priorNumber, consumptions: [], events: [], totalCogsBase: priorNumber.items.reduce((sum, item) => addDecimalStrings(sum, item.totalCogsBase.toString(), 4), "0.0000"), idempotentReplay: true };
    }

    const order = await tx.salesOrder.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: input.salesOrderId } }, include: { items: { orderBy: { id: "asc" }, include: { reservation: true } } } });
    if (!order) throw new FinanceServiceError(404, "SALES_ORDER_NOT_FOUND", "Sales order not found in this organization.");
    if (order.status !== "CONFIRMED") throw new FinanceServiceError(422, "INVALID_STATUS_TRANSITION", `Only confirmed sales orders can be dispatched (current status: ${order.status}).`);
    const period = await resolveOpenAccountingPeriod(tx, actor.organizationId, date);
    const byId = new Map(order.items.map((item) => [item.id, item]));
    const requests = input.items.map((line) => {
      const item = byId.get(line.salesOrderItemId);
      if (!item) throw new FinanceServiceError(404, "SALES_ORDER_ITEM_NOT_FOUND", "Sales order item not found in this organization.");
      const quantity = addDecimalStrings("0", line.quantity, 4);
      if (compareDecimalStrings(quantity, "0.0000", 4) <= 0 || compareDecimalStrings(quantity, item.quantity.toString(), 4) > 0) throw new FinanceServiceError(422, "INVALID_DISPATCH_QUANTITY", "Dispatch quantity must be positive and cannot exceed the sales order item quantity.");
      return { item, quantity };
    });

    const priorRows = await tx.fulfillmentItem.findMany({ where: { organizationId: actor.organizationId, salesOrderItemId: { in: requests.map((line) => line.item.id) }, fulfillment: { status: "DISPATCHED" } }, select: { salesOrderItemId: true, quantity: true } });
    const priorByItem = new Map<string, string>();
    for (const row of priorRows) priorByItem.set(row.salesOrderItemId, addDecimalStrings(priorByItem.get(row.salesOrderItemId) ?? "0.0000", row.quantity.toString(), 4));
    for (const line of requests) if (compareDecimalStrings(addDecimalStrings(priorByItem.get(line.item.id) ?? "0.0000", line.quantity, 4), line.item.quantity.toString(), 4) > 0) throw new FinanceServiceError(422, "OVER_FULFILLMENT", "Dispatch exceeds the undelivered sales order quantity.");

    const locked = new Map<string, { quantity: string; reservedQuantity: string }>();
    for (const line of [...requests].sort((a, b) => a.item.productId.localeCompare(b.item.productId))) {
      if (locked.has(line.item.productId)) continue;
      locked.set(line.item.productId, await lockBalance(tx, actor.organizationId, order.warehouseId, line.item.productId));
    }
    for (const line of requests) {
      const reservation = line.item.reservation;
      if (!reservation || reservation.status !== "ACTIVE" || reservation.organizationId !== actor.organizationId || reservation.productId !== line.item.productId || reservation.warehouseId !== order.warehouseId || compareDecimalStrings(reservation.quantity.toString(), line.quantity, 4) < 0) throw new FinanceServiceError(422, "ACTIVE_RESERVATION_REQUIRED", `An active matching reservation is required for item ${line.item.id}.`);
      const balance = locked.get(line.item.productId)!;
      if (compareDecimalStrings(balance.quantity, line.quantity, 4) < 0 || compareDecimalStrings(balance.reservedQuantity, line.quantity, 4) < 0) throw new FinanceServiceError(422, "INSUFFICIENT_STOCK", `Available stock is insufficient for product ${line.item.productId}.`);
    }

    const fulfillment = await tx.fulfillment.create({ data: { organizationId: actor.organizationId, fulfillmentNo, salesOrderId: order.id, warehouseId: order.warehouseId, dispatchDate: date, dispatchedAt: new Date(), status: "DISPATCHED", dispatchedByUser: actor.userId, idempotencyKey: idempotencyKey ?? null } });
    const createdItems = []; const consumptions = []; const events = []; let totalCogsBase = "0.0000";
    for (const line of requests) {
      const fulfillmentItem = await tx.fulfillmentItem.create({ data: { organizationId: actor.organizationId, fulfillmentId: fulfillment.id, salesOrderItemId: line.item.id, productId: line.item.productId, quantity: line.quantity, totalCogsBase: "0.0000" } });
      const layerRows = await tx.$queryRaw<Array<{ id: string; receivedAt: Date; remainingQty: string; originalUnitCost: string; effectiveUnitCost: string; currencyCode: string }>>`
        SELECT "id", "receivedAt", "remainingQty"::text AS "remainingQty", "originalUnitCost"::text AS "originalUnitCost", "effectiveUnitCost"::text AS "effectiveUnitCost", "currencyCode"
        FROM "InventoryCostLayer" WHERE "organizationId" = ${actor.organizationId} AND "warehouseId" = ${order.warehouseId} AND "productId" = ${line.item.productId} AND "isClosed" = false AND "remainingQty" > 0 ORDER BY "receivedAt" ASC, "id" ASC FOR UPDATE
      `;
      const plan = planFifoConsumption(layerRows.map((row) => ({ ...row, receivedAt: new Date(row.receivedAt), remainingQty: String(row.remainingQty), originalUnitCost: String(row.originalUnitCost), effectiveUnitCost: String(row.effectiveUnitCost) })), line.quantity);
      if (!plan.isFullySatisfied) throw new FinanceServiceError(422, "INSUFFICIENT_COST_LAYERS", `FIFO layers do not cover requested quantity for product ${line.item.productId}.`);
      const balance = locked.get(line.item.productId)!;
      const nextQuantity = subtractDecimalStrings(balance.quantity, line.quantity, 4);
      const nextReserved = subtractDecimalStrings(balance.reservedQuantity, line.quantity, 4);
      const movement = await tx.stockMovement.create({ data: { organizationId: actor.organizationId, warehouseId: order.warehouseId, productId: line.item.productId, type: "OUTBOUND", direction: "OUT", quantity: `-${line.quantity}`, balanceAfter: nextQuantity, reference: fulfillmentNo, note: `Sales fulfillment for ${order.orderNumber}`, idempotencyKey: `FUL-MOV:${fulfillmentItem.id}`, createdByUserId: actor.userId, businessDate: date, occurredAt: date } });
      for (const allocation of plan.allocations) {
        await tx.inventoryCostLayer.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: allocation.layerId } }, data: { remainingQty: allocation.newRemainingQty, isClosed: allocation.isClosed } });
        const consumption = await tx.fifoConsumption.create({ data: { organizationId: actor.organizationId, layerId: allocation.layerId, warehouseId: order.warehouseId, productId: line.item.productId, sourceType: "SALES_FULFILLMENT", sourceId: fulfillmentItem.id, quantityConsumed: allocation.quantityConsumed, unitCost: allocation.unitCost, totalCost: allocation.totalCost } });
        const event = await tx.inventoryCostEvent.create({ data: { organizationId: actor.organizationId, warehouseId: order.warehouseId, productId: line.item.productId, layerId: allocation.layerId, eventType: "CONSUMPTION", quantityDelta: `-${allocation.quantityConsumed}`, unitCost: allocation.unitCost, valueDelta: `-${allocation.totalCost}`, stockMovementId: movement.id, referenceType: "FULFILLMENT_ITEM", referenceId: fulfillmentItem.id, businessDate: date, periodId: period?.id ?? null, note: `COGS for fulfillment ${fulfillmentNo}`, createdByUserId: actor.userId } });
        consumptions.push(consumption); events.push(event);
      }
      const updatedItem = await tx.fulfillmentItem.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: fulfillmentItem.id } }, data: { totalCogsBase: plan.totalCost } });
      createdItems.push(updatedItem); totalCogsBase = addDecimalStrings(totalCogsBase, plan.totalCost, 4);
      locked.set(line.item.productId, { quantity: nextQuantity, reservedQuantity: nextReserved });
      await tx.inventoryBalance.update({ where: { organizationId_productId_warehouseId: { organizationId: actor.organizationId, productId: line.item.productId, warehouseId: order.warehouseId } }, data: { quantity: nextQuantity, reservedQuantity: nextReserved } });
      const remainingReservation = subtractDecimalStrings(line.item.reservation!.quantity.toString(), line.quantity, 4);
      await tx.reservation.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: line.item.reservation!.id } }, data: compareDecimalStrings(remainingReservation, "0.0000", 4) === 0 ? { quantity: remainingReservation, status: "CONSUMED", consumedAt: new Date(), consumedByUserId: actor.userId } : { quantity: remainingReservation } });
    }
    const refreshed = await tx.fulfillmentItem.findMany({ where: { organizationId: actor.organizationId, salesOrderItemId: { in: order.items.map((item) => item.id) }, fulfillment: { status: "DISPATCHED" } }, select: { salesOrderItemId: true, quantity: true } });
    const totals = new Map<string, string>();
    for (const item of refreshed) totals.set(item.salesOrderItemId, addDecimalStrings(totals.get(item.salesOrderItemId) ?? "0.0000", item.quantity.toString(), 4));
    const allDispatched = order.items.every((item) => compareDecimalStrings(totals.get(item.id) ?? "0.0000", item.quantity.toString(), 4) >= 0);
    if (allDispatched) await tx.salesOrder.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: order.id } }, data: { status: "FULFILLED", fulfilledAt: new Date() } });
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, action: "sales.fulfillment.dispatched", entityType: "Fulfillment", entityId: fulfillment.id, metadata: { fulfillmentNo, salesOrderId: order.id, totalCogsBase, consumptionCount: consumptions.length } } });
    return { fulfillment: { ...fulfillment, items: createdItems }, consumptions, events, totalCogsBase, idempotentReplay: false };
  });
}
