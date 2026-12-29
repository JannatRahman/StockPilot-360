import type { Prisma } from "../../../generated/prisma-client/client.ts";
import type {
  PurchaseOrderStatus,
  StockMovementDirection,
  StockMovementType,
} from "../../../generated/prisma-client/enums.ts";
import type { Decimal } from "../../../generated/prisma-client/internal/prismaNamespace.ts";
import type { TransactionClient } from "../../shared/transactions/index.ts";
import type { AuditLogWriter } from "../audit/audit.service.ts";
import { formatDecimal, toDecimal } from "../inventory/inventory.decimal.ts";
import type {
  CreateMovementInput,
  InventoryProductEntity,
  InventoryWarehouseEntity,
  LockedBalanceRow,
  StoredStockMovementRow,
} from "../inventory/inventory.persistence.ts";

export interface ProcurementSupplierEntity {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface StoredPurchaseOrderItemRow {
  id: string;
  organizationId: string;
  purchaseOrderId: string;
  productId: string;
  orderedQuantity: Decimal;
  receivedQuantity: Decimal;
  unitCost: Decimal;
  createdAt: Date;
  updatedAt: Date;
}

export interface StoredPurchaseOrderRow {
  id: string;
  organizationId: string;
  supplierId: string;
  warehouseId: string | null;
  orderNumber: string;
  status: PurchaseOrderStatus;
  expectedAt: Date | null;
  orderedAt: Date | null;
  cancelledAt: Date | null;
  note: string | null;
  createdByUserId: string | null;
  idempotencyKey: string | null;
  createdAt: Date;
  updatedAt: Date;
  items: StoredPurchaseOrderItemRow[];
}

export interface StoredGrnItemRow {
  id: string;
  organizationId: string;
  goodsReceivedNoteId: string;
  purchaseOrderItemId: string;
  productId: string;
  receivedQuantity: Decimal;
  stockMovementId: string | null;
  createdAt: Date;
}

export interface StoredGrnRow {
  id: string;
  organizationId: string;
  purchaseOrderId: string;
  warehouseId: string;
  grnNumber: string;
  receivedAt: Date;
  receivedByUserId: string | null;
  note: string | null;
  idempotencyKey: string | null;
  createdAt: Date;
  updatedAt: Date;
  items: StoredGrnItemRow[];
}

export interface ProcurementTx extends AuditLogWriter {
  findSupplier(
    organizationId: string,
    supplierId: string,
  ): Promise<ProcurementSupplierEntity | null>;
  findWarehouse(
    organizationId: string,
    warehouseId: string,
  ): Promise<InventoryWarehouseEntity | null>;
  findProduct(
    organizationId: string,
    productId: string,
  ): Promise<InventoryProductEntity | null>;
  findPurchaseOrderById(
    organizationId: string,
    purchaseOrderId: string,
  ): Promise<StoredPurchaseOrderRow | null>;
  lockPurchaseOrderById(
    organizationId: string,
    purchaseOrderId: string,
  ): Promise<StoredPurchaseOrderRow | null>;
  findPurchaseOrderByNumber(
    organizationId: string,
    orderNumber: string,
  ): Promise<StoredPurchaseOrderRow | null>;
  findPurchaseOrderByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<StoredPurchaseOrderRow | null>;
  createPurchaseOrder(input: {
    organizationId: string;
    supplierId: string;
    warehouseId: string | null;
    orderNumber: string;
    expectedAt: Date | null;
    note: string | null;
    createdByUserId: string;
    idempotencyKey: string | null;
    items: Array<{
      productId: string;
      orderedQuantity: Decimal;
      unitCost: Decimal;
    }>;
  }): Promise<StoredPurchaseOrderRow>;
  updatePurchaseOrder(
    organizationId: string,
    purchaseOrderId: string,
    data: {
      supplierId?: string;
      warehouseId?: string | null;
      expectedAt?: Date | null;
      note?: string | null;
      status?: PurchaseOrderStatus;
      orderedAt?: Date | null;
      cancelledAt?: Date | null;
    },
    replaceItems?: Array<{
      productId: string;
      orderedQuantity: Decimal;
      unitCost: Decimal;
    }>,
  ): Promise<StoredPurchaseOrderRow>;
  lockPurchaseOrderItems(
    organizationId: string,
    purchaseOrderId: string,
  ): Promise<StoredPurchaseOrderItemRow[]>;
  updatePurchaseOrderItemReceived(
    organizationId: string,
    itemId: string,
    receivedQuantity: Decimal,
  ): Promise<StoredPurchaseOrderItemRow>;
  findGrnByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<StoredGrnRow | null>;
  findGrnByNumber(
    organizationId: string,
    grnNumber: string,
  ): Promise<StoredGrnRow | null>;
  createGrn(input: {
    organizationId: string;
    purchaseOrderId: string;
    warehouseId: string;
    grnNumber: string;
    receivedAt: Date;
    receivedByUserId: string;
    note: string | null;
    idempotencyKey: string | null;
    items: Array<{
      purchaseOrderItemId: string;
      productId: string;
      receivedQuantity: Decimal;
      stockMovementId: string;
    }>;
  }): Promise<StoredGrnRow>;
  ensureAndLockBalance(
    organizationId: string,
    productId: string,
    warehouseId: string,
  ): Promise<LockedBalanceRow>;
  updateBalanceQuantity(
    organizationId: string,
    productId: string,
    warehouseId: string,
    quantity: Decimal,
  ): Promise<LockedBalanceRow>;
  createMovement(input: CreateMovementInput): Promise<StoredStockMovementRow>;
}

export interface ProcurementRunner {
  runTransaction<T>(fn: (tx: ProcurementTx) => Promise<T>): Promise<T>;
  findPurchaseOrderByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<StoredPurchaseOrderRow | null>;
  findGrnByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<StoredGrnRow | null>;
  findPurchaseOrderById(
    organizationId: string,
    purchaseOrderId: string,
  ): Promise<StoredPurchaseOrderRow | null>;
}

interface RawBalanceSqlRow {
  quantity: string;
  reservedQuantity: string;
  updatedAt: Date;
}

interface RawPoSqlRow {
  id: string;
  organizationId: string;
  supplierId: string;
  warehouseId: string | null;
  orderNumber: string;
  status: PurchaseOrderStatus;
  expectedAt: Date | null;
  orderedAt: Date | null;
  cancelledAt: Date | null;
  note: string | null;
  createdByUserId: string | null;
  idempotencyKey: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface RawPoItemSqlRow {
  id: string;
  organizationId: string;
  purchaseOrderId: string;
  productId: string;
  orderedQuantity: string;
  receivedQuantity: string;
  unitCost: string;
  createdAt: Date;
  updatedAt: Date;
}

function mapBalance(row: {
  organizationId: string;
  productId: string;
  warehouseId: string;
  quantity: Decimal | string;
  reservedQuantity: Decimal | string;
  updatedAt: Date;
}): LockedBalanceRow {
  return {
    organizationId: row.organizationId,
    productId: row.productId,
    warehouseId: row.warehouseId,
    quantity: toDecimal(row.quantity),
    reservedQuantity: toDecimal(row.reservedQuantity),
    updatedAt: row.updatedAt,
  };
}

function mapMovement(row: {
  id: string;
  organizationId: string;
  productId: string;
  warehouseId: string;
  type: StockMovementType;
  direction: StockMovementDirection;
  quantity: Decimal;
  balanceAfter: Decimal;
  reference: string | null;
  note: string | null;
  createdByUserId: string | null;
  transferGroupId: string | null;
  idempotencyKey: string | null;
  occurredAt: Date;
}): StoredStockMovementRow {
  return {
    ...row,
    quantity: toDecimal(row.quantity),
    balanceAfter: toDecimal(row.balanceAfter),
  };
}

function mapPoItem(row: {
  id: string;
  organizationId: string;
  purchaseOrderId: string;
  productId: string;
  orderedQuantity: Decimal | string;
  receivedQuantity: Decimal | string;
  unitCost: Decimal | string;
  createdAt: Date;
  updatedAt: Date;
}): StoredPurchaseOrderItemRow {
  return {
    ...row,
    orderedQuantity: toDecimal(row.orderedQuantity),
    receivedQuantity: toDecimal(row.receivedQuantity),
    unitCost: toDecimal(row.unitCost),
  };
}

function mapPo(
  row: RawPoSqlRow & {
    items: Array<{
      id: string;
      organizationId: string;
      purchaseOrderId: string;
      productId: string;
      orderedQuantity: Decimal | string;
      receivedQuantity: Decimal | string;
      unitCost: Decimal | string;
      createdAt: Date;
      updatedAt: Date;
    }>;
  },
): StoredPurchaseOrderRow {
  return {
    ...row,
    items: row.items.map(mapPoItem),
  };
}

function mapGrn(row: {
  id: string;
  organizationId: string;
  purchaseOrderId: string;
  warehouseId: string;
  grnNumber: string;
  receivedAt: Date;
  receivedByUserId: string | null;
  note: string | null;
  idempotencyKey: string | null;
  createdAt: Date;
  updatedAt: Date;
  items: Array<{
    id: string;
    organizationId: string;
    goodsReceivedNoteId: string;
    purchaseOrderItemId: string;
    productId: string;
    receivedQuantity: Decimal | string;
    stockMovementId: string | null;
    createdAt: Date;
  }>;
}): StoredGrnRow {
  return {
    ...row,
    items: row.items.map((item) => ({
      ...item,
      receivedQuantity: toDecimal(item.receivedQuantity),
    })),
  };
}

export function createPrismaProcurementTx(tx: TransactionClient): ProcurementTx {
  return {
    auditLog: {
      async create(args) {
        return tx.auditLog.create({
          data: {
            organizationId: args.data.organizationId,
            actorUserId: args.data.actorUserId,
            action: args.data.action,
            entityType: args.data.entityType,
            entityId: args.data.entityId,
            ...(args.data.metadata !== undefined
              ? { metadata: args.data.metadata as Prisma.InputJsonValue }
              : {}),
          },
        });
      },
    },

    async findSupplier(organizationId, supplierId) {
      return tx.supplier.findFirst({
        where: { id: supplierId, organizationId },
        select: {
          id: true,
          organizationId: true,
          code: true,
          name: true,
          isActive: true,
        },
      });
    },

    async findWarehouse(organizationId, warehouseId) {
      return tx.warehouse.findFirst({
        where: { id: warehouseId, organizationId },
        select: {
          id: true,
          organizationId: true,
          code: true,
          name: true,
          isActive: true,
        },
      });
    },

    async findProduct(organizationId, productId) {
      return tx.product.findFirst({
        where: { id: productId, organizationId },
        select: {
          id: true,
          organizationId: true,
          sku: true,
          name: true,
          status: true,
        },
      });
    },

    async findPurchaseOrderById(organizationId, purchaseOrderId) {
      const row = await tx.purchaseOrder.findFirst({
        where: { id: purchaseOrderId, organizationId },
        include: { items: { orderBy: { createdAt: "asc" } } },
      });
      return row ? mapPo(row) : null;
    },

    async lockPurchaseOrderById(organizationId, purchaseOrderId) {
      const rows = await tx.$queryRaw<RawPoSqlRow[]>`
        SELECT
          "id", "organizationId", "supplierId", "warehouseId",
          "orderNumber", "status", "expectedAt", "orderedAt",
          "cancelledAt", "note", "createdByUserId", "idempotencyKey",
          "createdAt", "updatedAt"
        FROM "PurchaseOrder"
        WHERE "organizationId" = ${organizationId}
          AND "id" = ${purchaseOrderId}
        FOR UPDATE
      `;
      const row = rows[0];
      if (!row) return null;

      const items = await tx.purchaseOrderItem.findMany({
        where: { organizationId, purchaseOrderId },
        orderBy: { id: "asc" },
      });
      return mapPo({ ...row, items });
    },

    async findPurchaseOrderByNumber(organizationId, orderNumber) {
      const row = await tx.purchaseOrder.findFirst({
        where: { organizationId, orderNumber },
        include: { items: { orderBy: { createdAt: "asc" } } },
      });
      return row ? mapPo(row) : null;
    },

    async findPurchaseOrderByIdempotencyKey(organizationId, idempotencyKey) {
      const row = await tx.purchaseOrder.findFirst({
        where: { organizationId, idempotencyKey },
        include: { items: { orderBy: { createdAt: "asc" } } },
      });
      return row ? mapPo(row) : null;
    },

    async createPurchaseOrder(input) {
      const created = await tx.purchaseOrder.create({
        data: {
          organizationId: input.organizationId,
          supplierId: input.supplierId,
          warehouseId: input.warehouseId,
          orderNumber: input.orderNumber,
          status: "DRAFT",
          expectedAt: input.expectedAt,
          note: input.note,
          createdByUserId: input.createdByUserId,
          idempotencyKey: input.idempotencyKey,
          items: {
            create: input.items.map((item) => ({
              organizationId: input.organizationId,
              productId: item.productId,
              orderedQuantity: formatDecimal(item.orderedQuantity),
              unitCost: formatDecimal(item.unitCost),
            })),
          },
        },
        include: { items: { orderBy: { createdAt: "asc" } } },
      });
      return mapPo(created);
    },

    async updatePurchaseOrder(organizationId, purchaseOrderId, data, replaceItems) {
      if (replaceItems !== undefined) {
        await tx.purchaseOrderItem.deleteMany({
          where: { organizationId, purchaseOrderId },
        });
      }

      const updated = await tx.purchaseOrder.update({
        where: {
          organizationId_id: { organizationId, id: purchaseOrderId },
        },
        data: {
          ...data,
          ...(replaceItems !== undefined
            ? {
                items: {
                  create: replaceItems.map((item) => ({
                    organizationId,
                    productId: item.productId,
                    orderedQuantity: formatDecimal(item.orderedQuantity),
                    unitCost: formatDecimal(item.unitCost),
                  })),
                },
              }
            : {}),
        },
        include: { items: { orderBy: { createdAt: "asc" } } },
      });

      return mapPo(updated);
    },

    async lockPurchaseOrderItems(organizationId, purchaseOrderId) {
      const rows = await tx.$queryRaw<RawPoItemSqlRow[]>`
        SELECT
          "id", "organizationId", "purchaseOrderId", "productId",
          "orderedQuantity"::text AS "orderedQuantity",
          "receivedQuantity"::text AS "receivedQuantity",
          "unitCost"::text AS "unitCost",
          "createdAt", "updatedAt"
        FROM "PurchaseOrderItem"
        WHERE "organizationId" = ${organizationId}
          AND "purchaseOrderId" = ${purchaseOrderId}
        ORDER BY "id" ASC
        FOR UPDATE
      `;
      return rows.map(mapPoItem);
    },

    async updatePurchaseOrderItemReceived(organizationId, itemId, receivedQuantity) {
      const updated = await tx.purchaseOrderItem.update({
        where: { organizationId_id: { organizationId, id: itemId } },
        data: { receivedQuantity: formatDecimal(receivedQuantity) },
      });
      return mapPoItem(updated);
    },

    async findGrnByIdempotencyKey(organizationId, idempotencyKey) {
      const row = await tx.goodsReceivedNote.findFirst({
        where: { organizationId, idempotencyKey },
        include: { items: { orderBy: { createdAt: "asc" } } },
      });
      return row ? mapGrn(row) : null;
    },

    async findGrnByNumber(organizationId, grnNumber) {
      const row = await tx.goodsReceivedNote.findFirst({
        where: { organizationId, grnNumber },
        include: { items: { orderBy: { createdAt: "asc" } } },
      });
      return row ? mapGrn(row) : null;
    },

    async createGrn(input) {
      const created = await tx.goodsReceivedNote.create({
        data: {
          organizationId: input.organizationId,
          purchaseOrderId: input.purchaseOrderId,
          warehouseId: input.warehouseId,
          grnNumber: input.grnNumber,
          receivedAt: input.receivedAt,
          receivedByUserId: input.receivedByUserId,
          note: input.note,
          idempotencyKey: input.idempotencyKey,
          items: {
            create: input.items.map((item) => ({
              organizationId: input.organizationId,
              purchaseOrderItemId: item.purchaseOrderItemId,
              productId: item.productId,
              receivedQuantity: formatDecimal(item.receivedQuantity),
              stockMovementId: item.stockMovementId,
            })),
          },
        },
        include: { items: { orderBy: { createdAt: "asc" } } },
      });
      return mapGrn(created);
    },

    async ensureAndLockBalance(organizationId, productId, warehouseId) {
      await tx.$executeRaw`
        INSERT INTO "InventoryBalance" (
          "organizationId", "productId", "warehouseId",
          "quantity", "reservedQuantity", "updatedAt"
        )
        VALUES (${organizationId}, ${productId}, ${warehouseId}, 0, 0, NOW())
        ON CONFLICT ("organizationId", "productId", "warehouseId") DO NOTHING
      `;

      const rows = await tx.$queryRaw<RawBalanceSqlRow[]>`
        SELECT
          "quantity"::text AS "quantity",
          "reservedQuantity"::text AS "reservedQuantity",
          "updatedAt"
        FROM "InventoryBalance"
        WHERE "organizationId" = ${organizationId}
          AND "productId" = ${productId}
          AND "warehouseId" = ${warehouseId}
        FOR UPDATE
      `;

      const row = rows[0];
      if (!row) {
        throw new Error("Failed to lock initialized InventoryBalance row.");
      }

      return mapBalance({
        organizationId,
        productId,
        warehouseId,
        quantity: row.quantity,
        reservedQuantity: row.reservedQuantity,
        updatedAt: row.updatedAt,
      });
    },

    async updateBalanceQuantity(organizationId, productId, warehouseId, quantity) {
      const updated = await tx.inventoryBalance.update({
        where: {
          organizationId_productId_warehouseId: {
            organizationId,
            productId,
            warehouseId,
          },
        },
        data: { quantity: formatDecimal(quantity) },
      });
      return mapBalance(updated);
    },

    async createMovement(input) {
      const created = await tx.stockMovement.create({
        data: {
          organizationId: input.organizationId,
          productId: input.productId,
          warehouseId: input.warehouseId,
          type: input.type,
          direction: input.direction,
          quantity: formatDecimal(input.quantity),
          balanceAfter: formatDecimal(input.balanceAfter),
          reference: input.reference,
          note: input.note,
          createdByUserId: input.createdByUserId,
          transferGroupId: input.transferGroupId,
          idempotencyKey: input.idempotencyKey,
        },
      });
      return mapMovement(created);
    },
  };
}

export function isProcurementIdempotencyViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as {
    code?: unknown;
    message?: unknown;
    meta?: {
      target?: unknown;
      driverAdapterError?: { cause?: { constraint?: unknown } };
    };
  };

  if (candidate.code === "P2002") {
    const target = candidate.meta?.target;
    if (Array.isArray(target)) return target.includes("idempotencyKey");
    const constraint = candidate.meta?.driverAdapterError?.cause?.constraint;
    if (typeof constraint === "string") return constraint.includes("idempotencyKey");
    return false;
  }

  const message = candidate.message;
  return (
    typeof message === "string" &&
    (message.includes("PurchaseOrder_organizationId_idempotencyKey_key") ||
      message.includes("GoodsReceivedNote_organizationId_idempotencyKey_key"))
  );
}

export async function createPrismaProcurementRunner(): Promise<ProcurementRunner> {
  const [{ prisma }, { runInTransaction }] = await Promise.all([
    import("../../shared/database/prisma.ts"),
    import("../../shared/transactions/index.ts"),
  ]);

  return {
    async runTransaction(fn) {
      return runInTransaction((tx) => fn(createPrismaProcurementTx(tx)), {
        maxRetries: 2,
      });
    },
    async findPurchaseOrderByIdempotencyKey(organizationId, idempotencyKey) {
      const row = await prisma.purchaseOrder.findFirst({
        where: { organizationId, idempotencyKey },
        include: { items: { orderBy: { createdAt: "asc" } } },
      });
      return row ? mapPo(row) : null;
    },
    async findGrnByIdempotencyKey(organizationId, idempotencyKey) {
      const row = await prisma.goodsReceivedNote.findFirst({
        where: { organizationId, idempotencyKey },
        include: { items: { orderBy: { createdAt: "asc" } } },
      });
      return row ? mapGrn(row) : null;
    },
    async findPurchaseOrderById(organizationId, purchaseOrderId) {
      const row = await prisma.purchaseOrder.findFirst({
        where: { id: purchaseOrderId, organizationId },
        include: { items: { orderBy: { createdAt: "asc" } } },
      });
      return row ? mapPo(row) : null;
    },
  };
}
