import type {
  ProductStatus,
  StockMovementDirection,
  StockMovementType,
} from "../../../generated/prisma-client/enums.ts";
import type { Decimal } from "../../../generated/prisma-client/internal/prismaNamespace.ts";
import type { Prisma } from "../../../generated/prisma-client/client.ts";
import type { TransactionClient } from "../../shared/transactions/index.ts";
import type { AuditLogWriter } from "../audit/audit.service.ts";
import { formatDecimal, toDecimal } from "./inventory.decimal.ts";

export interface InventoryProductEntity {
  id: string;
  organizationId: string;
  sku: string;
  name: string;
  status: ProductStatus;
}

export interface InventoryWarehouseEntity {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface LockedBalanceRow {
  organizationId: string;
  productId: string;
  warehouseId: string;
  quantity: Decimal;
  reservedQuantity: Decimal;
  updatedAt: Date;
}

export interface StoredStockMovementRow {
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
}

export interface CreateMovementInput {
  organizationId: string;
  productId: string;
  warehouseId: string;
  type: StockMovementType;
  direction: StockMovementDirection;
  quantity: Decimal;
  balanceAfter: Decimal;
  reference: string | null;
  note: string | null;
  createdByUserId: string;
  transferGroupId: string | null;
  idempotencyKey: string | null;
}

export interface InventoryTx extends AuditLogWriter {
  findProduct(
    organizationId: string,
    productId: string,
  ): Promise<InventoryProductEntity | null>;
  findWarehouse(
    organizationId: string,
    warehouseId: string,
  ): Promise<InventoryWarehouseEntity | null>;
  findMovementsByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<StoredStockMovementRow[]>;
  ensureAndLockBalance(
    organizationId: string,
    productId: string,
    warehouseId: string,
  ): Promise<LockedBalanceRow>;
  lockExistingBalance(
    organizationId: string,
    productId: string,
    warehouseId: string,
  ): Promise<LockedBalanceRow | null>;
  findBalance(
    organizationId: string,
    productId: string,
    warehouseId: string,
  ): Promise<LockedBalanceRow | null>;
  updateBalance(
    organizationId: string,
    productId: string,
    warehouseId: string,
    next: { quantity?: Decimal; reservedQuantity?: Decimal },
  ): Promise<LockedBalanceRow>;
  createMovement(input: CreateMovementInput): Promise<StoredStockMovementRow>;
}

export interface InventoryRunner {
  runTransaction<T>(fn: (tx: InventoryTx) => Promise<T>): Promise<T>;
  findMovementsByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<StoredStockMovementRow[]>;
  findBalance(
    organizationId: string,
    productId: string,
    warehouseId: string,
  ): Promise<LockedBalanceRow | null>;
}

interface RawBalanceSqlRow {
  quantity: string;
  reservedQuantity: string;
  updatedAt: Date;
}

function mapPrismaBalance(row: {
  organizationId: string;
  productId: string;
  warehouseId: string;
  quantity: Decimal;
  reservedQuantity: Decimal;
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

function mapPrismaMovement(row: {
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

/**
 * Wraps a Prisma TransactionClient with row-level FOR UPDATE locking and Decimal safety.
 */
export function createPrismaInventoryTx(tx: TransactionClient): InventoryTx {
  return {
    auditLog: {
      create(args) {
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

    async findMovementsByIdempotencyKey(organizationId, idempotencyKey) {
      const rows = await tx.stockMovement.findMany({
        where: { organizationId, idempotencyKey },
        orderBy: { occurredAt: "asc" },
      });
      return rows.map(mapPrismaMovement);
    },

    async ensureAndLockBalance(organizationId, productId, warehouseId) {
      await tx.$executeRaw`
        INSERT INTO "InventoryBalance" (
          "organizationId",
          "productId",
          "warehouseId",
          "quantity",
          "reservedQuantity",
          "updatedAt"
        )
        VALUES (${organizationId}, ${productId}, ${warehouseId}, 0, 0, CURRENT_TIMESTAMP)
        ON CONFLICT ("organizationId", "productId", "warehouseId") DO NOTHING
      `;

      const locked = await this.lockExistingBalance(
        organizationId,
        productId,
        warehouseId,
      );
      if (!locked) {
        throw new Error("Failed to materialize and lock InventoryBalance row.");
      }
      return locked;
    },

    async lockExistingBalance(organizationId, productId, warehouseId) {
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
        return null;
      }

      return {
        organizationId,
        productId,
        warehouseId,
        quantity: toDecimal(row.quantity),
        reservedQuantity: toDecimal(row.reservedQuantity),
        updatedAt: row.updatedAt,
      };
    },

    async findBalance(organizationId, productId, warehouseId) {
      const row = await tx.inventoryBalance.findUnique({
        where: {
          organizationId_productId_warehouseId: {
            organizationId,
            productId,
            warehouseId,
          },
        },
      });
      return row ? mapPrismaBalance(row) : null;
    },

    async updateBalance(organizationId, productId, warehouseId, next) {
      const updated = await tx.inventoryBalance.update({
        where: {
          organizationId_productId_warehouseId: {
            organizationId,
            productId,
            warehouseId,
          },
        },
        data: {
          ...(next.quantity !== undefined
            ? { quantity: formatDecimal(next.quantity) }
            : {}),
          ...(next.reservedQuantity !== undefined
            ? { reservedQuantity: formatDecimal(next.reservedQuantity) }
            : {}),
        },
      });

      return mapPrismaBalance(updated);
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

      return mapPrismaMovement(created);
    },
  };
}

export function isIdempotencyUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const candidate = error as {
    code?: unknown;
    message?: unknown;
    meta?: {
      target?: unknown;
      driverAdapterError?: { cause?: { constraint?: unknown; code?: unknown } };
    };
  };

  if (candidate.code === "P2002") {
    const target = candidate.meta?.target;
    if (Array.isArray(target)) {
      return target.includes("idempotencyKey");
    }
    const constraint = candidate.meta?.driverAdapterError?.cause?.constraint;
    if (typeof constraint === "string") {
      return constraint.includes("idempotencyKey");
    }
    return true;
  }

  return (
    typeof candidate.message === "string" &&
    candidate.message.includes("StockMovement_organizationId_idempotencyKey_type_key")
  );
}

export async function createPrismaInventoryRunner(): Promise<InventoryRunner> {
  const [{ prisma }, { runInTransaction }] = await Promise.all([
    import("../../shared/database/prisma.ts"),
    import("../../shared/transactions/index.ts"),
  ]);

  return {
    async runTransaction(fn) {
      return runInTransaction((tx) => fn(createPrismaInventoryTx(tx)), {
        maxRetries: 2,
      });
    },
    async findMovementsByIdempotencyKey(organizationId, idempotencyKey) {
      const rows = await prisma.stockMovement.findMany({
        where: { organizationId, idempotencyKey },
        orderBy: { occurredAt: "asc" },
      });
      return rows.map(mapPrismaMovement);
    },
    async findBalance(organizationId, productId, warehouseId) {
      const row = await prisma.inventoryBalance.findUnique({
        where: {
          organizationId_productId_warehouseId: {
            organizationId,
            productId,
            warehouseId,
          },
        },
      });
      return row ? mapPrismaBalance(row) : null;
    },
  };
}
