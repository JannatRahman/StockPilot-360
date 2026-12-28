import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { PurchaseOrderStatus } from "@/generated/prisma/enums";
import { parseUtcIsoDate } from "./ap-math";
import { assertFinancePermission, type VerifiedFinanceActor } from "./auth";
import {
  allocateLandedCostAcrossLayers,
  computeLayerValuation,
  planFifoConsumption,
  type LandedCostAllocationMethodInput,
} from "./costing-math";
import {
  addDecimalStrings,
  compareDecimalStrings,
  formatScaledDecimal,
  multiplyDecimalStringsHalfUp,
  parseScaledDecimal,
  subtractDecimalStrings,
} from "./decimal";
import { FinanceServiceError } from "./errors";
import { PostgresFxRateProvider, type FxRateProvider } from "./fx-provider";
import { resolveOpenAccountingPeriod } from "./period-guard";
import { allocateTransferReceiptToFifoSlices } from "./transfer-fifo";

type DbClient = PrismaClient | Prisma.TransactionClient;

function actorRoleLabel(actor: VerifiedFinanceActor): string {
  return actor.roleKeys.join(",") || "MEMBER";
}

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
  const product = await tx.product.findUnique({
    where: { organizationId_id: { organizationId, id: productId } },
    select: {
      id: true,
      sku: true,
      name: true,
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

// ============================================================================
// READ QUERIES — LAYERS & COST EVENTS
// ============================================================================

export async function listInventoryCostLayers(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: {
    warehouseId?: string;
    productId?: string;
    currencyCode?: string;
    openOnly?: boolean;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertFinancePermission(actor, "INVENTORY_COST_READ");
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));

  const where: Prisma.InventoryCostLayerWhereInput = {
    organizationId: actor.organizationId,
    ...(options.warehouseId ? { warehouseId: options.warehouseId } : {}),
    ...(options.productId ? { productId: options.productId } : {}),
    ...(options.currencyCode
      ? { currencyCode: options.currencyCode.toUpperCase() }
      : {}),
    ...(options.openOnly ? { isClosed: false, remainingQty: { gt: 0 } } : {}),
  };

  const total = await prisma.inventoryCostLayer.count({ where });
  const rawItems = await prisma.inventoryCostLayer.findMany({
    where,
    include: {
      warehouse: { select: { id: true, code: true, name: true } },
      product: { select: { id: true, sku: true, name: true } },
    },
    orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  const items = rawItems.map((layer) => ({
    id: layer.id,
    warehouseId: layer.warehouseId,
    warehouseCode: layer.warehouse.code,
    warehouseName: layer.warehouse.name,
    productId: layer.productId,
    productSku: layer.product.sku,
    productName: layer.product.name,
    sourceType: layer.sourceType,
    sourceId: layer.sourceId,
    originLayerId: layer.originLayerId,
    receivedAt: layer.receivedAt.toISOString(),
    originalQty: addDecimalStrings("0", layer.originalQty.toString(), 4),
    remainingQty: addDecimalStrings("0", layer.remainingQty.toString(), 4),
    originalUnitCost: addDecimalStrings("0", layer.originalUnitCost.toString(), 6),
    effectiveUnitCost: addDecimalStrings("0", layer.effectiveUnitCost.toString(), 6),
    remainingValue: computeLayerValuation(
      layer.remainingQty.toString(),
      layer.effectiveUnitCost.toString(),
    ),
    currencyCode: layer.currencyCode,
    isClosed: layer.isClosed,
  }));

  return { items, total, page, pageSize };
}

export async function listInventoryCostEvents(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: {
    warehouseId?: string;
    productId?: string;
    eventType?: Prisma.EnumInventoryCostEventTypeFilter | string;
    fromDate?: string;
    toDate?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertFinancePermission(actor, "INVENTORY_COST_READ");
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));

  const where: Prisma.InventoryCostEventWhereInput = {
    organizationId: actor.organizationId,
    ...(options.warehouseId ? { warehouseId: options.warehouseId } : {}),
    ...(options.productId ? { productId: options.productId } : {}),
    ...(options.eventType
      ? {
          eventType: options.eventType as Prisma.InventoryCostEventWhereInput["eventType"],
        }
      : {}),
    ...(options.fromDate || options.toDate
      ? {
          businessDate: {
            ...(options.fromDate
              ? { gte: parseBusinessDate(options.fromDate, "fromDate") }
              : {}),
            ...(options.toDate
              ? { lte: parseBusinessDate(options.toDate, "toDate") }
              : {}),
          },
        }
      : {}),
  };

  const total = await prisma.inventoryCostEvent.count({ where });
  const rawItems = await prisma.inventoryCostEvent.findMany({
    where,
    include: {
      warehouse: { select: { id: true, code: true, name: true } },
      product: { select: { id: true, sku: true, name: true } },
      layer: { select: { id: true, currencyCode: true, sourceType: true } },
    },
    orderBy: [{ businessDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  const items = rawItems.map((e) => ({
    id: e.id,
    warehouseId: e.warehouseId,
    warehouseCode: e.warehouse.code,
    warehouseName: e.warehouse.name,
    productId: e.productId,
    productSku: e.product.sku,
    productName: e.product.name,
    layerId: e.layerId,
    currencyCode: e.layer?.currencyCode ?? null,
    eventType: e.eventType,
    quantityDelta: addDecimalStrings("0", e.quantityDelta.toString(), 4),
    unitCost: addDecimalStrings("0", e.unitCost.toString(), 6),
    valueDelta: addDecimalStrings("0", e.valueDelta.toString(), 4),
    stockMovementId: e.stockMovementId,
    referenceType: e.referenceType,
    referenceId: e.referenceId,
    businessDate: e.businessDate.toISOString().slice(0, 10),
    note: e.note,
    createdByUserId: e.createdByUserId,
    createdAt: e.createdAt.toISOString(),
  }));

  return { items, total, page, pageSize };
}

// ============================================================================
// 1. OPENING INVENTORY COST LAYER
// ============================================================================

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

export async function createOpeningInventoryCostLayer(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  input: CreateOpeningInventoryInput,
) {
  assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true });

  const qtyNorm = addDecimalStrings("0", input.quantity, 4);
  const costNorm = addDecimalStrings("0", input.unitCost, 6);
  if (compareDecimalStrings(qtyNorm, "0.0000", 4) <= 0) {
    throw new FinanceServiceError(400, "INVALID_QUANTITY", "Opening quantity must be > 0.");
  }
  if (compareDecimalStrings(costNorm, "0.000000", 6) < 0) {
    throw new FinanceServiceError(400, "INVALID_UNIT_COST", "Opening unit cost cannot be negative.");
  }

  const businessDate = parseBusinessDate(input.businessDate);
  const currencyCode = input.currencyCode.toUpperCase();
  const idempotencyKey = input.idempotencyKey?.trim() || undefined;

  return prisma.$transaction(async (tx) => {
    if (idempotencyKey) {
      const existingEvent = await tx.inventoryCostEvent.findUnique({
        where: {
          organizationId_idempotencyKey: {
            organizationId: actor.organizationId,
            idempotencyKey,
          },
        },
        include: { layer: true, stockMovement: true },
      });
      if (existingEvent) {
        return {
          layer: existingEvent.layer,
          event: existingEvent,
          movement: existingEvent.stockMovement,
          idempotentReplay: true,
        };
      }
    }

    const period = await resolveOpenAccountingPeriod(tx, actor.organizationId, businessDate);
    await ensureWarehouseAndProduct(tx, actor.organizationId, input.warehouseId, input.productId);

    const currency = await tx.currency.findUnique({ where: { code: currencyCode } });
    if (!currency) {
      throw new FinanceServiceError(400, "UNKNOWN_CURRENCY", `Currency ${currencyCode} not found.`);
    }

    const currentBalance = await lockInventoryPool(
      tx,
      actor.organizationId,
      input.warehouseId,
      input.productId,
    );
    const newBalance = addDecimalStrings(currentBalance, qtyNorm, 4);
    const valueDelta = computeLayerValuation(qtyNorm, costNorm);

    const movement = await tx.stockMovement.create({
      data: {
        organizationId: actor.organizationId,
        warehouseId: input.warehouseId,
        productId: input.productId,
        type: "OPENING",
        quantity: qtyNorm,
        reference: input.reference ?? "OPENING-BALANCE",
        note: input.note ?? null,
        idempotencyKey: idempotencyKey ? `MOV:${idempotencyKey}` : null,
        createdByUserId: actor.userId,
        businessDate,
        occurredAt: businessDate,
      },
    });

    const layer = await tx.inventoryCostLayer.create({
      data: {
        organizationId: actor.organizationId,
        warehouseId: input.warehouseId,
        productId: input.productId,
        sourceType: "OPENING",
        sourceId: movement.id,
        receivedAt: businessDate,
        originalQty: qtyNorm,
        remainingQty: qtyNorm,
        originalUnitCost: costNorm,
        effectiveUnitCost: costNorm,
        currencyCode,
        isClosed: false,
      },
    });

    const event = await tx.inventoryCostEvent.create({
      data: {
        organizationId: actor.organizationId,
        warehouseId: input.warehouseId,
        productId: input.productId,
        layerId: layer.id,
        eventType: "OPENING_COST",
        quantityDelta: qtyNorm,
        unitCost: costNorm,
        valueDelta,
        stockMovementId: movement.id,
        referenceType: "OPENING_BALANCE",
        referenceId: movement.id,
        idempotencyKey: idempotencyKey ?? null,
        businessDate,
        periodId: period?.id ?? null,
        note: input.note ?? null,
        createdByUserId: actor.userId,
      },
    });

    await tx.inventoryBalance.update({
      where: {
        organizationId_productId_warehouseId: {
          organizationId: actor.organizationId,
          productId: input.productId,
          warehouseId: input.warehouseId,
        },
      },
      data: { quantity: newBalance },
    });

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "CREATE_OPENING_COST_LAYER",
        resourceType: "InventoryCostLayer",
        resourceId: layer.id,
        status: "SUCCESS",
        metadata: {
          warehouseId: input.warehouseId,
          productId: input.productId,
          quantity: qtyNorm,
          unitCost: costNorm,
          currencyCode,
          valueDelta,
        },
      },
    });

    return { layer, event, movement, idempotentReplay: false };
  });
}

// ============================================================================
// 2. GRN RECEIPT POSTING -> FIFO COST LAYER CREATION
// ============================================================================

export async function postGrnToCostLayers(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  grnId: string,
  options: { postingDate?: string; idempotencyKey?: string } = {},
) {
  assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true });

  return prisma.$transaction(async (tx) => {
    const lockedGrn = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "GoodsReceivedNote"
      WHERE "organizationId" = ${actor.organizationId}
        AND "id" = ${grnId}
      FOR UPDATE
    `;
    if (lockedGrn.length === 0) {
      throw new FinanceServiceError(404, "GRN_NOT_FOUND", "Goods received note not found.");
    }

    const grn = await tx.goodsReceivedNote.findUnique({
      where: { organizationId_id: { organizationId: actor.organizationId, id: grnId } },
      include: {
        items: { orderBy: { id: "asc" } },
      },
    });
    if (!grn) {
      throw new FinanceServiceError(404, "GRN_NOT_FOUND", "Goods received note not found.");
    }
    if (grn.status === "POSTED") {
      const existingLayers = await tx.inventoryCostLayer.findMany({
        where: {
          organizationId: actor.organizationId,
          sourceType: "GRN",
          sourceId: { in: grn.items.map((i) => i.id) },
        },
        orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
      });
      return { grn, layers: existingLayers, alreadyPosted: true };
    }
    if (grn.status !== "DRAFT") {
      throw new FinanceServiceError(
        422,
        "INVALID_STATUS_TRANSITION",
        `Only DRAFT GRNs can be posted (current status: ${grn.status}).`,
      );
    }
    if (grn.items.length === 0) {
      throw new FinanceServiceError(422, "EMPTY_GRN", "GRN has no items to post.");
    }

    let previousPurchaseOrderStatus: string | null = null;
    if (grn.purchaseOrderId) {
      const lockedPurchaseOrder = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "PurchaseOrder"
        WHERE "organizationId" = ${actor.organizationId}
          AND "id" = ${grn.purchaseOrderId}
        FOR UPDATE
      `;
      if (lockedPurchaseOrder.length === 0) {
        throw new FinanceServiceError(
          404,
          "PURCHASE_ORDER_NOT_FOUND",
          "Linked purchase order not found in this organization.",
        );
      }

      const purchaseOrder = await tx.purchaseOrder.findUnique({
        where: {
          organizationId_id: {
            organizationId: actor.organizationId,
            id: grn.purchaseOrderId,
          },
        },
        select: { id: true, supplierId: true, warehouseId: true, status: true },
      });
      if (
        !purchaseOrder ||
        purchaseOrder.supplierId !== grn.supplierId ||
        purchaseOrder.warehouseId !== grn.warehouseId
      ) {
        throw new FinanceServiceError(
          422,
          "GRN_PURCHASE_ORDER_MISMATCH",
          "The linked purchase order must match the GRN supplier and warehouse.",
        );
      }
      if (!["APPROVED", "SENT_TO_SUPPLIER", "PARTIALLY_RECEIVED"].includes(purchaseOrder.status)) {
        throw new FinanceServiceError(
          422,
          "PURCHASE_ORDER_NOT_RECEIVABLE",
          `The linked purchase order cannot receive goods while its status is ${purchaseOrder.status}.`,
        );
      }
      previousPurchaseOrderStatus = purchaseOrder.status;

      if (grn.items.some((item) => !item.poItemId)) {
        throw new FinanceServiceError(
          422,
          "PO_ITEM_REQUIRED",
          "Every item on a purchase-order-linked GRN must reference a purchase-order item.",
        );
      }

      const poItemIds = [...new Set(grn.items.map((item) => item.poItemId!))].sort();
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "PurchaseOrderItem"
        WHERE "organizationId" = ${actor.organizationId}
          AND "purchaseOrderId" = ${grn.purchaseOrderId}
        ORDER BY "id" ASC
        FOR UPDATE
      `;

      const purchaseOrderItems = await tx.purchaseOrderItem.findMany({
        where: {
          organizationId: actor.organizationId,
          purchaseOrderId: grn.purchaseOrderId,
          id: { in: poItemIds },
        },
        select: { id: true, productId: true, orderedQty: true, receivedQty: true },
        orderBy: { id: "asc" },
      });
      const purchaseOrderItemById = new Map(purchaseOrderItems.map((item) => [item.id, item]));

      for (const grnItem of grn.items) {
        const poItem = purchaseOrderItemById.get(grnItem.poItemId!);
        if (!poItem || poItem.productId !== grnItem.productId) {
          throw new FinanceServiceError(
            422,
            "PO_ITEM_LINK_MISMATCH",
            "Every GRN item must reference a matching product item on its linked purchase order.",
          );
        }
      }

      const receivedByPoItemId = new Map<string, string>();
      for (const item of grn.items) {
        const poItemId = item.poItemId!;
        receivedByPoItemId.set(
          poItemId,
          addDecimalStrings(receivedByPoItemId.get(poItemId) ?? "0.0000", item.receivedQty.toString(), 4),
        );
      }

      for (const [poItemId, receiptQty] of receivedByPoItemId) {
        const poItem = purchaseOrderItemById.get(poItemId)!;
        const outstandingQty = subtractDecimalStrings(
          poItem.orderedQty.toString(),
          poItem.receivedQty.toString(),
          4,
        );
        if (compareDecimalStrings(receiptQty, outstandingQty, 4) > 0) {
          throw new FinanceServiceError(
            422,
            "PO_RECEIPT_EXCEEDS_OUTSTANDING",
            `GRN quantity ${receiptQty} exceeds the outstanding quantity ${outstandingQty} for purchase-order item ${poItemId}.`,
          );
        }
      }
    } else if (grn.items.some((item) => item.poItemId)) {
      throw new FinanceServiceError(
        422,
        "PO_ITEM_WITHOUT_PURCHASE_ORDER",
        "A GRN item cannot reference a purchase-order item unless the GRN is linked to that purchase order.",
      );
    }

    const businessDate = options.postingDate
      ? parseBusinessDate(options.postingDate, "postingDate")
      : grn.receivedDate;
    const period = await resolveOpenAccountingPeriod(tx, actor.organizationId, businessDate);

    // Lock all involved pools deterministically
    const poolBalances = await lockInventoryPoolsDeterministic(
      tx,
      actor.organizationId,
      grn.items.map((i) => ({ warehouseId: grn.warehouseId, productId: i.productId })),
    );

    const createdLayers = [];
    const createdEvents = [];
    const createdMovements = [];

    for (const item of grn.items) {
      const qtyNorm = addDecimalStrings("0", item.receivedQty.toString(), 4);
      const costNorm = addDecimalStrings("0", item.estimatedUnitCost.toString(), 6);
      const valueDelta = computeLayerValuation(qtyNorm, costNorm);
      const movIdemp = `GRN-MOV:${item.id}`;
      const evtIdemp = `GRN-EVT:${item.id}`;

      const movement = await tx.stockMovement.create({
        data: {
          organizationId: actor.organizationId,
          warehouseId: grn.warehouseId,
          productId: item.productId,
          type: "INBOUND",
          quantity: qtyNorm,
          reference: grn.grnNumber,
          note: `GRN receipt posting (${grn.grnNumber})`,
          idempotencyKey: movIdemp,
          createdByUserId: actor.userId,
          businessDate,
          occurredAt: grn.receivedAt,
        },
      });
      createdMovements.push(movement);

      const layer = await tx.inventoryCostLayer.create({
        data: {
          organizationId: actor.organizationId,
          warehouseId: grn.warehouseId,
          productId: item.productId,
          sourceType: "GRN",
          sourceId: item.id,
          receivedAt: grn.receivedAt,
          originalQty: qtyNorm,
          remainingQty: qtyNorm,
          originalUnitCost: costNorm,
          effectiveUnitCost: costNorm,
          currencyCode: item.currencyCode.toUpperCase(),
          isClosed: false,
        },
      });
      createdLayers.push(layer);

      const event = await tx.inventoryCostEvent.create({
        data: {
          organizationId: actor.organizationId,
          warehouseId: grn.warehouseId,
          productId: item.productId,
          layerId: layer.id,
          eventType: "RECEIPT_COST",
          quantityDelta: qtyNorm,
          unitCost: costNorm,
          valueDelta,
          stockMovementId: movement.id,
          referenceType: "GRN_ITEM",
          referenceId: item.id,
          idempotencyKey: evtIdemp,
          businessDate,
          periodId: period?.id ?? null,
          note: `GRN ${grn.grnNumber}`,
          createdByUserId: actor.userId,
        },
      });
      createdEvents.push(event);

      const poolKey = `${grn.warehouseId}::${item.productId}`;
      const nextQty = addDecimalStrings(poolBalances.get(poolKey) ?? "0.0000", qtyNorm, 4);
      poolBalances.set(poolKey, nextQty);

      await tx.inventoryBalance.update({
        where: {
          organizationId_productId_warehouseId: {
            organizationId: actor.organizationId,
            productId: item.productId,
            warehouseId: grn.warehouseId,
          },
        },
        data: { quantity: nextQty },
      });

      if (item.poItemId) {
        await tx.purchaseOrderItem.update({
          where: {
            organizationId_id: {
              organizationId: actor.organizationId,
              id: item.poItemId,
            },
          },
          data: {
            receivedQty: { increment: qtyNorm },
          },
        });
      }
    }

    let nextPurchaseOrderStatus: PurchaseOrderStatus | null = null;
    if (grn.purchaseOrderId) {
      const poItems = await tx.purchaseOrderItem.findMany({
        where: { organizationId: actor.organizationId, purchaseOrderId: grn.purchaseOrderId },
        select: { orderedQty: true, receivedQty: true },
      });
      const allReceived =
        poItems.length > 0 &&
        poItems.every(
          (pi) => compareDecimalStrings(pi.receivedQty.toString(), pi.orderedQty.toString(), 4) >= 0,
        );
      nextPurchaseOrderStatus = allReceived ? "RECEIVED" : "PARTIALLY_RECEIVED";
      await tx.purchaseOrder.update({
        where: {
          organizationId_id: {
            organizationId: actor.organizationId,
            id: grn.purchaseOrderId,
          },
        },
        data: { status: nextPurchaseOrderStatus },
      });
    }

    const postedGrn = await tx.goodsReceivedNote.update({
      where: { organizationId_id: { organizationId: actor.organizationId, id: grn.id } },
      data: { status: "POSTED", postedAt: new Date() },
    });

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "POST_GRN_COST_LAYERS",
        resourceType: "GoodsReceivedNote",
        resourceId: grn.id,
        status: "SUCCESS",
        metadata: {
          grnNumber: grn.grnNumber,
          layersCreated: createdLayers.length,
          purchaseOrderId: grn.purchaseOrderId,
          ...(previousPurchaseOrderStatus && nextPurchaseOrderStatus
            ? {
                purchaseOrderFromStatus: previousPurchaseOrderStatus,
                purchaseOrderToStatus: nextPurchaseOrderStatus,
              }
            : {}),
        },
      },
    });

    return {
      grn: postedGrn,
      layers: createdLayers,
      events: createdEvents,
      movements: createdMovements,
      alreadyPosted: false,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

// ============================================================================
// 3. WAREHOUSE TRANSFERS (PRESERVE ORIGINAL FIFO LAYERS & UNIT COSTS)
// ============================================================================

export async function listStockTransfers(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: { status?: string; page?: number; pageSize?: number } = {},
) {
  assertFinancePermission(actor, "INVENTORY_COST_READ");
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));

  const where: Prisma.StockTransferWhereInput = {
    organizationId: actor.organizationId,
    ...(options.status &&
    ["DRAFT", "IN_TRANSIT", "RECEIVED", "CANCELLED"].includes(options.status)
      ? {
          status: options.status as "DRAFT" | "IN_TRANSIT" | "RECEIVED" | "CANCELLED",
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

  const createdDestLayers = [];
  const createdEvents = [];
  const createdMovements = [];

  for (const item of transfer.items) {
    const qtyNorm = addDecimalStrings("0", item.quantity.toString(), 4);

    // 1. Outbound stock movement
    const outMovement = await tx.stockMovement.create({
      data: {
        organizationId: actor.organizationId,
        warehouseId: transfer.sourceWarehouseId,
        productId: item.productId,
        type: "TRANSFER_OUT",
        quantity: `-${qtyNorm}`,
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
    const srcKey = `${transfer.sourceWarehouseId}::${item.productId}`;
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
        quantity: qtyNorm,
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
      actorName: actor.name,
      actorRole: actorRoleLabel(actor),
      action: "EXECUTE_STOCK_TRANSFER",
      resourceType: "StockTransfer",
      resourceId: transfer.id,
      status: "SUCCESS",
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
      select: { id: true },
    });
    if (!destWh) {
      throw new FinanceServiceError(404, "WAREHOUSE_NOT_FOUND", "Destination warehouse not found.");
    }

    for (const item of input.items) {
      const prod = await tx.product.findUnique({
        where: { organizationId_id: { organizationId: actor.organizationId, id: item.productId } },
        select: { id: true },
      });
      if (!prod) {
        throw new FinanceServiceError(404, "PRODUCT_NOT_FOUND", `Product ${item.productId} not found.`);
      }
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
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, actorName: actor.name, actorRole: actorRoleLabel(actor), action: "CREATE_STOCK_TRANSFER", resourceType: "StockTransfer", resourceId: created.id, status: "SUCCESS" } });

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
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, actorName: actor.name, actorRole: actorRoleLabel(actor), action: `${decision}_STOCK_TRANSFER`, resourceType: "StockTransfer", resourceId: transferId, status: "SUCCESS", reason: reason?.trim() ?? null } });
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
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, actorName: actor.name, actorRole: actorRoleLabel(actor), action: "SUBMIT_STOCK_TRANSFER", resourceType: "StockTransfer", resourceId: transferId, status: "SUCCESS" } });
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
    const period = await resolveOpenAccountingPeriod(tx, actor.organizationId, transfer.transferDate);
    for (const { line, item } of lines) {
      const quantity = addDecimalStrings("0", line.quantity, 4);
      if (compareDecimalStrings(quantity, "0", 4) <= 0 || compareDecimalStrings(quantity, item!.quantity.toString(), 4) > 0) throw new FinanceServiceError(422, "INVALID_DISPATCH_QUANTITY", "Dispatched quantity must be positive and no greater than requested.");
      const key = `${transfer.sourceWarehouseId}::${item!.productId}`;
      const available = pools.get(key) ?? "0.0000";
      if (compareDecimalStrings(available, quantity, 4) < 0) throw new FinanceServiceError(422, "INSUFFICIENT_STOCK", `Insufficient available stock for product ${item!.productId}.`);
      const movement = await tx.stockMovement.create({ data: { organizationId: actor.organizationId, warehouseId: transfer.sourceWarehouseId, productId: item!.productId, type: "TRANSFER_OUT", quantity: `-${quantity}`, reference: transfer.transferNumber, note: `Dispatch to ${transfer.destWarehouseId}`, idempotencyKey: `TRF-OUT:${item!.id}`, createdByUserId: actor.userId, businessDate: transfer.transferDate, occurredAt: transfer.transferDate } });
      await consumeFifoLayersInTx(tx, { organizationId: actor.organizationId, warehouseId: transfer.sourceWarehouseId, productId: item!.productId, quantity, sourceType: "TRANSFER_OUT", sourceId: item!.id, eventType: "TRANSFER_OUT", stockMovementId: movement.id, referenceType: "STOCK_TRANSFER_ITEM", referenceId: item!.id, businessDate: transfer.transferDate, periodId: period?.id ?? null, createdByUserId: actor.userId, note: `Transfer ${transfer.transferNumber} dispatched` });
      const next = subtractDecimalStrings(available, quantity, 4); pools.set(key, next);
      await tx.inventoryBalance.update({ where: { organizationId_productId_warehouseId: { organizationId: actor.organizationId, productId: item!.productId, warehouseId: transfer.sourceWarehouseId } }, data: { quantity: next } });
      await tx.stockTransferItem.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: item!.id } }, data: { dispatchedQty: quantity } });
    }
    const updated = await tx.stockTransfer.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: transferId } }, data: { status: "IN_TRANSIT", dispatchedByUserId: actor.userId, dispatchedAt: new Date() } });
    await tx.stockTransferHistory.create({ data: { organizationId: actor.organizationId, transferId, actorUserId: actor.userId, action: "DISPATCH", fromStatus: transfer.status, toStatus: "IN_TRANSIT" } });
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, actorName: actor.name, actorRole: actorRoleLabel(actor), action: "DISPATCH_STOCK_TRANSFER", resourceType: "StockTransfer", resourceId: transferId, status: "SUCCESS" } });
    return updated;
  });
}

export async function receiveStockTransfer(prisma: PrismaClient, actor: VerifiedFinanceActor, transferId: string, lines: Array<{ itemId: string; receivedQty: string; damagedQty: string; missingQty: string; reason?: string }>, reason?: string, idempotencyKey?: string) {
  if (!actor.permissions.has("STOCK_TRANSFER_RECEIVE") || actor.isReadOnly) throw new FinanceServiceError(403, "FORBIDDEN", "Missing required permission: STOCK_TRANSFER_RECEIVE.");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "StockTransfer" WHERE "organizationId" = ${actor.organizationId} AND "id" = ${transferId} FOR UPDATE`;
    if (idempotencyKey) {
      const replay = await tx.stockTransferReceipt.findUnique({ where: { organizationId_idempotencyKey: { organizationId: actor.organizationId, idempotencyKey } } });
      if (replay) {
        if (replay.transferId !== transferId) throw new FinanceServiceError(409, "IDEMPOTENCY_KEY_CONFLICT", "Receipt idempotency key belongs to another transfer.");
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
        const movement = await tx.stockMovement.create({ data: { organizationId: actor.organizationId, warehouseId: transfer.destWarehouseId, productId: item!.productId, type: "TRANSFER_IN", quantity: accepted, reference: `${transfer.transferNumber}:${receipt.id}`, note: `Accepted receipt from ${transfer.sourceWarehouseId}`, idempotencyKey: `TRF-IN:${receipt.id}:${item!.id}`, createdByUserId: actor.userId, businessDate: transfer.transferDate, occurredAt: receipt.receivedAt } });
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
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, actorName: actor.name, actorRole: actorRoleLabel(actor), action: "RECEIVE_STOCK_TRANSFER", resourceType: "StockTransfer", resourceId: transferId, status: "SUCCESS", reason: reason?.trim() ?? null } });
    return { transfer: updated, receiptId: receipt.id };
  });
}

// ============================================================================
// 4. LANDED COST DOCUMENTS & ALLOCATION (QUANTITY / VALUE / WEIGHT / VOLUME)
// ============================================================================

export async function listLandedCostDocuments(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: { status?: string; costType?: string; page?: number; pageSize?: number } = {},
) {
  assertFinancePermission(actor, "INVENTORY_COST_READ");
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));

  const where: Prisma.LandedCostDocumentWhereInput = {
    organizationId: actor.organizationId,
    ...(options.status ? { status: options.status as Prisma.LandedCostDocumentWhereInput["status"] } : {}),
    ...(options.costType ? { costType: options.costType as Prisma.LandedCostDocumentWhereInput["costType"] } : {}),
  };

  const total = await prisma.landedCostDocument.count({ where });
  const items = await prisma.landedCostDocument.findMany({
    where,
    include: {
      allocations: {
        include: {
          targetLayer: {
            select: {
              id: true,
              productId: true,
              warehouseId: true,
              currencyCode: true,
            },
          },
        },
        orderBy: { id: "asc" },
      },
    },
    orderBy: [{ documentDate: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  return { items, total, page, pageSize };
}

export async function createLandedCostDocument(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  input: {
    documentNumber: string;
    costType: "FREIGHT" | "CUSTOMS_DUTY" | "INSURANCE" | "HANDLING" | "OTHER";
    allocationMethod?: LandedCostAllocationMethodInput;
    currencyCode: string;
    totalAmount: string;
    documentDate: string;
    reference?: string | null;
    notes?: string | null;
    idempotencyKey?: string;
  },
  deps: { fxProvider?: FxRateProvider } = {},
) {
  assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true });

  const documentDate = parseBusinessDate(input.documentDate, "documentDate");
  const currencyCode = input.currencyCode.toUpperCase();
  const totalAmount = addDecimalStrings("0", input.totalAmount, 4);
  if (compareDecimalStrings(totalAmount, "0.0000", 4) <= 0) {
    throw new FinanceServiceError(400, "INVALID_AMOUNT", "Landed cost amount must be > 0.");
  }
  const idempotencyKey = input.idempotencyKey?.trim() || undefined;
  const fxProvider = deps.fxProvider ?? new PostgresFxRateProvider(prisma);

  return prisma.$transaction(async (tx) => {
    if (idempotencyKey) {
      const existing = await tx.landedCostDocument.findUnique({
        where: {
          organizationId_idempotencyKey: {
            organizationId: actor.organizationId,
            idempotencyKey,
          },
        },
      });
      if (existing) {
        return { document: existing, idempotentReplay: true };
      }
    }

    const org = await tx.organization.findUnique({
      where: { id: actor.organizationId },
      select: { baseCurrencyCode: true, defaultLandedCostMethod: true },
    });
    const baseCurrency = org?.baseCurrencyCode ?? currencyCode;
    const fx = await fxProvider.resolveRate({
      organizationId: actor.organizationId,
      fromCurrencyCode: currencyCode,
      toCurrencyCode: baseCurrency,
      asOfDate: documentDate,
    });
    const baseTotalAmount = multiplyDecimalStringsHalfUp(totalAmount, fx.rate, 4, 8, 4);

    const document = await tx.landedCostDocument.create({
      data: {
        organizationId: actor.organizationId,
        documentNumber: input.documentNumber.trim(),
        costType: input.costType,
        allocationMethod: input.allocationMethod ?? org?.defaultLandedCostMethod ?? "VALUE",
        currencyCode,
        fxRate: fx.rate,
        totalAmount,
        baseTotalAmount,
        documentDate,
        status: "DRAFT",
        reference: input.reference ?? null,
        notes: input.notes ?? null,
        idempotencyKey: idempotencyKey ?? null,
        createdByUserId: actor.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "CREATE_LANDED_COST_DOCUMENT",
        resourceType: "LandedCostDocument",
        resourceId: document.id,
        status: "SUCCESS",
        metadata: {
          documentNumber: document.documentNumber,
          costType: document.costType,
          allocationMethod: document.allocationMethod,
          currencyCode,
          totalAmount,
          baseTotalAmount,
          fxRate: fx.rate,
        },
      },
    });

    return { document, idempotentReplay: false };
  });
}

export async function allocateLandedCostDocument(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  documentId: string,
  input: {
    targetLayerIds: string[];
    allocationMethod?: LandedCostAllocationMethodInput;
    businessDate?: string;
    idempotencyKey?: string;
  },
) {
  assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true });

  const uniqueLayerIds = [...new Set(input.targetLayerIds)].sort();
  if (uniqueLayerIds.length === 0) {
    throw new FinanceServiceError(400, "MISSING_TARGET_LAYERS", "Provide at least one targetLayerId.");
  }

  return prisma.$transaction(async (tx) => {
    // Lock document row first
    const lockedDocs = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "LandedCostDocument"
      WHERE "organizationId" = ${actor.organizationId} AND "id" = ${documentId}
      FOR UPDATE
    `;
    if (lockedDocs.length === 0) {
      throw new FinanceServiceError(404, "LANDED_COST_NOT_FOUND", "Landed cost document not found.");
    }

    const doc = await tx.landedCostDocument.findUnique({
      where: {
        organizationId_id: { organizationId: actor.organizationId, id: documentId },
      },
      include: { allocations: true },
    });
    if (!doc) {
      throw new FinanceServiceError(404, "LANDED_COST_NOT_FOUND", "Landed cost document not found.");
    }
    if (doc.status === "ALLOCATED") {
      throw new FinanceServiceError(
        409,
        "LANDED_COST_ALREADY_ALLOCATED",
        `Landed cost document ${doc.documentNumber} is already allocated.`,
      );
    }
    if (doc.status === "CANCELLED") {
      throw new FinanceServiceError(
        422,
        "INVALID_STATUS_TRANSITION",
        "Cancelled landed cost document cannot be allocated.",
      );
    }

    const businessDate = input.businessDate
      ? parseBusinessDate(input.businessDate, "businessDate")
      : doc.documentDate;
    const period = await resolveOpenAccountingPeriod(tx, actor.organizationId, businessDate);

    // Lock target layers in deterministic ID order
    for (const lid of uniqueLayerIds) {
      await tx.$queryRaw`
        SELECT "id" FROM "InventoryCostLayer"
        WHERE "organizationId" = ${actor.organizationId} AND "id" = ${lid}
        FOR UPDATE
      `;
    }

    const targetLayers = await tx.inventoryCostLayer.findMany({
      where: {
        organizationId: actor.organizationId,
        id: { in: uniqueLayerIds },
      },
      include: {
        product: { select: { id: true, weightKg: true, volumeM3: true } },
      },
      orderBy: { id: "asc" },
    });

    if (targetLayers.length !== uniqueLayerIds.length) {
      throw new FinanceServiceError(
        404,
        "COST_LAYER_NOT_FOUND",
        "One or more target cost layers were not found in this organization.",
      );
    }

    const org = await tx.organization.findUnique({
      where: { id: actor.organizationId },
      select: { baseCurrencyCode: true },
    });

    const layerCurrencies = new Set(targetLayers.map((l) => l.currencyCode));
    let amountToAllocate: string;
    if (layerCurrencies.size === 1 && layerCurrencies.has(doc.currencyCode)) {
      amountToAllocate = doc.totalAmount.toString();
    } else if (
      org?.baseCurrencyCode &&
      layerCurrencies.size === 1 &&
      layerCurrencies.has(org.baseCurrencyCode)
    ) {
      amountToAllocate = doc.baseTotalAmount.toString();
    } else {
      throw new FinanceServiceError(
        422,
        "CURRENCY_MISMATCH",
        "Target cost layers must share the landed cost currency or organization base currency.",
      );
    }

    const method = input.allocationMethod ?? doc.allocationMethod;

    let plan;
    try {
      plan = allocateLandedCostAcrossLayers(
        targetLayers.map((l) => ({
          id: l.id,
          originalQty: l.originalQty.toString(),
          remainingQty: l.remainingQty.toString(),
          originalUnitCost: l.originalUnitCost.toString(),
          effectiveUnitCost: l.effectiveUnitCost.toString(),
          productWeightKg: l.product.weightKg?.toString() ?? null,
          productVolumeM3: l.product.volumeM3?.toString() ?? null,
        })),
        amountToAllocate,
        method,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Invalid allocation basis";
      if (msg.startsWith("MISSING_WEIGHT:")) {
        throw new FinanceServiceError(
          422,
          "MISSING_PRODUCT_WEIGHT",
          `Target layer ${msg.split(":")[1]} references a product without weightKg configured.`,
        );
      }
      if (msg.startsWith("MISSING_VOLUME:")) {
        throw new FinanceServiceError(
          422,
          "MISSING_PRODUCT_VOLUME",
          `Target layer ${msg.split(":")[1]} references a product without volumeM3 configured.`,
        );
      }
      if (msg.startsWith("ZERO_BASIS:")) {
        throw new FinanceServiceError(
          422,
          "ZERO_ALLOCATION_BASIS",
          `Total allocation basis is zero for method ${method}.`,
        );
      }
      throw err;
    }

    const layerMap = new Map(targetLayers.map((l) => [l.id, l]));
    const createdAllocations = [];
    const createdEvents = [];

    for (const item of plan) {
      const layer = layerMap.get(item.targetLayerId)!;
      const alloc = await tx.landedCostAllocation.create({
        data: {
          organizationId: actor.organizationId,
          landedCostDocumentId: doc.id,
          targetLayerId: layer.id,
          basisValue: item.basisValue,
          allocatedAmountBase: item.allocatedAmount,
          unitCostIncrement: item.unitCostIncrement,
        },
      });
      createdAllocations.push(alloc);

      await tx.inventoryCostLayer.update({
        where: { organizationId_id: { organizationId: actor.organizationId, id: layer.id } },
        data: { effectiveUnitCost: item.newEffectiveUnitCost },
      });

      const evt = await tx.inventoryCostEvent.create({
        data: {
          organizationId: actor.organizationId,
          warehouseId: layer.warehouseId,
          productId: layer.productId,
          layerId: layer.id,
          eventType: "LANDED_COST_ALLOCATION",
          quantityDelta: "0.0000",
          unitCost: item.unitCostIncrement,
          valueDelta: item.inventoryValueDelta,
          referenceType: "LANDED_COST_DOCUMENT",
          referenceId: doc.id,
          idempotencyKey: `LC:${doc.id}:${layer.id}`,
          businessDate,
          periodId: period?.id ?? null,
          note: `${doc.costType} (${method}) from ${doc.documentNumber}`,
          createdByUserId: actor.userId,
        },
      });
      createdEvents.push(evt);
    }

    const updatedDoc = await tx.landedCostDocument.update({
      where: { organizationId_id: { organizationId: actor.organizationId, id: doc.id } },
      data: {
        allocationMethod: method,
        status: "ALLOCATED",
        allocatedAt: new Date(),
      },
    });

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "ALLOCATE_LANDED_COST",
        resourceType: "LandedCostDocument",
        resourceId: doc.id,
        status: "SUCCESS",
        metadata: {
          documentNumber: doc.documentNumber,
          allocationMethod: method,
          allocatedAmount: amountToAllocate,
          layerCount: createdAllocations.length,
        },
      },
    });

    return {
      document: updatedDoc,
      allocations: createdAllocations,
      events: createdEvents,
    };
  });
}

// ============================================================================
// 5. STOCK ADJUSTMENTS & IMMUTABLE COMPENSATING REVERSALS
// ============================================================================

export async function listStockAdjustments(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: { warehouseId?: string; productId?: string; page?: number; pageSize?: number } = {},
) {
  assertFinancePermission(actor, "INVENTORY_COST_READ");
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));

  const where: Prisma.StockAdjustmentWhereInput = {
    organizationId: actor.organizationId,
    ...(options.warehouseId ? { warehouseId: options.warehouseId } : {}),
    ...(options.productId ? { productId: options.productId } : {}),
  };

  const total = await prisma.stockAdjustment.count({ where });
  const items = await prisma.stockAdjustment.findMany({
    where,
    include: {
      warehouse: { select: { id: true, code: true, name: true } },
      product: { select: { id: true, sku: true, name: true } },
    },
    orderBy: [{ adjustmentDate: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  return { items, total, page, pageSize };
}

export async function createAndPostStockAdjustment(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  input: {
    adjustmentNumber: string;
    warehouseId: string;
    productId: string;
    type: "INCREASE" | "DECREASE" | "WRITE_OFF" | "REVALUATION";
    quantityDelta: string;
    unitCost?: string | null;
    currencyCode?: string | null;
    reason: string;
    adjustmentDate: string;
    idempotencyKey?: string;
  },
  transactionClient?: Prisma.TransactionClient,
) {
  assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true });

  const businessDate = parseBusinessDate(input.adjustmentDate, "adjustmentDate");
  const idempotencyKey = input.idempotencyKey?.trim() || undefined;
  const qtyScaled = parseScaledDecimal(input.quantityDelta, 4);
  const qtyNorm = formatScaledDecimal(qtyScaled, 4);

  if (input.type === "INCREASE" && qtyScaled <= BigInt(0)) {
    throw new FinanceServiceError(400, "INVALID_QUANTITY", "INCREASE adjustment requires quantityDelta > 0.");
  }
  if ((input.type === "DECREASE" || input.type === "WRITE_OFF") && qtyScaled >= BigInt(0)) {
    throw new FinanceServiceError(
      400,
      "INVALID_QUANTITY",
      `${input.type} adjustment requires negative quantityDelta.`,
    );
  }
  if (input.type === "REVALUATION" && qtyScaled !== BigInt(0)) {
    throw new FinanceServiceError(
      400,
      "INVALID_QUANTITY",
      "REVALUATION adjustment requires quantityDelta = 0.",
    );
  }

  const post = async (tx: Prisma.TransactionClient) => {
    if (idempotencyKey) {
      const existing = await tx.stockAdjustment.findUnique({
        where: {
          organizationId_idempotencyKey: {
            organizationId: actor.organizationId,
            idempotencyKey,
          },
        },
      });
      if (existing) {
        return { adjustment: existing, idempotentReplay: true };
      }
    }

    const period = await resolveOpenAccountingPeriod(tx, actor.organizationId, businessDate);
    await ensureWarehouseAndProduct(tx, actor.organizationId, input.warehouseId, input.productId);
    const currentBal = await lockInventoryPool(
      tx,
      actor.organizationId,
      input.warehouseId,
      input.productId,
    );

    const org = await tx.organization.findUnique({
      where: { id: actor.organizationId },
      select: { baseCurrencyCode: true },
    });
    const currencyCode = (input.currencyCode ?? org?.baseCurrencyCode ?? "BDT").toUpperCase();
    const now = new Date();

    const adjustment = await tx.stockAdjustment.create({
      data: {
        organizationId: actor.organizationId,
        adjustmentNumber: input.adjustmentNumber.trim(),
        warehouseId: input.warehouseId,
        productId: input.productId,
        type: input.type,
        quantityDelta: qtyNorm,
        unitCost: input.unitCost ? addDecimalStrings("0", input.unitCost, 6) : null,
        currencyCode,
        reason: input.reason.trim(),
        adjustmentDate: businessDate,
        status: "POSTED",
        createdByUserId: actor.userId,
        postedByUserId: actor.userId,
        postedAt: now,
        idempotencyKey: idempotencyKey ?? null,
      },
    });

    const movement = await tx.stockMovement.create({
      data: {
        organizationId: actor.organizationId,
        warehouseId: input.warehouseId,
        productId: input.productId,
        type: "ADJUSTMENT",
        quantity: qtyNorm,
        reference: adjustment.adjustmentNumber,
        note: input.reason.trim(),
        idempotencyKey: `ADJ-MOV:${adjustment.id}`,
        createdByUserId: actor.userId,
        businessDate,
        occurredAt: businessDate,
      },
    });

    let createdLayer = null;
    const createdEvents = [];
    let totalCostDelta = "0.0000";

    if (input.type === "INCREASE") {
      if (!input.unitCost) {
        throw new FinanceServiceError(
          400,
          "UNIT_COST_REQUIRED",
          "INCREASE stock adjustment requires an explicit unitCost.",
        );
      }
      const unitCostNorm = addDecimalStrings("0", input.unitCost, 6);
      const valDelta = computeLayerValuation(qtyNorm, unitCostNorm);
      totalCostDelta = valDelta;

      createdLayer = await tx.inventoryCostLayer.create({
        data: {
          organizationId: actor.organizationId,
          warehouseId: input.warehouseId,
          productId: input.productId,
          sourceType: "ADJUSTMENT",
          sourceId: adjustment.id,
          receivedAt: businessDate,
          originalQty: qtyNorm,
          remainingQty: qtyNorm,
          originalUnitCost: unitCostNorm,
          effectiveUnitCost: unitCostNorm,
          currencyCode,
          isClosed: false,
        },
      });

      const evt = await tx.inventoryCostEvent.create({
        data: {
          organizationId: actor.organizationId,
          warehouseId: input.warehouseId,
          productId: input.productId,
          layerId: createdLayer.id,
          eventType: "STOCK_ADJUSTMENT",
          quantityDelta: qtyNorm,
          unitCost: unitCostNorm,
          valueDelta: valDelta,
          stockMovementId: movement.id,
          referenceType: "STOCK_ADJUSTMENT",
          referenceId: adjustment.id,
          idempotencyKey: `ADJ-EVT:${adjustment.id}`,
          businessDate,
          periodId: period?.id ?? null,
          note: input.reason.trim(),
          createdByUserId: actor.userId,
        },
      });
      createdEvents.push(evt);

      await tx.inventoryBalance.update({
        where: {
          organizationId_productId_warehouseId: {
            organizationId: actor.organizationId,
            productId: input.productId,
            warehouseId: input.warehouseId,
          },
        },
        data: { quantity: addDecimalStrings(currentBal, qtyNorm, 4) },
      });
    } else if (input.type === "DECREASE" || input.type === "WRITE_OFF") {
      const absQty = qtyNorm.slice(1); // strip leading '-'
      const consumed = await consumeFifoLayersInTx(tx, {
        organizationId: actor.organizationId,
        warehouseId: input.warehouseId,
        productId: input.productId,
        quantity: absQty,
        sourceType: "ADJUSTMENT_OUT",
        sourceId: adjustment.id,
        eventType: "STOCK_ADJUSTMENT",
        stockMovementId: movement.id,
        referenceType: "STOCK_ADJUSTMENT",
        referenceId: adjustment.id,
        businessDate,
        periodId: period?.id ?? null,
        createdByUserId: actor.userId,
        note: `${input.type}: ${input.reason.trim()}`,
      });
      createdEvents.push(...consumed.events);
      totalCostDelta = `-${consumed.plan.totalCost}`;

      await tx.inventoryBalance.update({
        where: {
          organizationId_productId_warehouseId: {
            organizationId: actor.organizationId,
            productId: input.productId,
            warehouseId: input.warehouseId,
          },
        },
        data: { quantity: subtractDecimalStrings(currentBal, absQty, 4) },
      });
    } else {
      // REVALUATION: update effectiveUnitCost on open layers to target unitCost
      if (!input.unitCost) {
        throw new FinanceServiceError(
          400,
          "UNIT_COST_REQUIRED",
          "REVALUATION adjustment requires target unitCost.",
        );
      }
      const targetUnitCost = addDecimalStrings("0", input.unitCost, 6);
      const openLayers = await loadAndLockOpenLayers(
        tx,
        actor.organizationId,
        input.warehouseId,
        input.productId,
      );
      if (openLayers.length === 0) {
        throw new FinanceServiceError(
          422,
          "NO_OPEN_LAYERS",
          "Cannot revalue inventory with zero open cost layers.",
        );
      }
      for (const layer of openLayers) {
        const diffUnit = subtractDecimalStrings(targetUnitCost, layer.effectiveUnitCost, 6);
        const valDelta = multiplyDecimalStringsHalfUp(layer.remainingQty, diffUnit, 4, 6, 4);
        totalCostDelta = addDecimalStrings(totalCostDelta, valDelta, 4);

        await tx.inventoryCostLayer.update({
          where: { organizationId_id: { organizationId: actor.organizationId, id: layer.id } },
          data: { effectiveUnitCost: targetUnitCost },
        });

        const evt = await tx.inventoryCostEvent.create({
          data: {
            organizationId: actor.organizationId,
            warehouseId: input.warehouseId,
            productId: input.productId,
            layerId: layer.id,
            eventType: "STOCK_ADJUSTMENT",
            quantityDelta: "0.0000",
            unitCost: diffUnit,
            valueDelta: valDelta,
            stockMovementId: movement.id,
            referenceType: "STOCK_ADJUSTMENT",
            referenceId: adjustment.id,
            idempotencyKey: `ADJ-REV-EVT:${adjustment.id}:${layer.id}`,
            businessDate,
            periodId: period?.id ?? null,
            note: `REVALUATION (${layer.effectiveUnitCost} -> ${targetUnitCost}): ${input.reason.trim()}`,
            createdByUserId: actor.userId,
          },
        });
        createdEvents.push(evt);
      }
    }

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "POST_STOCK_ADJUSTMENT",
        resourceType: "StockAdjustment",
        resourceId: adjustment.id,
        status: "SUCCESS",
        reason: input.reason.trim(),
        metadata: {
          adjustmentNumber: adjustment.adjustmentNumber,
          type: adjustment.type,
          quantityDelta: qtyNorm,
          totalCostDelta,
        },
      },
    });

    return {
      adjustment,
      movement,
      layer: createdLayer,
      events: createdEvents,
      totalCostDelta,
      idempotentReplay: false,
    };
  };
  return transactionClient ? post(transactionClient) : prisma.$transaction(post);
}

/**
 * Immutable compensating reversal for a posted StockAdjustment.
 * NEVER updates or deletes historical InventoryCostEvent or FifoConsumption rows.
 */
export async function reverseStockAdjustment(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  adjustmentId: string,
  input: { reversalDate?: string; reason: string; idempotencyKey?: string },
) {
  assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true });

  return prisma.$transaction(async (tx) => {
    const original = await tx.stockAdjustment.findUnique({
      where: {
        organizationId_id: { organizationId: actor.organizationId, id: adjustmentId },
      },
    });
    if (!original) {
      throw new FinanceServiceError(404, "ADJUSTMENT_NOT_FOUND", "Stock adjustment not found.");
    }
    if (original.status !== "POSTED") {
      throw new FinanceServiceError(
        422,
        "INVALID_STATUS_TRANSITION",
        "Only POSTED stock adjustments can be reversed.",
      );
    }

    const revNumber = `REV-${original.adjustmentNumber}`;
    const existingRev = await tx.stockAdjustment.findUnique({
      where: {
        organizationId_adjustmentNumber: {
          organizationId: actor.organizationId,
          adjustmentNumber: revNumber,
        },
      },
    });
    if (existingRev) {
      throw new FinanceServiceError(
        409,
        "ADJUSTMENT_ALREADY_REVERSED",
        `Stock adjustment ${original.adjustmentNumber} has already been reversed by ${revNumber}.`,
      );
    }

    const reversalDate = input.reversalDate
      ? parseBusinessDate(input.reversalDate, "reversalDate")
      : original.adjustmentDate;
    const period = await resolveOpenAccountingPeriod(tx, actor.organizationId, reversalDate);
    const currentBal = await lockInventoryPool(
      tx,
      actor.organizationId,
      original.warehouseId,
      original.productId,
    );

    const origQty = original.quantityDelta.toString();
    const negatedQty = origQty.startsWith("-")
      ? origQty.slice(1)
      : compareDecimalStrings(origQty, "0.0000", 4) === 0
        ? "0.0000"
        : `-${origQty}`;

    const compensatingType =
      original.type === "INCREASE"
        ? "DECREASE"
        : original.type === "REVALUATION"
          ? "REVALUATION"
          : "INCREASE";

    const revAdj = await tx.stockAdjustment.create({
      data: {
        organizationId: actor.organizationId,
        adjustmentNumber: revNumber,
        warehouseId: original.warehouseId,
        productId: original.productId,
        type: compensatingType,
        quantityDelta: negatedQty,
        unitCost: original.unitCost,
        currencyCode: original.currencyCode,
        reason: `REVERSAL of ${original.adjustmentNumber}: ${input.reason.trim()}`,
        adjustmentDate: reversalDate,
        status: "POSTED",
        createdByUserId: actor.userId,
        postedByUserId: actor.userId,
        postedAt: new Date(),
        idempotencyKey: input.idempotencyKey ?? `REV-ADJ:${original.id}`,
      },
    });

    const movement = await tx.stockMovement.create({
      data: {
        organizationId: actor.organizationId,
        warehouseId: original.warehouseId,
        productId: original.productId,
        type: "ADJUSTMENT",
        quantity: negatedQty,
        reference: revNumber,
        note: `Compensating reversal of ${original.adjustmentNumber}`,
        idempotencyKey: `ADJ-REV-MOV:${revAdj.id}`,
        createdByUserId: actor.userId,
        businessDate: reversalDate,
        occurredAt: reversalDate,
      },
    });

    const createdEvents = [];

    if (original.type === "INCREASE") {
      // Must consume back from the specific adjustment layer (fail if already consumed!)
      const origLayer = await tx.inventoryCostLayer.findUnique({
        where: {
          organizationId_sourceType_sourceId_warehouseId_productId: {
            organizationId: actor.organizationId,
            sourceType: "ADJUSTMENT",
            sourceId: original.id,
            warehouseId: original.warehouseId,
            productId: original.productId,
          },
        },
      });
      if (!origLayer || compareDecimalStrings(origLayer.remainingQty.toString(), origQty, 4) < 0) {
        throw new FinanceServiceError(
          422,
          "LAYER_ALREADY_CONSUMED",
          "Cannot reverse positive adjustment because part of its cost layer has already been consumed.",
        );
      }
      const valDelta = `-${computeLayerValuation(origQty, origLayer.effectiveUnitCost.toString())}`;
      await tx.inventoryCostLayer.update({
        where: { organizationId_id: { organizationId: actor.organizationId, id: origLayer.id } },
        data: { remainingQty: "0.0000", isClosed: true },
      });
      createdEvents.push(
        await tx.inventoryCostEvent.create({
          data: {
            organizationId: actor.organizationId,
            warehouseId: original.warehouseId,
            productId: original.productId,
            layerId: origLayer.id,
            eventType: "REVERSAL",
            quantityDelta: negatedQty,
            unitCost: origLayer.effectiveUnitCost,
            valueDelta: valDelta,
            stockMovementId: movement.id,
            referenceType: "STOCK_ADJUSTMENT_REVERSAL",
            referenceId: original.id,
            idempotencyKey: `REV-EVT:${original.id}`,
            businessDate: reversalDate,
            periodId: period?.id ?? null,
            note: input.reason.trim(),
            createdByUserId: actor.userId,
          },
        }),
      );
      await tx.inventoryBalance.update({
        where: {
          organizationId_productId_warehouseId: {
            organizationId: actor.organizationId,
            productId: original.productId,
            warehouseId: original.warehouseId,
          },
        },
        data: { quantity: subtractDecimalStrings(currentBal, origQty, 4) },
      });
    } else if (original.type === "DECREASE" || original.type === "WRITE_OFF") {
      // Restore each original FifoConsumption slice as a compensating layer preserving unitCost & originLayerId
      const origConsumptions = await tx.fifoConsumption.findMany({
        where: {
          organizationId: actor.organizationId,
          sourceType: "ADJUSTMENT_OUT",
          sourceId: original.id,
        },
        include: { layer: { select: { id: true, currencyCode: true, receivedAt: true } } },
        orderBy: { id: "asc" },
      });
      let restoredQty = "0.0000";
      for (const c of origConsumptions) {
        const q = addDecimalStrings("0", c.quantityConsumed.toString(), 4);
        const u = addDecimalStrings("0", c.unitCost.toString(), 6);
        const v = addDecimalStrings("0", c.totalCost.toString(), 4);
        restoredQty = addDecimalStrings(restoredQty, q, 4);

        const compLayer = await tx.inventoryCostLayer.create({
          data: {
            organizationId: actor.organizationId,
            warehouseId: original.warehouseId,
            productId: original.productId,
            sourceType: "ADJUSTMENT",
            sourceId: `${revAdj.id}:${c.id}`,
            originLayerId: c.layerId,
            receivedAt: c.layer.receivedAt,
            originalQty: q,
            remainingQty: q,
            originalUnitCost: u,
            effectiveUnitCost: u,
            currencyCode: c.layer.currencyCode,
            isClosed: false,
          },
        });
        createdEvents.push(
          await tx.inventoryCostEvent.create({
            data: {
              organizationId: actor.organizationId,
              warehouseId: original.warehouseId,
              productId: original.productId,
              layerId: compLayer.id,
              eventType: "REVERSAL",
              quantityDelta: q,
              unitCost: u,
              valueDelta: v,
              stockMovementId: movement.id,
              referenceType: "STOCK_ADJUSTMENT_REVERSAL",
              referenceId: original.id,
              idempotencyKey: `REV-EVT:${original.id}:${c.id}`,
              businessDate: reversalDate,
              periodId: period?.id ?? null,
              note: input.reason.trim(),
              createdByUserId: actor.userId,
            },
          }),
        );
      }
      await tx.inventoryBalance.update({
        where: {
          organizationId_productId_warehouseId: {
            organizationId: actor.organizationId,
            productId: original.productId,
            warehouseId: original.warehouseId,
          },
        },
        data: { quantity: addDecimalStrings(currentBal, restoredQty, 4) },
      });
    } else {
      // Reverse REVALUATION events by negating unitCost & valueDelta on affected layers
      const origEvents = await tx.inventoryCostEvent.findMany({
        where: {
          organizationId: actor.organizationId,
          referenceType: "STOCK_ADJUSTMENT",
          referenceId: original.id,
          eventType: "STOCK_ADJUSTMENT",
        },
        orderBy: { id: "asc" },
      });
      for (const e of origEvents) {
        if (!e.layerId) continue;
        const layer = await tx.inventoryCostLayer.findUnique({
          where: { organizationId_id: { organizationId: actor.organizationId, id: e.layerId } },
        });
        if (!layer) continue;
        const revUnitDelta = e.unitCost.toString().startsWith("-")
          ? e.unitCost.toString().slice(1)
          : `-${e.unitCost.toString()}`;
        const revValDelta = e.valueDelta.toString().startsWith("-")
          ? e.valueDelta.toString().slice(1)
          : `-${e.valueDelta.toString()}`;
        const restoredUnitCost = addDecimalStrings(
          layer.effectiveUnitCost.toString(),
          revUnitDelta,
          6,
        );
        if (compareDecimalStrings(restoredUnitCost, "0.000000", 6) < 0) {
          throw new FinanceServiceError(
            422,
            "NEGATIVE_UNIT_COST",
            "Reversing revaluation would produce a negative unit cost.",
          );
        }
        await tx.inventoryCostLayer.update({
          where: { organizationId_id: { organizationId: actor.organizationId, id: layer.id } },
          data: { effectiveUnitCost: restoredUnitCost },
        });
        createdEvents.push(
          await tx.inventoryCostEvent.create({
            data: {
              organizationId: actor.organizationId,
              warehouseId: e.warehouseId,
              productId: e.productId,
              layerId: e.layerId,
              eventType: "REVERSAL",
              quantityDelta: "0.0000",
              unitCost: revUnitDelta,
              valueDelta: revValDelta,
              stockMovementId: movement.id,
              referenceType: "STOCK_ADJUSTMENT_REVERSAL",
              referenceId: original.id,
              idempotencyKey: `REV-EVT:${original.id}:${e.id}`,
              businessDate: reversalDate,
              periodId: period?.id ?? null,
              note: input.reason.trim(),
              createdByUserId: actor.userId,
            },
          }),
        );
      }
    }

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "REVERSE_STOCK_ADJUSTMENT",
        resourceType: "StockAdjustment",
        resourceId: original.id,
        status: "SUCCESS",
        reason: input.reason.trim(),
        metadata: {
          originalAdjustmentNumber: original.adjustmentNumber,
          reversalAdjustmentNumber: revNumber,
          eventCount: createdEvents.length,
        },
      },
    });

    return {
      reversalAdjustment: revAdj,
      movement,
      events: createdEvents,
    };
  });
}

// ============================================================================
// 6. SALES FULFILLMENT WITH ATOMIC FIFO COGS
// ============================================================================

export async function dispatchFulfillmentWithFifoCogs(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  input: {
    salesOrderId: string;
    fulfillmentNo: string;
    dispatchDate: string;
    idempotencyKey?: string;
    items: Array<{ salesOrderItemId: string; quantity: string }>;
  },
) {
  assertFinancePermission(actor, "SALES_FULFILLMENT_WRITE", { isMutation: true });

  const dispatchDate = parseBusinessDate(input.dispatchDate, "dispatchDate");
  const idempotencyKey = input.idempotencyKey?.trim() || undefined;

  return prisma.$transaction(async (tx) => {
    if (idempotencyKey) {
      const existing = await tx.fulfillment.findUnique({
        where: {
          organizationId_idempotencyKey: {
            organizationId: actor.organizationId,
            idempotencyKey,
          },
        },
        include: { items: true },
      });
      if (existing) {
        return { fulfillment: existing, consumptions: [], events: [], idempotentReplay: true };
      }
    }

    // Serialize fulfillment against cancellation, reservation release, and other
    // fulfillment attempts for this order before reading item quantities.
    await tx.$queryRaw`SELECT "id" FROM "SalesOrder" WHERE "organizationId" = ${actor.organizationId} AND "id" = ${input.salesOrderId} FOR UPDATE`;
    // The idempotency key lookup above can race with another transaction that
    // is waiting on this order lock, so repeat it after acquiring the lock.
    if (idempotencyKey) {
      const existing = await tx.fulfillment.findUnique({
        where: { organizationId_idempotencyKey: { organizationId: actor.organizationId, idempotencyKey } },
        include: { items: true },
      });
      if (existing) return { fulfillment: existing, consumptions: [], events: [], idempotentReplay: true };
    }
    const existingNumber = await tx.fulfillment.findUnique({
      where: { organizationId_fulfillmentNo: { organizationId: actor.organizationId, fulfillmentNo: input.fulfillmentNo.trim() } },
      include: { items: true },
    });
    if (existingNumber) {
      return { fulfillment: existingNumber, consumptions: [], events: [], idempotentReplay: true };
    }
    const period = await resolveOpenAccountingPeriod(tx, actor.organizationId, dispatchDate);

    const salesOrder = await tx.salesOrder.findUnique({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: input.salesOrderId,
        },
      },
      include: { items: { orderBy: { id: "asc" } } },
    });
    if (!salesOrder) {
      throw new FinanceServiceError(404, "SALES_ORDER_NOT_FOUND", "Sales order not found.");
    }
    if (salesOrder.status !== "RESERVED" && salesOrder.status !== "PACKED" && salesOrder.status !== "DISPATCHED") {
      throw new FinanceServiceError(
        422,
        "INVALID_STATUS_TRANSITION",
        "Only reserved or partially dispatched sales orders can be fulfilled.",
      );
    }
    if (new Set(input.items.map((item) => item.salesOrderItemId)).size !== input.items.length || input.items.length === 0) {
      throw new FinanceServiceError(400, "INVALID_FULFILLMENT_ITEMS", "Fulfillment items must be unique and nonempty.");
    }

    const soItemMap = new Map(salesOrder.items.map((i) => [i.id, i]));
    const requestedItems = input.items.map((req) => {
      const soItem = soItemMap.get(req.salesOrderItemId);
      if (!soItem) {
        throw new FinanceServiceError(
          404,
          "SALES_ORDER_ITEM_NOT_FOUND",
          `Sales order item ${req.salesOrderItemId} not found on order ${salesOrder.orderNumber}.`,
        );
      }
      const qtyNorm = addDecimalStrings("0", req.quantity, 4);
      if (compareDecimalStrings(qtyNorm, "0.0000", 4) <= 0) {
        throw new FinanceServiceError(400, "INVALID_QUANTITY", "Fulfillment quantity must be > 0.");
      }
      const remainingToDispatch = subtractDecimalStrings(
        soItem.orderedQty.toString(),
        soItem.dispatchedQty.toString(),
        4,
      );
      if (compareDecimalStrings(qtyNorm, remainingToDispatch, 4) > 0) {
        throw new FinanceServiceError(
          422,
          "OVER_FULFILLMENT",
          `Requested dispatch (${qtyNorm}) exceeds remaining ordered quantity (${remainingToDispatch}) for product ${soItem.productId}.`,
        );
      }
      if (compareDecimalStrings(qtyNorm, soItem.reservedQty.toString(), 4) > 0 || compareDecimalStrings(qtyNorm, soItem.pickedQty.toString(), 4) > 0) {
        throw new FinanceServiceError(422, "FULFILLMENT_EXCEEDS_PICKED", `Dispatch quantity must not exceed picked and reserved quantity for product ${soItem.productId}.`);
      }
      return { soItem, qtyNorm };
    });

    // Lock all involved inventory pools in deterministic sorted order
    const poolBalances = await lockInventoryPoolsDeterministic(
      tx,
      actor.organizationId,
      requestedItems.map((r) => ({
        warehouseId: salesOrder.warehouseId,
        productId: r.soItem.productId,
      })),
    );

    const now = new Date();
    const fulfillment = await tx.fulfillment.create({
      data: {
        organizationId: actor.organizationId,
        fulfillmentNo: input.fulfillmentNo.trim(),
        salesOrderId: salesOrder.id,
        warehouseId: salesOrder.warehouseId,
        dispatchDate,
        dispatchedAt: now,
        status: "DISPATCHED",
        dispatchedByUser: actor.userId,
        idempotencyKey: idempotencyKey ?? null,
      },
    });

    const createdItems = [];
    const allConsumptions = [];
    const allEvents = [];
    let totalFulfillmentCogs = "0.0000";

    for (const req of requestedItems) {
      const fItem = await tx.fulfillmentItem.create({
        data: {
          organizationId: actor.organizationId,
          fulfillmentId: fulfillment.id,
          salesOrderItemId: req.soItem.id,
          productId: req.soItem.productId,
          quantity: req.qtyNorm,
          totalCogsBase: "0.0000",
        },
      });

      const movement = await tx.stockMovement.create({
        data: {
          organizationId: actor.organizationId,
          warehouseId: salesOrder.warehouseId,
          productId: req.soItem.productId,
          type: "OUTBOUND",
          quantity: `-${req.qtyNorm}`,
          reference: fulfillment.fulfillmentNo,
          note: `Sales fulfillment for order ${salesOrder.orderNumber}`,
          idempotencyKey: `FUL-MOV:${fItem.id}`,
          createdByUserId: actor.userId,
          businessDate: dispatchDate,
          occurredAt: dispatchDate,
        },
      });

      const consumed = await consumeFifoLayersInTx(tx, {
        organizationId: actor.organizationId,
        warehouseId: salesOrder.warehouseId,
        productId: req.soItem.productId,
        quantity: req.qtyNorm,
        sourceType: "SALES_FULFILLMENT",
        sourceId: fItem.id,
        eventType: "CONSUMPTION",
        stockMovementId: movement.id,
        referenceType: "FULFILLMENT_ITEM",
        referenceId: fItem.id,
        businessDate: dispatchDate,
        periodId: period?.id ?? null,
        createdByUserId: actor.userId,
        note: `COGS for fulfillment ${fulfillment.fulfillmentNo} / SO ${salesOrder.orderNumber}`,
      });

      allConsumptions.push(...consumed.consumptions);
      allEvents.push(...consumed.events);
      totalFulfillmentCogs = addDecimalStrings(totalFulfillmentCogs, consumed.plan.totalCost, 4);

      const updatedFItem = await tx.fulfillmentItem.update({
        where: { organizationId_id: { organizationId: actor.organizationId, id: fItem.id } },
        data: { totalCogsBase: consumed.plan.totalCost },
      });
      createdItems.push(updatedFItem);

      // Update balance
      const poolKey = `${salesOrder.warehouseId}::${req.soItem.productId}`;
      const nextQty = subtractDecimalStrings(
        poolBalances.get(poolKey) ?? "0.0000",
        req.qtyNorm,
        4,
      );
      if (compareDecimalStrings(nextQty, "0.0000", 4) < 0) {
        throw new FinanceServiceError(
          422,
          "INSUFFICIENT_STOCK",
          `Inventory balance cannot become negative for product ${req.soItem.productId}.`,
        );
      }
      poolBalances.set(poolKey, nextQty);
      await tx.inventoryBalance.update({
        where: {
          organizationId_productId_warehouseId: {
            organizationId: actor.organizationId,
            productId: req.soItem.productId,
            warehouseId: salesOrder.warehouseId,
          },
        },
        data: { quantity: nextQty },
      });

      const nextDispatched = addDecimalStrings(req.soItem.dispatchedQty.toString(), req.qtyNorm, 4);
      const nextReserved =
        compareDecimalStrings(req.soItem.reservedQty.toString(), req.qtyNorm, 4) >= 0
          ? subtractDecimalStrings(req.soItem.reservedQty.toString(), req.qtyNorm, 4)
          : "0.0000";
      const nextPicked =
        compareDecimalStrings(req.soItem.pickedQty.toString(), req.qtyNorm, 4) >= 0
          ? subtractDecimalStrings(req.soItem.pickedQty.toString(), req.qtyNorm, 4)
          : "0.0000";
      await tx.salesOrderItem.update({
        where: { organizationId_id: { organizationId: actor.organizationId, id: req.soItem.id } },
        data: {
          dispatchedQty: nextDispatched,
          reservedQty: nextReserved,
          pickedQty: nextPicked,
        },
      });
    }

    const refreshedItems = await tx.salesOrderItem.findMany({
      where: { organizationId: actor.organizationId, salesOrderId: salesOrder.id },
      select: { orderedQty: true, dispatchedQty: true },
    });
    const allDispatched = refreshedItems.every(
      (i) => compareDecimalStrings(i.dispatchedQty.toString(), i.orderedQty.toString(), 4) >= 0,
    );
    await tx.salesOrder.update({
      where: { organizationId_id: { organizationId: actor.organizationId, id: salesOrder.id } },
      data: { status: allDispatched ? "DELIVERED" : "DISPATCHED" },
    });

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "DISPATCH_FULFILLMENT_COGS",
        resourceType: "Fulfillment",
        resourceId: fulfillment.id,
        status: "SUCCESS",
        metadata: {
          fulfillmentNo: fulfillment.fulfillmentNo,
          salesOrderId: salesOrder.id,
          totalCogsBase: totalFulfillmentCogs,
          consumptionCount: allConsumptions.length,
        },
      },
    });

    return {
      fulfillment: { ...fulfillment, items: createdItems },
      consumptions: allConsumptions,
      events: allEvents,
      totalCogsBase: totalFulfillmentCogs,
      idempotentReplay: false,
    };
  });
}

// Re-export DbClient type usage so helper stays clean
export type { DbClient };
