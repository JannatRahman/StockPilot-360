import type {
  ReservationStatus,
  StockMovementDirection,
  StockMovementType,
} from "../../../generated/prisma-client/enums.ts";
import type { Decimal } from "../../../generated/prisma-client/internal/prismaNamespace.ts";
import type { Prisma } from "../../../generated/prisma-client/client.ts";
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

export interface StoredReservationRow {
  id: string;
  organizationId: string;
  productId: string;
  warehouseId: string;
  quantity: Decimal;
  status: ReservationStatus;
  reference: string | null;
  note: string | null;
  createdByUserId: string | null;
  releasedByUserId: string | null;
  consumedByUserId: string | null;
  idempotencyKey: string | null;
  releaseIdempotencyKey: string | null;
  consumeIdempotencyKey: string | null;
  releasedAt: Date | null;
  consumedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateReservationRecordInput {
  organizationId: string;
  productId: string;
  warehouseId: string;
  quantity: Decimal;
  reference: string | null;
  note: string | null;
  createdByUserId: string;
  idempotencyKey: string | null;
}

export interface ReservationTx extends AuditLogWriter {
  findProduct(
    organizationId: string,
    productId: string,
  ): Promise<InventoryProductEntity | null>;
  findWarehouse(
    organizationId: string,
    warehouseId: string,
  ): Promise<InventoryWarehouseEntity | null>;
  findReservationById(
    organizationId: string,
    reservationId: string,
  ): Promise<StoredReservationRow | null>;
  lockReservationById(
    organizationId: string,
    reservationId: string,
  ): Promise<StoredReservationRow | null>;
  findReservationByCreateIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<StoredReservationRow | null>;
  findReservationByReleaseIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<StoredReservationRow | null>;
  findReservationByConsumeIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<StoredReservationRow | null>;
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
  createReservationRecord(
    input: CreateReservationRecordInput,
  ): Promise<StoredReservationRow>;
  markReservationReleased(
    organizationId: string,
    reservationId: string,
    input: {
      releasedByUserId: string;
      releasedAt: Date;
      releaseIdempotencyKey: string | null;
    },
  ): Promise<StoredReservationRow>;
  markReservationConsumed(
    organizationId: string,
    reservationId: string,
    input: {
      consumedByUserId: string;
      consumedAt: Date;
      consumeIdempotencyKey: string | null;
    },
  ): Promise<StoredReservationRow>;
  createMovement(input: CreateMovementInput): Promise<StoredStockMovementRow>;
}

export interface ReservationRunner {
  runTransaction<T>(fn: (tx: ReservationTx) => Promise<T>): Promise<T>;
  findReservationByCreateIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<StoredReservationRow | null>;
  findReservationByReleaseIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<StoredReservationRow | null>;
  findReservationByConsumeIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<StoredReservationRow | null>;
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

interface RawReservationSqlRow {
  id: string;
  organizationId: string;
  productId: string;
  warehouseId: string;
  quantity: string;
  status: ReservationStatus;
  reference: string | null;
  note: string | null;
  createdByUserId: string | null;
  releasedByUserId: string | null;
  consumedByUserId: string | null;
  idempotencyKey: string | null;
  releaseIdempotencyKey: string | null;
  consumeIdempotencyKey: string | null;
  releasedAt: Date | null;
  consumedAt: Date | null;
  createdAt: Date;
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
    id: row.id,
    organizationId: row.organizationId,
    productId: row.productId,
    warehouseId: row.warehouseId,
    type: row.type,
    direction: row.direction,
    quantity: toDecimal(row.quantity),
    balanceAfter: toDecimal(row.balanceAfter),
    reference: row.reference,
    note: row.note,
    createdByUserId: row.createdByUserId,
    transferGroupId: row.transferGroupId,
    idempotencyKey: row.idempotencyKey,
    occurredAt: row.occurredAt,
  };
}

function mapPrismaReservation(row: {
  id: string;
  organizationId: string;
  productId: string;
  warehouseId: string;
  quantity: Decimal | string;
  status: ReservationStatus;
  reference: string | null;
  note: string | null;
  createdByUserId: string | null;
  releasedByUserId: string | null;
  consumedByUserId: string | null;
  idempotencyKey: string | null;
  releaseIdempotencyKey: string | null;
  consumeIdempotencyKey: string | null;
  releasedAt: Date | null;
  consumedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): StoredReservationRow {
  return {
    id: row.id,
    organizationId: row.organizationId,
    productId: row.productId,
    warehouseId: row.warehouseId,
    quantity: toDecimal(row.quantity),
    status: row.status,
    reference: row.reference,
    note: row.note,
    createdByUserId: row.createdByUserId,
    releasedByUserId: row.releasedByUserId,
    consumedByUserId: row.consumedByUserId,
    idempotencyKey: row.idempotencyKey,
    releaseIdempotencyKey: row.releaseIdempotencyKey,
    consumeIdempotencyKey: row.consumeIdempotencyKey,
    releasedAt: row.releasedAt,
    consumedAt: row.consumedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createPrismaReservationTx(
  tx: TransactionClient,
): ReservationTx {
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

    async findReservationById(organizationId, reservationId) {
      const row = await tx.reservation.findFirst({
        where: { id: reservationId, organizationId },
      });
      return row ? mapPrismaReservation(row) : null;
    },

    async lockReservationById(organizationId, reservationId) {
      const rows = await tx.$queryRaw<RawReservationSqlRow[]>`
        SELECT
          "id",
          "organizationId",
          "productId",
          "warehouseId",
          "quantity"::text AS "quantity",
          "status",
          "reference",
          "note",
          "createdByUserId",
          "releasedByUserId",
          "consumedByUserId",
          "idempotencyKey",
          "releaseIdempotencyKey",
          "consumeIdempotencyKey",
          "releasedAt",
          "consumedAt",
          "createdAt",
          "updatedAt"
        FROM "Reservation"
        WHERE "organizationId" = ${organizationId}
          AND "id" = ${reservationId}
        FOR UPDATE
      `;
      const row = rows[0];
      return row ? mapPrismaReservation(row) : null;
    },

    async findReservationByCreateIdempotencyKey(organizationId, idempotencyKey) {
      const row = await tx.reservation.findFirst({
        where: { organizationId, idempotencyKey },
      });
      return row ? mapPrismaReservation(row) : null;
    },

    async findReservationByReleaseIdempotencyKey(organizationId, idempotencyKey) {
      const row = await tx.reservation.findFirst({
        where: { organizationId, releaseIdempotencyKey: idempotencyKey },
      });
      return row ? mapPrismaReservation(row) : null;
    },

    async findReservationByConsumeIdempotencyKey(organizationId, idempotencyKey) {
      const row = await tx.reservation.findFirst({
        where: { organizationId, consumeIdempotencyKey: idempotencyKey },
      });
      return row ? mapPrismaReservation(row) : null;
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

      return {
        organizationId,
        productId,
        warehouseId,
        quantity: toDecimal(row.quantity),
        reservedQuantity: toDecimal(row.reservedQuantity),
        updatedAt: row.updatedAt,
      };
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

    async createReservationRecord(input) {
      const created = await tx.reservation.create({
        data: {
          organizationId: input.organizationId,
          productId: input.productId,
          warehouseId: input.warehouseId,
          quantity: formatDecimal(input.quantity),
          status: "ACTIVE",
          reference: input.reference,
          note: input.note,
          createdByUserId: input.createdByUserId,
          idempotencyKey: input.idempotencyKey,
        },
      });

      return mapPrismaReservation(created);
    },

    async markReservationReleased(organizationId, reservationId, input) {
      const updated = await tx.reservation.update({
        where: {
          organizationId_id: {
            organizationId,
            id: reservationId,
          },
        },
        data: {
          status: "RELEASED",
          releasedAt: input.releasedAt,
          releasedByUserId: input.releasedByUserId,
          releaseIdempotencyKey: input.releaseIdempotencyKey,
        },
      });

      return mapPrismaReservation(updated);
    },

    async markReservationConsumed(organizationId, reservationId, input) {
      const updated = await tx.reservation.update({
        where: {
          organizationId_id: {
            organizationId,
            id: reservationId,
          },
        },
        data: {
          status: "CONSUMED",
          consumedAt: input.consumedAt,
          consumedByUserId: input.consumedByUserId,
          consumeIdempotencyKey: input.consumeIdempotencyKey,
        },
      });

      return mapPrismaReservation(updated);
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

const RESERVATION_IDEMPOTENCY_INDEXES = [
  "Reservation_organizationId_idempotencyKey_key",
  "Reservation_organizationId_releaseIdempotencyKey_key",
  "Reservation_organizationId_consumeIdempotencyKey_key",
];

export function isReservationIdempotencyViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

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
    if (Array.isArray(target)) {
      return target.some(
        (field) =>
          field === "idempotencyKey" ||
          field === "releaseIdempotencyKey" ||
          field === "consumeIdempotencyKey",
      );
    }
    const constraint = candidate.meta?.driverAdapterError?.cause?.constraint;
    if (typeof constraint === "string") {
      return RESERVATION_IDEMPOTENCY_INDEXES.some((idx) =>
        constraint.includes(idx),
      );
    }
    return true;
  }

  const message = candidate.message;
  return (
    typeof message === "string" &&
    RESERVATION_IDEMPOTENCY_INDEXES.some((idx) => message.includes(idx))
  );
}

export async function createPrismaReservationRunner(): Promise<ReservationRunner> {
  const [{ prisma }, { runInTransaction }] = await Promise.all([
    import("../../shared/database/prisma.ts"),
    import("../../shared/transactions/index.ts"),
  ]);

  return {
    async runTransaction(fn) {
      return runInTransaction((tx) => fn(createPrismaReservationTx(tx)), {
        maxRetries: 2,
      });
    },
    async findReservationByCreateIdempotencyKey(organizationId, idempotencyKey) {
      const row = await prisma.reservation.findFirst({
        where: { organizationId, idempotencyKey },
      });
      return row ? mapPrismaReservation(row) : null;
    },
    async findReservationByReleaseIdempotencyKey(organizationId, idempotencyKey) {
      const row = await prisma.reservation.findFirst({
        where: { organizationId, releaseIdempotencyKey: idempotencyKey },
      });
      return row ? mapPrismaReservation(row) : null;
    },
    async findReservationByConsumeIdempotencyKey(organizationId, idempotencyKey) {
      const row = await prisma.reservation.findFirst({
        where: { organizationId, consumeIdempotencyKey: idempotencyKey },
      });
      return row ? mapPrismaReservation(row) : null;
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
