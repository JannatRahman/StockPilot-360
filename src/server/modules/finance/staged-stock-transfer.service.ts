import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { parseUtcIsoDate } from "./ap-math";
import { assertFinancePermission, type VerifiedFinanceActor } from "./auth";
import { computeLayerValuation, planFifoConsumption } from "./costing-math";
import { addDecimalStrings, compareDecimalStrings, subtractDecimalStrings } from "./decimal";
import { FinanceServiceError } from "./errors";
import { resolveOpenAccountingPeriod } from "./period-guard";
import { allocateTransferReceiptToFifoSlices } from "./transfer-fifo";

function parseBusinessDate(isoDate: string, fieldName = "businessDate"): Date {
  try {
    return parseUtcIsoDate(isoDate);
  } catch {
    throw new FinanceServiceError(
      400,
      "INVALID_DATE",
      `Invalid ${fieldName} "${isoDate}". Expected YYYY-MM-DD.`,
    );
  }
}

/**
 * Ensures the InventoryBalance row exists and acquires a PostgreSQL row-level
 * FOR UPDATE lock for deterministic serialization of concurrent stock changes
 * on the (organizationId, warehouseId, productId) cost pool.
 */
async function lockInventoryPool(
  tx: Prisma.TransactionClient,
  organizationId: string,
  warehouseId: string,
  productId: string,
): Promise<string> {
  await tx.$executeRaw`
    INSERT INTO "InventoryBalance" ("organizationId", "productId", "warehouseId", "quantity", "updatedAt")
    VALUES (${organizationId}, ${productId}, ${warehouseId}, 0, NOW())
    ON CONFLICT ("organizationId", "productId", "warehouseId") DO NOTHING
  `;
  const rows = await tx.$queryRaw<Array<{ quantity: unknown }>>`
    SELECT "quantity"::text AS "quantity"
    FROM "InventoryBalance"
    WHERE "organizationId" = ${organizationId}
      AND "productId" = ${productId}
      AND "warehouseId" = ${warehouseId}
    FOR UPDATE
  `;
  return rows[0]?.quantity ? String(rows[0].quantity) : "0.0000";
}

async function lockInventoryPoolsDeterministic(
  tx: Prisma.TransactionClient,
  organizationId: string,
  pools: ReadonlyArray<{ warehouseId: string; productId: string }>,
): Promise<Map<string, string>> {
  const uniqueMap = new Map<string, { warehouseId: string; productId: string }>();
  for (const p of pools) {
    uniqueMap.set(`${p.warehouseId}::${p.productId}`, p);
  }
  const sorted = Array.from(uniqueMap.values()).sort((a, b) => {
    const wCmp = a.warehouseId.localeCompare(b.warehouseId);
    if (wCmp !== 0) return wCmp;
    return a.productId.localeCompare(b.productId);
  });
  const balances = new Map<string, string>();
  for (const p of sorted) {
    const qty = await lockInventoryPool(tx, organizationId, p.warehouseId, p.productId);
    balances.set(`${p.warehouseId}::${p.productId}`, qty);
  }
  return balances;
}

async function ensureWarehouseAndProduct(
  tx: Prisma.TransactionClient,
  organizationId: string,
  warehouseId: string,
  productId: string,
) {
  const warehouse = await tx.warehouse.findUnique({
    where: { organizationId_id: { organizationId, id: warehouseId } },
    select: { id: true, code: true, name: true, isActive: true },
  });
  if (!warehouse) {
    throw new FinanceServiceError(
      404,
      "WAREHOUSE_NOT_FOUND",
      "Warehouse not found in this organization.",
    );
  }
  if (!warehouse.isActive) {
    throw new FinanceServiceError(409, "WAREHOUSE_INACTIVE", "Warehouse is inactive in this organization.");
  }
  const product = await tx.product.findUnique({
    where: { organizationId_id: { organizationId, id: productId } },
    select: {
      id: true,
      sku: true,
      name: true,
      status: true,
      weightKg: true,
      volumeM3: true,
    },
  });
  if (!product) {
    throw new FinanceServiceError(
      404,
      "PRODUCT_NOT_FOUND",
      "Product not found in this organization.",
    );
  }
  if (product.status !== "ACTIVE") {
    throw new FinanceServiceError(409, "PRODUCT_INACTIVE", "Product is inactive in this organization.");
  }
  return { warehouse, product };
}

interface LockedLayerRow {
  id: string;
  receivedAt: Date;
  originalQty: string;
  remainingQty: string;
  originalUnitCost: string;
  effectiveUnitCost: string;
  currencyCode: string;
  originLayerId: string | null;
}

async function loadAndLockOpenLayers(
  tx: Prisma.TransactionClient,
  organizationId: string,
  warehouseId: string,
  productId: string,
): Promise<LockedLayerRow[]> {
  const rows = await tx.$queryRaw<
    Array<{
      id: string;
      receivedAt: Date;
      originalQty: unknown;
      remainingQty: unknown;
      originalUnitCost: unknown;
      effectiveUnitCost: unknown;
      currencyCode: string;
      originLayerId: string | null;
    }>
  >`
    SELECT
      "id",
      "receivedAt",
      "originalQty"::text AS "originalQty",
      "remainingQty"::text AS "remainingQty",
      "originalUnitCost"::text AS "originalUnitCost",
      "effectiveUnitCost"::text AS "effectiveUnitCost",
      "currencyCode",
      "originLayerId"
    FROM "InventoryCostLayer"
    WHERE "organizationId" = ${organizationId}
      AND "warehouseId" = ${warehouseId}
      AND "productId" = ${productId}
      AND "isClosed" = false
      AND "remainingQty" > 0
    ORDER BY "receivedAt" ASC, "id" ASC
    FOR UPDATE
  `;
  return rows.map((r) => ({
    id: r.id,
    receivedAt: new Date(r.receivedAt),
    originalQty: String(r.originalQty),
    remainingQty: String(r.remainingQty),
    originalUnitCost: String(r.originalUnitCost),
    effectiveUnitCost: String(r.effectiveUnitCost),
    currencyCode: r.currencyCode,
    originLayerId: r.originLayerId,
  }));
}

/**
 * Reusable transactional FIFO consumption primitive.
 * Assumes caller has already locked the (organizationId, warehouseId, productId)
 * InventoryBalance row inside `tx`.
 */
async function consumeFifoLayersInTx(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    warehouseId: string;
    productId: string;
    quantity: string;
    sourceType: "SALES_FULFILLMENT" | "TRANSFER_OUT" | "ADJUSTMENT_OUT";
    sourceId: string;
    eventType: "CONSUMPTION" | "TRANSFER_OUT" | "STOCK_ADJUSTMENT";
    stockMovementId: string;
    referenceType: string;
    referenceId: string;
    businessDate: Date;
    periodId: string | null;
    createdByUserId: string;
    note?: string;
    allowNegativeInventory?: boolean;
  },
) {
  const lockedLayers = await loadAndLockOpenLayers(
    tx,
    params.organizationId,
    params.warehouseId,
    params.productId,
  );

  const plan = planFifoConsumption(lockedLayers, params.quantity);
  if (!plan.isFullySatisfied && !params.allowNegativeInventory) {
    throw new FinanceServiceError(
      422,
      "INSUFFICIENT_STOCK",
      `Insufficient FIFO stock for product ${params.productId} in warehouse ${params.warehouseId}. Requested ${params.quantity}, shortfall ${plan.shortfallQty}.`,
    );
  }

  const originByLayerId = new Map(
    lockedLayers.map((l) => [l.id, l.originLayerId ?? l.id]),
  );

  const createdConsumptions = [];
  const createdEvents = [];
  const consumedSlices: Array<{
    layerId: string;
    originLayerId: string;
    receivedAt: Date;
    currencyCode: string;
    unitCost: string;
    quantityConsumed: string;
    totalCost: string;
  }> = [];

  for (const alloc of plan.allocations) {
    await tx.inventoryCostLayer.update({
      where: {
        organizationId_id: {
          organizationId: params.organizationId,
          id: alloc.layerId,
        },
      },
      data: {
        remainingQty: alloc.newRemainingQty,
        isClosed: alloc.isClosed,
      },
    });

    const consumption = await tx.fifoConsumption.create({
      data: {
        organizationId: params.organizationId,
        layerId: alloc.layerId,
        warehouseId: params.warehouseId,
        productId: params.productId,
        sourceType: params.sourceType,
        sourceId: params.sourceId,
        quantityConsumed: alloc.quantityConsumed,
        unitCost: alloc.unitCost,
        totalCost: alloc.totalCost,
      },
    });
    createdConsumptions.push(consumption);

    const negQty = `-${alloc.quantityConsumed}`;
    const negValue = `-${alloc.totalCost}`;
    const event = await tx.inventoryCostEvent.create({
      data: {
        organizationId: params.organizationId,
        warehouseId: params.warehouseId,
        productId: params.productId,
        layerId: alloc.layerId,
        eventType: params.eventType,
        quantityDelta: negQty,
        unitCost: alloc.unitCost,
        valueDelta: negValue,
        stockMovementId: params.stockMovementId,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        businessDate: params.businessDate,
        periodId: params.periodId,
        note: params.note ?? null,
        createdByUserId: params.createdByUserId,
      },
    });
    createdEvents.push(event);

    consumedSlices.push({
      layerId: alloc.layerId,
      originLayerId: originByLayerId.get(alloc.layerId) ?? alloc.layerId,
      receivedAt: alloc.receivedAt,
      currencyCode: alloc.currencyCode,
      unitCost: alloc.unitCost,
      quantityConsumed: alloc.quantityConsumed,
      totalCost: alloc.totalCost,
    });
  }

  return {
    plan,
    consumptions: createdConsumptions,
    events: createdEvents,
    consumedSlices,
  };
}
export async function listStockTransfers(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: { status?: string; page?: number; pageSize?: number } = {},
) {
  assertFinancePermission(actor, "STOCK_TRANSFER_READ");
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));

  const where: Prisma.StockTransferWhereInput = {
    organizationId: actor.organizationId,
    ...(options.status &&
    ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED", "IN_TRANSIT", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"].includes(options.status)
      ? {
          status: options.status as Prisma.StockTransferWhereInput["status"],
        }
      : {}),
  };

  const total = await prisma.stockTransfer.count({ where });
  const items = await prisma.stockTransfer.findMany({
    where,
    include: {
      sourceWarehouse: { select: { id: true, code: true, name: true } },
      destWarehouse: { select: { id: true, code: true, name: true } },
      items: {
        include: { product: { select: { id: true, sku: true, name: true } } },
        orderBy: { id: "asc" },
      },
    },
    orderBy: [{ transferDate: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  return { items, total, page, pageSize };
}

async function executeTransferInTx(
  tx: Prisma.TransactionClient,
  actor: VerifiedFinanceActor,
  transferId: string,
  transferDateOverride?: Date,
) {
  const transfer = await tx.stockTransfer.findUnique({
    where: {
      organizationId_id: { organizationId: actor.organizationId, id: transferId },
    },
    include: {
      items: { orderBy: { id: "asc" } },
    },
  });
  if (!transfer) {
    throw new FinanceServiceError(404, "TRANSFER_NOT_FOUND", "Stock transfer not found.");
  }
  if (transfer.status === "RECEIVED") {
    return { transfer, alreadyExecuted: true, createdDestLayers: [] };
  }
  if (transfer.status === "CANCELLED") {
    throw new FinanceServiceError(
      422,
      "INVALID_STATUS_TRANSITION",
      "Cancelled stock transfer cannot be executed.",
    );
  }
  if (transfer.status !== "DRAFT") {
    throw new FinanceServiceError(409, "STAGED_TRANSFER_REQUIRED", "This transfer must use the staged approval, dispatch, and receipt operations.");
  }
  if (transfer.sourceWarehouseId === transfer.destWarehouseId) {
    throw new FinanceServiceError(
      422,
      "SAME_WAREHOUSE_TRANSFER",
      "Source and destination warehouses must differ.",
    );
  }

  const businessDate = transferDateOverride ?? transfer.transferDate;
  const period = await resolveOpenAccountingPeriod(tx, actor.organizationId, businessDate);

  // Lock source AND destination pools in strict sorted order to prevent deadlocks
  const poolRefs = transfer.items.flatMap((i) => [
    { warehouseId: transfer.sourceWarehouseId, productId: i.productId },
    { warehouseId: transfer.destWarehouseId, productId: i.productId },
  ]);
  const poolBalances = await lockInventoryPoolsDeterministic(
    tx,
    actor.organizationId,
    poolRefs,
  );
  const sourceRows = await tx.inventoryBalance.findMany({
    where: {
      organizationId: actor.organizationId,
      warehouseId: transfer.sourceWarehouseId,
      productId: { in: [...new Set(transfer.items.map((item) => item.productId))] },
    },
    select: { productId: true, reservedQuantity: true },
  });
  const availableByPool = new Map<string, string>();
  for (const item of transfer.items) {
    const key = `${transfer.sourceWarehouseId}::${item.productId}`;
    if (!availableByPool.has(key)) {
      const reserved = sourceRows.find((row) => row.productId === item.productId)?.reservedQuantity.toString() ?? "0.0000";
      availableByPool.set(key, subtractDecimalStrings(poolBalances.get(key) ?? "0.0000", reserved, 4));
    }
  }

  const createdDestLayers = [];
  const createdEvents = [];
  const createdMovements = [];

  for (const item of transfer.items) {
    const qtyNorm = addDecimalStrings("0", item.quantity.toString(), 4);
    const srcKey = `${transfer.sourceWarehouseId}::${item.productId}`;
    const available = availableByPool.get(srcKey) ?? "0.0000";
    if (compareDecimalStrings(available, qtyNorm, 4) < 0) {
      throw new FinanceServiceError(422, "INSUFFICIENT_STOCK", `Insufficient available stock for product ${item.productId}.`);
    }
    availableByPool.set(srcKey, subtractDecimalStrings(available, qtyNorm, 4));

    // 1. Outbound stock movement
    const outMovement = await tx.stockMovement.create({
      data: {
        organizationId: actor.organizationId,
        warehouseId: transfer.sourceWarehouseId,
        productId: item.productId,
        type: "TRANSFER_OUT",
        direction: "OUT",
        quantity: `-${qtyNorm}`,
        balanceAfter: subtractDecimalStrings(poolBalances.get(`${transfer.sourceWarehouseId}::${item.productId}`) ?? "0.0000", qtyNorm, 4),
        reference: transfer.transferNumber,
        note: `Transfer out to warehouse ${transfer.destWarehouseId}`,
        idempotencyKey: `TRF-OUT:${item.id}`,
        createdByUserId: actor.userId,
        businessDate,
        occurredAt: businessDate,
      },
    });
    createdMovements.push(outMovement);

    // 2. Consume oldest source FIFO layers atomically
    const consumed = await consumeFifoLayersInTx(tx, {
      organizationId: actor.organizationId,
      warehouseId: transfer.sourceWarehouseId,
      productId: item.productId,
      quantity: qtyNorm,
      sourceType: "TRANSFER_OUT",
      sourceId: item.id,
      eventType: "TRANSFER_OUT",
      stockMovementId: outMovement.id,
      referenceType: "STOCK_TRANSFER_ITEM",
      referenceId: item.id,
      businessDate,
      periodId: period?.id ?? null,
      createdByUserId: actor.userId,
      note: `Transfer ${transfer.transferNumber} out`,
    });
    createdEvents.push(...consumed.events);

    // Update source balance
    const nextSrcQty = subtractDecimalStrings(poolBalances.get(srcKey) ?? "0.0000", qtyNorm, 4);
    if (compareDecimalStrings(nextSrcQty, "0.0000", 4) < 0) {
      throw new FinanceServiceError(
        422,
        "INSUFFICIENT_STOCK",
        `Source warehouse balance would become negative for product ${item.productId}.`,
      );
    }
    poolBalances.set(srcKey, nextSrcQty);
    await tx.inventoryBalance.update({
      where: {
        organizationId_productId_warehouseId: {
          organizationId: actor.organizationId,
          productId: item.productId,
          warehouseId: transfer.sourceWarehouseId,
        },
      },
      data: { quantity: nextSrcQty },
    });

    // 3. Inbound stock movement in destination warehouse
    const inMovement = await tx.stockMovement.create({
      data: {
        organizationId: actor.organizationId,
        warehouseId: transfer.destWarehouseId,
        productId: item.productId,
        type: "TRANSFER_IN",
        direction: "IN",
        quantity: qtyNorm,
        balanceAfter: addDecimalStrings(poolBalances.get(`${transfer.destWarehouseId}::${item.productId}`) ?? "0.0000", qtyNorm, 4),
        reference: transfer.transferNumber,
        note: `Transfer in from warehouse ${transfer.sourceWarehouseId}`,
        idempotencyKey: `TRF-IN:${item.id}`,
        createdByUserId: actor.userId,
        businessDate,
        occurredAt: businessDate,
      },
    });
    createdMovements.push(inMovement);

    // 4. Create destination FIFO layer per consumed source slice preserving original receivedAt & unitCost!
    // Composite sourceId `${item.id}:${slice.layerId}` satisfies unique constraint per (org,sourceType,sourceId,wh,product)
    for (const slice of consumed.consumedSlices) {
      const destLayer = await tx.inventoryCostLayer.create({
        data: {
          organizationId: actor.organizationId,
          warehouseId: transfer.destWarehouseId,
          productId: item.productId,
          sourceType: "TRANSFER_IN",
          sourceId: `${item.id}:${slice.layerId}`,
          originLayerId: slice.layerId,
          receivedAt: slice.receivedAt,
          originalQty: slice.quantityConsumed,
          remainingQty: slice.quantityConsumed,
          originalUnitCost: slice.unitCost,
          effectiveUnitCost: slice.unitCost,
          currencyCode: slice.currencyCode,
          isClosed: false,
        },
      });
      createdDestLayers.push(destLayer);

      const inEvent = await tx.inventoryCostEvent.create({
        data: {
          organizationId: actor.organizationId,
          warehouseId: transfer.destWarehouseId,
          productId: item.productId,
          layerId: destLayer.id,
          eventType: "TRANSFER_IN",
          quantityDelta: slice.quantityConsumed,
          unitCost: slice.unitCost,
          valueDelta: slice.totalCost,
          stockMovementId: inMovement.id,
          referenceType: "STOCK_TRANSFER_ITEM",
          referenceId: item.id,
          idempotencyKey: `TRF-IN-EVT:${item.id}:${slice.layerId}`,
          businessDate,
          periodId: period?.id ?? null,
          note: `Transfer ${transfer.transferNumber} in from layer ${slice.layerId}`,
          createdByUserId: actor.userId,
        },
      });
      createdEvents.push(inEvent);
    }

    // Update destination balance
    const dstKey = `${transfer.destWarehouseId}::${item.productId}`;
    const nextDstQty = addDecimalStrings(poolBalances.get(dstKey) ?? "0.0000", qtyNorm, 4);
    poolBalances.set(dstKey, nextDstQty);
    await tx.inventoryBalance.update({
      where: {
        organizationId_productId_warehouseId: {
          organizationId: actor.organizationId,
          productId: item.productId,
          warehouseId: transfer.destWarehouseId,
        },
      },
      data: { quantity: nextDstQty },
    });
  }

  const updatedTransfer = await tx.stockTransfer.update({
    where: { organizationId_id: { organizationId: actor.organizationId, id: transfer.id } },
    data: {
      status: "RECEIVED",
      receivedByUserId: actor.userId,
      receivedAt: new Date(),
    },
  });

  await tx.auditLog.create({
    data: {
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: "EXECUTE_STOCK_TRANSFER",
      entityType: "StockTransfer",
      entityId: transfer.id,
      metadata: {
        transferNumber: transfer.transferNumber,
        sourceWarehouseId: transfer.sourceWarehouseId,
        destWarehouseId: transfer.destWarehouseId,
        destLayersCreated: createdDestLayers.length,
      },
    },
  });

  return {
    transfer: updatedTransfer,
    createdDestLayers,
    events: createdEvents,
    movements: createdMovements,
    alreadyExecuted: false,
  };
}

export async function createStockTransfer(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  input: {
    transferNumber: string;
    sourceWarehouseId: string;
    destWarehouseId: string;
    transferDate: string;
    executeImmediately?: boolean;
    idempotencyKey?: string;
    items: Array<{ productId: string; quantity: string }>;
  },
) {
  if (!actor.permissions.has("STOCK_TRANSFER_WRITE") || actor.isReadOnly) assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true });
  if (input.executeImmediately && !actor.permissions.has("INVENTORY_COST_WRITE")) throw new FinanceServiceError(403, "FORBIDDEN", "Immediate legacy transfer execution requires inventory cost write permission.");

  if (input.items.length === 0) {
    throw new FinanceServiceError(400, "TRANSFER_ITEMS_REQUIRED", "A stock transfer must contain at least one item.");
  }

  if (input.sourceWarehouseId === input.destWarehouseId) {
    throw new FinanceServiceError(
      422,
      "SAME_WAREHOUSE_TRANSFER",
      "Source and destination warehouses must differ.",
    );
  }
  const transferDate = parseBusinessDate(input.transferDate, "transferDate");
  const idempotencyKey = input.idempotencyKey?.trim() || undefined;

  return prisma.$transaction(async (tx) => {
    if (idempotencyKey) {
      const existing = await tx.stockTransfer.findUnique({
        where: {
          organizationId_idempotencyKey: {
            organizationId: actor.organizationId,
            idempotencyKey,
          },
        },
        include: { items: true },
      });
      if (existing) {
        const existingQuantities = new Map<string, string>();
        const requestedQuantities = new Map<string, string>();
        for (const item of existing.items) {
          existingQuantities.set(item.productId, addDecimalStrings(existingQuantities.get(item.productId) ?? "0", item.quantity.toString(), 4));
        }
        for (const item of input.items) {
          requestedQuantities.set(item.productId, addDecimalStrings(requestedQuantities.get(item.productId) ?? "0", item.quantity, 4));
        }
        const sameItems = existingQuantities.size === requestedQuantities.size && [...existingQuantities].every(([productId, quantity]) =>
          requestedQuantities.has(productId) && compareDecimalStrings(quantity, requestedQuantities.get(productId)!, 4) === 0,
        );
        if (
          existing.transferNumber !== input.transferNumber.trim() ||
          existing.sourceWarehouseId !== input.sourceWarehouseId ||
          existing.destWarehouseId !== input.destWarehouseId ||
          existing.transferDate.toISOString().slice(0, 10) !== input.transferDate ||
          !sameItems
        ) {
          throw new FinanceServiceError(409, "IDEMPOTENCY_KEY_CONFLICT", "Transfer idempotency key was already used with different transfer details.");
        }
        return { transfer: existing, idempotentReplay: true, createdDestLayers: [] };
      }
    }

    await ensureWarehouseAndProduct(
      tx,
      actor.organizationId,
      input.sourceWarehouseId,
      input.items[0].productId,
    );
    const destWh = await tx.warehouse.findUnique({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: input.destWarehouseId,
        },
      },
      select: { id: true, isActive: true },
    });
    if (!destWh) {
      throw new FinanceServiceError(404, "WAREHOUSE_NOT_FOUND", "Destination warehouse not found.");
    }
    if (!destWh.isActive) throw new FinanceServiceError(409, "WAREHOUSE_INACTIVE", "Destination warehouse is inactive in this organization.");

    for (const item of input.items) {
      const prod = await tx.product.findUnique({
        where: { organizationId_id: { organizationId: actor.organizationId, id: item.productId } },
        select: { id: true, status: true },
      });
      if (!prod) {
        throw new FinanceServiceError(404, "PRODUCT_NOT_FOUND", `Product ${item.productId} not found.`);
      }
      if (prod.status !== "ACTIVE") throw new FinanceServiceError(409, "PRODUCT_INACTIVE", `Product ${item.productId} is inactive in this organization.`);
      if (compareDecimalStrings(item.quantity, "0.0000", 4) <= 0) {
        throw new FinanceServiceError(400, "INVALID_QUANTITY", "Transfer item quantity must be > 0.");
      }
    }

    const created = await tx.stockTransfer.create({
      data: {
        organizationId: actor.organizationId,
        transferNumber: input.transferNumber.trim(),
        sourceWarehouseId: input.sourceWarehouseId,
        destWarehouseId: input.destWarehouseId,
        transferDate,
        status: "DRAFT",
        createdByUserId: actor.userId,
        idempotencyKey: idempotencyKey ?? null,
        items: {
          create: input.items.map((item) => ({
            productId: item.productId,
            quantity: addDecimalStrings("0", item.quantity, 4),
          })),
        },
      },
      include: { items: true },
    });

    await tx.stockTransferHistory.create({ data: { organizationId: actor.organizationId, transferId: created.id, actorUserId: actor.userId, action: "CREATE", toStatus: "DRAFT" } });
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, action: "CREATE_STOCK_TRANSFER", entityType: "StockTransfer", entityId: created.id, metadata: { transferNumber: created.transferNumber } } });

    if (input.executeImmediately) {
      const execResult = await executeTransferInTx(tx, actor, created.id, transferDate);
      return { ...execResult, idempotentReplay: false };
    }

    return { transfer: created, idempotentReplay: false, createdDestLayers: [] };
  });
}

export async function executeStockTransfer(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  transferId: string,
  options: { transferDate?: string } = {},
) {
  assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true });
  const dateOverride = options.transferDate
    ? parseBusinessDate(options.transferDate, "transferDate")
    : undefined;
  return prisma.$transaction((tx) =>
    executeTransferInTx(tx, actor, transferId, dateOverride),
  );
}

export async function decideStockTransfer(prisma: PrismaClient, actor: VerifiedFinanceActor, transferId: string, decision: "APPROVE" | "REJECT", reason?: string) {
  if (!actor.permissions.has("STOCK_TRANSFER_APPROVE") || actor.isReadOnly) throw new FinanceServiceError(403, "FORBIDDEN", "Missing required permission: STOCK_TRANSFER_APPROVE.");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "StockTransfer" WHERE "organizationId" = ${actor.organizationId} AND "id" = ${transferId} FOR UPDATE`;
    const transfer = await tx.stockTransfer.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: transferId } } });
    if (!transfer) throw new FinanceServiceError(404, "TRANSFER_NOT_FOUND", "Stock transfer not found.");
    if (transfer.status !== "SUBMITTED") throw new FinanceServiceError(409, "INVALID_STATUS_TRANSITION", "Only submitted transfers can be decided.");
    if (decision === "APPROVE" && transfer.createdByUserId === actor.userId) throw new FinanceServiceError(403, "SELF_APPROVAL_FORBIDDEN", "Transfer requester cannot approve their own transfer.");
    if (decision === "REJECT" && !reason?.trim()) throw new FinanceServiceError(400, "REJECTION_REASON_REQUIRED", "A rejection reason is required.");
    const status = decision === "APPROVE" ? "APPROVED" : "REJECTED";
    const updated = await tx.stockTransfer.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: transfer.id } }, data: { status, decidedByUserId: actor.userId, decidedAt: new Date(), decisionReason: reason?.trim() ?? null } });
    await tx.stockTransferHistory.create({ data: { organizationId: actor.organizationId, transferId, actorUserId: actor.userId, action: decision, fromStatus: transfer.status, toStatus: status, reason: reason?.trim() ?? null } });
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, action: `${decision}_STOCK_TRANSFER`, entityType: "StockTransfer", entityId: transferId, metadata: { reason: reason?.trim() ?? null } } });
    return updated;
  });
}

export async function submitStockTransfer(prisma: PrismaClient, actor: VerifiedFinanceActor, transferId: string) {
  if (!actor.permissions.has("STOCK_TRANSFER_WRITE") || actor.isReadOnly) throw new FinanceServiceError(403, "FORBIDDEN", "Missing required permission: STOCK_TRANSFER_WRITE.");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "StockTransfer" WHERE "organizationId" = ${actor.organizationId} AND "id" = ${transferId} FOR UPDATE`;
    const transfer = await tx.stockTransfer.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: transferId } }, include: { items: true } });
    if (!transfer) throw new FinanceServiceError(404, "TRANSFER_NOT_FOUND", "Stock transfer not found.");
    if (transfer.status !== "DRAFT" || transfer.items.length === 0) throw new FinanceServiceError(409, "INVALID_STATUS_TRANSITION", "Only nonempty draft transfers can be submitted.");
    const updated = await tx.stockTransfer.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: transferId } }, data: { status: "SUBMITTED", submittedByUserId: actor.userId, submittedAt: new Date() } });
    await tx.stockTransferHistory.create({ data: { organizationId: actor.organizationId, transferId, actorUserId: actor.userId, action: "SUBMIT", fromStatus: "DRAFT", toStatus: "SUBMITTED" } });
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, action: "SUBMIT_STOCK_TRANSFER", entityType: "StockTransfer", entityId: transferId } });
    return updated;
  });
}

export async function dispatchStockTransfer(prisma: PrismaClient, actor: VerifiedFinanceActor, transferId: string, quantities: Array<{ itemId: string; quantity: string }>) {
  if (!actor.permissions.has("STOCK_TRANSFER_DISPATCH") || actor.isReadOnly) throw new FinanceServiceError(403, "FORBIDDEN", "Missing required permission: STOCK_TRANSFER_DISPATCH.");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "StockTransfer" WHERE "organizationId" = ${actor.organizationId} AND "id" = ${transferId} FOR UPDATE`;
    const transfer = await tx.stockTransfer.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: transferId } }, include: { items: true } });
    if (!transfer) throw new FinanceServiceError(404, "TRANSFER_NOT_FOUND", "Stock transfer not found.");
    if (transfer.status !== "APPROVED") throw new FinanceServiceError(409, "INVALID_STATUS_TRANSITION", "Only approved transfers can be dispatched.");
    if (transfer.sourceWarehouseId === transfer.destWarehouseId) throw new FinanceServiceError(422, "SAME_WAREHOUSE_TRANSFER", "Source and destination must differ.");
    if (new Set(quantities.map((line) => line.itemId)).size !== quantities.length || quantities.length !== transfer.items.length) throw new FinanceServiceError(400, "INVALID_DISPATCH_LINES", "Provide exactly one dispatch quantity per transfer item.");
    const itemMap = new Map(transfer.items.map((item) => [item.id, item]));
    const lines = quantities.map((line) => ({ line, item: itemMap.get(line.itemId) })).sort((a, b) => (a.item?.productId ?? "").localeCompare(b.item?.productId ?? ""));
    if (lines.some(({ item }) => !item)) throw new FinanceServiceError(404, "TRANSFER_ITEM_NOT_FOUND", "A transfer item does not belong to this transfer.");
    const pools = await lockInventoryPoolsDeterministic(tx, actor.organizationId, lines.map(({ item }) => ({ warehouseId: transfer.sourceWarehouseId, productId: item!.productId })));
    const sourceBalanceRows = await tx.inventoryBalance.findMany({
      where: {
        organizationId: actor.organizationId,
        warehouseId: transfer.sourceWarehouseId,
        productId: { in: [...new Set(lines.map(({ item }) => item!.productId))] },
      },
      select: { productId: true, reservedQuantity: true },
    });
    const reservedByProduct = new Map(sourceBalanceRows.map((row) => [row.productId, row.reservedQuantity.toString()]));
    const availablePools = new Map<string, string>();
    for (const { item } of lines) {
      const key = `${transfer.sourceWarehouseId}::${item!.productId}`;
      if (!availablePools.has(key)) {
        availablePools.set(key, subtractDecimalStrings(pools.get(key) ?? "0.0000", reservedByProduct.get(item!.productId) ?? "0.0000", 4));
      }
    }
    const period = await resolveOpenAccountingPeriod(tx, actor.organizationId, transfer.transferDate);
    for (const { line, item } of lines) {
      const quantity = addDecimalStrings("0", line.quantity, 4);
      if (compareDecimalStrings(quantity, "0", 4) <= 0 || compareDecimalStrings(quantity, item!.quantity.toString(), 4) > 0) throw new FinanceServiceError(422, "INVALID_DISPATCH_QUANTITY", "Dispatched quantity must be positive and no greater than requested.");
      const key = `${transfer.sourceWarehouseId}::${item!.productId}`;
      const balance = pools.get(key) ?? "0.0000";
      const available = availablePools.get(key) ?? "0.0000";
      if (compareDecimalStrings(available, quantity, 4) < 0) throw new FinanceServiceError(422, "INSUFFICIENT_STOCK", `Insufficient available stock for product ${item!.productId}.`);
      const movement = await tx.stockMovement.create({ data: { organizationId: actor.organizationId, warehouseId: transfer.sourceWarehouseId, productId: item!.productId, type: "TRANSFER_OUT", direction: "OUT", quantity: `-${quantity}`, balanceAfter: subtractDecimalStrings(balance, quantity, 4), reference: transfer.transferNumber, note: `Dispatch to ${transfer.destWarehouseId}`, idempotencyKey: `TRF-OUT:${item!.id}`, createdByUserId: actor.userId, businessDate: transfer.transferDate, occurredAt: transfer.transferDate } });
      await consumeFifoLayersInTx(tx, { organizationId: actor.organizationId, warehouseId: transfer.sourceWarehouseId, productId: item!.productId, quantity, sourceType: "TRANSFER_OUT", sourceId: item!.id, eventType: "TRANSFER_OUT", stockMovementId: movement.id, referenceType: "STOCK_TRANSFER_ITEM", referenceId: item!.id, businessDate: transfer.transferDate, periodId: period?.id ?? null, createdByUserId: actor.userId, note: `Transfer ${transfer.transferNumber} dispatched` });
      const next = subtractDecimalStrings(balance, quantity, 4);
      pools.set(key, next);
      availablePools.set(key, subtractDecimalStrings(available, quantity, 4));
      await tx.inventoryBalance.update({ where: { organizationId_productId_warehouseId: { organizationId: actor.organizationId, productId: item!.productId, warehouseId: transfer.sourceWarehouseId } }, data: { quantity: next } });
      await tx.stockTransferItem.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: item!.id } }, data: { dispatchedQty: quantity } });
    }
    const updated = await tx.stockTransfer.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: transferId } }, data: { status: "IN_TRANSIT", dispatchedByUserId: actor.userId, dispatchedAt: new Date() } });
    await tx.stockTransferHistory.create({ data: { organizationId: actor.organizationId, transferId, actorUserId: actor.userId, action: "DISPATCH", fromStatus: transfer.status, toStatus: "IN_TRANSIT" } });
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, action: "DISPATCH_STOCK_TRANSFER", entityType: "StockTransfer", entityId: transferId } });
    return updated;
  });
}

export async function receiveStockTransfer(prisma: PrismaClient, actor: VerifiedFinanceActor, transferId: string, lines: Array<{ itemId: string; receivedQty: string; damagedQty: string; missingQty: string; reason?: string }>, reason?: string, idempotencyKey?: string) {
  if (!actor.permissions.has("STOCK_TRANSFER_RECEIVE") || actor.isReadOnly) throw new FinanceServiceError(403, "FORBIDDEN", "Missing required permission: STOCK_TRANSFER_RECEIVE.");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "StockTransfer" WHERE "organizationId" = ${actor.organizationId} AND "id" = ${transferId} FOR UPDATE`;
    if (idempotencyKey) {
      const replay = await tx.stockTransferReceipt.findUnique({
        where: { organizationId_idempotencyKey: { organizationId: actor.organizationId, idempotencyKey } },
        include: { items: true },
      });
      if (replay) {
        if (replay.transferId !== transferId) throw new FinanceServiceError(409, "IDEMPOTENCY_KEY_CONFLICT", "Receipt idempotency key belongs to another transfer.");
        const existingLines = new Map(replay.items.map((item) => [item.transferItemId, item]));
        const sameLines = existingLines.size === lines.length && lines.every((line) => {
          const existing = existingLines.get(line.itemId);
          return existing !== undefined &&
            compareDecimalStrings(existing.receivedQty.toString(), line.receivedQty, 4) === 0 &&
            compareDecimalStrings(existing.damagedQty.toString(), line.damagedQty, 4) === 0 &&
            compareDecimalStrings(existing.missingQty.toString(), line.missingQty, 4) === 0 &&
            (existing.reason ?? null) === (line.reason?.trim() || null);
        });
        if (!sameLines || (replay.reason ?? null) !== (reason?.trim() || null)) {
          throw new FinanceServiceError(409, "IDEMPOTENCY_KEY_CONFLICT", "Receipt idempotency key was already used with different receipt details.");
        }
        return { receiptId: replay.id, idempotentReplay: true };
      }
    }
    const transfer = await tx.stockTransfer.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: transferId } }, include: { items: true } });
    if (!transfer) throw new FinanceServiceError(404, "TRANSFER_NOT_FOUND", "Stock transfer not found.");
    if (transfer.status !== "IN_TRANSIT" && transfer.status !== "PARTIALLY_RECEIVED") throw new FinanceServiceError(409, "TRANSFER_NOT_IN_TRANSIT", "Only dispatched transfers can be received.");
    if (new Set(lines.map((line) => line.itemId)).size !== lines.length || lines.length === 0) throw new FinanceServiceError(400, "INVALID_RECEIPT_LINES", "Receipt item lines must be unique and nonempty.");
    const byId = new Map(transfer.items.map((item) => [item.id, item]));
    const prepared = lines.map((line) => ({ line, item: byId.get(line.itemId) })).sort((a, b) => (a.item?.productId ?? "").localeCompare(b.item?.productId ?? ""));
    if (prepared.some(({ item }) => !item)) throw new FinanceServiceError(404, "TRANSFER_ITEM_NOT_FOUND", "A receipt item does not belong to this transfer.");
    const pools = await lockInventoryPoolsDeterministic(tx, actor.organizationId, prepared.map(({ item }) => ({ warehouseId: transfer.destWarehouseId, productId: item!.productId })));
    const period = await resolveOpenAccountingPeriod(tx, actor.organizationId, transfer.transferDate);
    const receipt = await tx.stockTransferReceipt.create({ data: { organizationId: actor.organizationId, transferId, receivedByUserId: actor.userId, reason: reason?.trim() || null, idempotencyKey: idempotencyKey ?? null } });
    for (const { line, item } of prepared) {
      const accepted = addDecimalStrings("0", line.receivedQty, 4); const damaged = addDecimalStrings("0", line.damagedQty, 4); const missing = addDecimalStrings("0", line.missingQty, 4);
      const accounted = addDecimalStrings(addDecimalStrings(accepted, damaged, 4), missing, 4);
      const oldAccounted = addDecimalStrings(addDecimalStrings(item!.receivedQty.toString(), item!.damagedQty.toString(), 4), item!.missingQty.toString(), 4);
      const remaining = subtractDecimalStrings(item!.dispatchedQty.toString(), oldAccounted, 4);
      if (compareDecimalStrings(accounted, "0", 4) <= 0 || compareDecimalStrings(accounted, remaining, 4) > 0) throw new FinanceServiceError(422, "RECEIPT_QUANTITY_EXCEEDED", `Receipt quantities exceed remaining dispatch quantity for ${item!.productId}.`);
      await tx.stockTransferReceiptItem.create({ data: { organizationId: actor.organizationId, receiptId: receipt.id, transferItemId: item!.id, receivedQty: accepted, damagedQty: damaged, missingQty: missing, reason: line.reason?.trim() ?? null } });
      if (compareDecimalStrings(accepted, "0", 4) > 0) {
        const movement = await tx.stockMovement.create({ data: { organizationId: actor.organizationId, warehouseId: transfer.destWarehouseId, productId: item!.productId, type: "TRANSFER_IN", direction: "IN", quantity: accepted, balanceAfter: addDecimalStrings(pools.get(`${transfer.destWarehouseId}::${item!.productId}`) ?? "0.0000", accepted, 4), reference: `${transfer.transferNumber}:${receipt.id}`, note: `Accepted receipt from ${transfer.sourceWarehouseId}`, idempotencyKey: `TRF-IN:${receipt.id}:${item!.id}`, createdByUserId: actor.userId, businessDate: transfer.transferDate, occurredAt: receipt.receivedAt } });
        const consumptions = await tx.fifoConsumption.findMany({ where: { organizationId: actor.organizationId, sourceType: "TRANSFER_OUT", sourceId: item!.id }, orderBy: [{ consumedAt: "asc" }, { id: "asc" }] });
        const allocations = allocateTransferReceiptToFifoSlices(consumptions, item!.receivedQty.toString(), accepted);
        for (const { slice, quantity: allocated } of allocations) {
            const layer = await tx.inventoryCostLayer.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: slice.layerId } } });
            if (!layer) throw new FinanceServiceError(409, "FIFO_LAYER_MISSING", "Original FIFO cost layer was not found.");
            const cost = computeLayerValuation(allocated, slice.unitCost.toString());
            const destinationLayer = await tx.inventoryCostLayer.create({ data: { organizationId: actor.organizationId, warehouseId: transfer.destWarehouseId, productId: item!.productId, sourceType: "TRANSFER_IN", sourceId: `${item!.id}:${receipt.id}:${slice.id}`, originLayerId: slice.layerId, receivedAt: slice.consumedAt, originalQty: allocated, remainingQty: allocated, originalUnitCost: slice.unitCost, effectiveUnitCost: slice.unitCost, currencyCode: layer.currencyCode, isClosed: false } });
            await tx.inventoryCostEvent.create({ data: { organizationId: actor.organizationId, warehouseId: transfer.destWarehouseId, productId: item!.productId, layerId: destinationLayer.id, eventType: "TRANSFER_IN", quantityDelta: allocated, unitCost: slice.unitCost, valueDelta: cost, stockMovementId: movement.id, referenceType: "STOCK_TRANSFER_RECEIPT", referenceId: receipt.id, idempotencyKey: `TRF-IN-EVT:${receipt.id}:${slice.id}`, businessDate: transfer.transferDate, periodId: period?.id ?? null, note: `Transfer ${transfer.transferNumber} receipt`, createdByUserId: actor.userId } });
        }
        const balanceKey = `${transfer.destWarehouseId}::${item!.productId}`; const next = addDecimalStrings(pools.get(balanceKey) ?? "0.0000", accepted, 4); pools.set(balanceKey, next);
        await tx.inventoryBalance.update({ where: { organizationId_productId_warehouseId: { organizationId: actor.organizationId, productId: item!.productId, warehouseId: transfer.destWarehouseId } }, data: { quantity: next } });
      }
      await tx.stockTransferItem.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: item!.id } }, data: { receivedQty: addDecimalStrings(item!.receivedQty.toString(), accepted, 4), damagedQty: addDecimalStrings(item!.damagedQty.toString(), damaged, 4), missingQty: addDecimalStrings(item!.missingQty.toString(), missing, 4) } });
    }
    const refreshed = await tx.stockTransferItem.findMany({ where: { organizationId: actor.organizationId, stockTransferId: transferId } });
    const complete = refreshed.every((item) => compareDecimalStrings(addDecimalStrings(addDecimalStrings(item.receivedQty.toString(), item.damagedQty.toString(), 4), item.missingQty.toString(), 4), item.dispatchedQty.toString(), 4) === 0);
    const status = complete ? "RECEIVED" : "PARTIALLY_RECEIVED";
    const updated = await tx.stockTransfer.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: transferId } }, data: { status, ...(complete ? { receivedByUserId: actor.userId, receivedAt: new Date() } : {}) } });
    await tx.stockTransferHistory.create({ data: { organizationId: actor.organizationId, transferId, actorUserId: actor.userId, action: "RECEIVE", fromStatus: transfer.status, toStatus: status, reason: reason?.trim() ?? null } });
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, action: "RECEIVE_STOCK_TRANSFER", entityType: "StockTransfer", entityId: transferId, metadata: { reason: reason?.trim() ?? null, receiptId: receipt.id } } });
    return { transfer: updated, receiptId: receipt.id };
  });
}
