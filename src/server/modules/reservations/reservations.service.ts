import type { ReservationStatus } from "../../../generated/prisma-client/enums.ts";
import { Decimal } from "../../../generated/prisma-client/internal/prismaNamespace.ts";
import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { PaginatedResult, PaginationParams } from "../../../types/api.ts";
import type { TenantContext } from "../../../types/auth.ts";
import type {
  ReservationDto,
  ReservationLifecycleResult,
} from "../../../types/inventory.ts";
import { assertPermission } from "../../middleware/authorize.ts";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors/app-error.ts";
import { createPaginatedResult } from "../../shared/utils/pagination.ts";
import { recordAuditLog } from "../audit/audit.service.ts";
import {
  formatDecimal,
  parsePositiveQuantity,
  toDecimal,
  type DecimalInput,
} from "../inventory/inventory.decimal.ts";
import type { LockedBalanceRow } from "../inventory/inventory.persistence.ts";
import { normalizeIdempotencyKey } from "../inventory/inventory.schemas.ts";
import {
  formatBalanceDto,
  formatMovementDto,
} from "../inventory/inventory.service.ts";
import {
  createPrismaReservationRunner,
  isReservationIdempotencyViolation,
  type ReservationRunner,
  type ReservationTx,
  type StoredReservationRow,
} from "./reservations.persistence.ts";

export interface CreateReservationInput {
  productId: string;
  warehouseId: string;
  quantity: DecimalInput;
  reference?: string | null;
  note?: string | null;
  idempotencyKey?: string | null;
}

export interface ReservationActionInput {
  idempotencyKey?: string | null;
}

export interface ReservationListQuery extends PaginationParams {
  status?: ReservationStatus;
  productId?: string;
  warehouseId?: string;
}

export interface ReservationReadRow extends StoredReservationRow {
  product?: { id: string; sku: string; name: string };
  warehouse?: { id: string; code: string; name: string };
  createdBy?: { id: string; name: string | null; email: string } | null;
  releasedBy?: { id: string; name: string | null; email: string } | null;
  consumedBy?: { id: string; name: string | null; email: string } | null;
}

export interface ReservationReadRepository {
  findMany(args: {
    where: Record<string, unknown>;
    orderBy: [{ createdAt: "desc" }, { id: "desc" }];
    skip: number;
    take: number;
    include: {
      product: { select: { id: true; sku: true; name: true } };
      warehouse: { select: { id: true; code: true; name: true } };
      createdBy: { select: { id: true; name: true; email: true } };
      releasedBy: { select: { id: true; name: true; email: true } };
      consumedBy: { select: { id: true; name: true; email: true } };
    };
  }): Promise<ReservationReadRow[]>;
  count(args: { where: Record<string, unknown> }): Promise<number>;
  findFirst(args: {
    where: { id: string; organizationId: string };
    include: {
      product: { select: { id: true; sku: true; name: true } };
      warehouse: { select: { id: true; code: true; name: true } };
      createdBy: { select: { id: true; name: true; email: true } };
      releasedBy: { select: { id: true; name: true; email: true } };
      consumedBy: { select: { id: true; name: true; email: true } };
    };
  }): Promise<ReservationReadRow | null>;
}

export function formatReservationDto(row: ReservationReadRow): ReservationDto {
  return {
    id: row.id,
    organizationId: row.organizationId,
    productId: row.productId,
    warehouseId: row.warehouseId,
    quantity: formatDecimal(row.quantity),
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
    ...(row.product ? { product: row.product } : {}),
    ...(row.warehouse ? { warehouse: row.warehouse } : {}),
    ...(row.createdBy !== undefined ? { createdBy: row.createdBy } : {}),
    ...(row.releasedBy !== undefined ? { releasedBy: row.releasedBy } : {}),
    ...(row.consumedBy !== undefined ? { consumedBy: row.consumedBy } : {}),
  };
}

function normalizeOptionalText(value?: string | null): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function requireIdentifier(value: string, field: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) {
    throw new ValidationError(`Invalid ${label}.`, [
      {
        field,
        message: `${label} is required and must be at most 64 characters.`,
        code: "INVALID_IDENTIFIER",
      },
    ]);
  }
  return trimmed;
}

async function assertActiveProductInOrg(
  tx: ReservationTx,
  organizationId: string,
  productId: string,
) {
  const product = await tx.findProduct(organizationId, productId);
  if (!product) {
    throw new NotFoundError("Product not found in this organization.");
  }
  if (product.status !== "ACTIVE") {
    throw new ConflictError("Product must be active to reserve stock.");
  }
  return product;
}

async function assertActiveWarehouseInOrg(
  tx: ReservationTx,
  organizationId: string,
  warehouseId: string,
) {
  const warehouse = await tx.findWarehouse(organizationId, warehouseId);
  if (!warehouse) {
    throw new NotFoundError("Warehouse not found in this organization.");
  }
  if (!warehouse.isActive) {
    throw new ConflictError("Warehouse must be active to reserve stock.");
  }
  return warehouse;
}

function emptyBalanceRow(
  organizationId: string,
  productId: string,
  warehouseId: string,
  updatedAt: Date,
): LockedBalanceRow {
  return {
    organizationId,
    productId,
    warehouseId,
    quantity: new Decimal(0),
    reservedQuantity: new Decimal(0),
    updatedAt,
  };
}

function buildCreateReplayOrConflict(
  existing: StoredReservationRow,
  expected: {
    productId: string;
    warehouseId: string;
    quantity: Decimal;
    reference: string | null;
    note: string | null;
  },
  balance: LockedBalanceRow | null,
): ReservationLifecycleResult {
  const sameParameters =
    existing.productId === expected.productId &&
    existing.warehouseId === expected.warehouseId &&
    toDecimal(existing.quantity).eq(expected.quantity) &&
    existing.reference === expected.reference &&
    existing.note === expected.note;

  if (!sameParameters) {
    throw new ConflictError(
      "Idempotency-Key was already used with different reservation parameters.",
    );
  }

  return {
    replayed: true,
    reservation: formatReservationDto(existing),
    balance: formatBalanceDto(
      balance ??
        emptyBalanceRow(
          existing.organizationId,
          existing.productId,
          existing.warehouseId,
          existing.updatedAt,
        ),
    ),
  };
}

export async function createReservationWithRunner(
  runner: ReservationRunner,
  organizationId: string,
  actorUserId: string,
  input: CreateReservationInput,
): Promise<ReservationLifecycleResult> {
  const productId = requireIdentifier(input.productId, "productId", "productId");
  const warehouseId = requireIdentifier(
    input.warehouseId,
    "warehouseId",
    "warehouseId",
  );
  const quantity = parsePositiveQuantity(input.quantity);
  const reference = normalizeOptionalText(input.reference);
  const note = normalizeOptionalText(input.note);
  const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);

  try {
    return await runner.runTransaction(async (tx) => {
      if (idempotencyKey) {
        const existing = await tx.findReservationByCreateIdempotencyKey(
          organizationId,
          idempotencyKey,
        );
        if (existing) {
          const balance = await tx.findBalance(
            organizationId,
            existing.productId,
            existing.warehouseId,
          );
          return buildCreateReplayOrConflict(
            existing,
            { productId, warehouseId, quantity, reference, note },
            balance,
          );
        }
      }

      await assertActiveProductInOrg(tx, organizationId, productId);
      await assertActiveWarehouseInOrg(tx, organizationId, warehouseId);

      const locked = await tx.ensureAndLockBalance(
        organizationId,
        productId,
        warehouseId,
      );
      const available = locked.quantity.minus(locked.reservedQuantity);

      if (available.lt(quantity)) {
        throw new ConflictError(
          "Insufficient available stock to create reservation.",
        );
      }

      const nextReserved = locked.reservedQuantity.plus(quantity);
      const updatedBalance = await tx.updateBalance(
        organizationId,
        productId,
        warehouseId,
        { reservedQuantity: nextReserved },
      );

      const reservation = await tx.createReservationRecord({
        organizationId,
        productId,
        warehouseId,
        quantity,
        reference,
        note,
        createdByUserId: actorUserId,
        idempotencyKey: idempotencyKey ?? null,
      });

      await recordAuditLog(tx, {
        organizationId,
        actorUserId,
        action: "inventory.reservation.created",
        entityType: "Reservation",
        entityId: reservation.id,
        metadata: {
          reservationId: reservation.id,
          productId,
          warehouseId,
          quantity: formatDecimal(quantity),
          reservedAfter: formatDecimal(updatedBalance.reservedQuantity),
          onHandQuantity: formatDecimal(updatedBalance.quantity),
          reference,
          note,
          idempotencyKey: idempotencyKey ?? null,
        },
      });

      return {
        replayed: false,
        reservation: formatReservationDto(reservation),
        balance: formatBalanceDto(updatedBalance),
      };
    });
  } catch (error) {
    if (idempotencyKey && isReservationIdempotencyViolation(error)) {
      const existing = await runner.findReservationByCreateIdempotencyKey(
        organizationId,
        idempotencyKey,
      );
      if (existing) {
        const balance = await runner.findBalance(
          organizationId,
          existing.productId,
          existing.warehouseId,
        );
        return buildCreateReplayOrConflict(
          existing,
          { productId, warehouseId, quantity, reference, note },
          balance,
        );
      }
    }
    throw error;
  }
}

export async function releaseReservationWithRunner(
  runner: ReservationRunner,
  organizationId: string,
  actorUserId: string,
  reservationIdInput: string,
  input: ReservationActionInput = {},
): Promise<ReservationLifecycleResult> {
  const reservationId = requireIdentifier(
    reservationIdInput,
    "reservationId",
    "reservationId",
  );
  const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);

  try {
    return await runner.runTransaction(async (tx) => {
      if (idempotencyKey) {
        const existing = await tx.findReservationByReleaseIdempotencyKey(
          organizationId,
          idempotencyKey,
        );
        if (existing) {
          if (existing.id !== reservationId) {
            throw new ConflictError(
              "Idempotency-Key was already used to release a different reservation.",
            );
          }
          const balance = await tx.findBalance(
            organizationId,
            existing.productId,
            existing.warehouseId,
          );
          return {
            replayed: true,
            reservation: formatReservationDto(existing),
            balance: formatBalanceDto(
              balance ??
                emptyBalanceRow(
                  organizationId,
                  existing.productId,
                  existing.warehouseId,
                  existing.updatedAt,
                ),
            ),
          };
        }
      }

      const lockedReservation = await tx.lockReservationById(
        organizationId,
        reservationId,
      );
      if (!lockedReservation) {
        throw new NotFoundError("Reservation not found in this organization.");
      }

      if (lockedReservation.status !== "ACTIVE") {
        throw new ConflictError(
          `Cannot release a reservation with status ${lockedReservation.status}.`,
        );
      }

      const lockedBalance = await tx.lockExistingBalance(
        organizationId,
        lockedReservation.productId,
        lockedReservation.warehouseId,
      );
      if (
        !lockedBalance ||
        lockedBalance.reservedQuantity.lt(lockedReservation.quantity)
      ) {
        throw new ConflictError(
          "Reserved inventory balance is insufficient to release this reservation.",
        );
      }

      const nextReserved = lockedBalance.reservedQuantity.minus(
        lockedReservation.quantity,
      );
      const updatedBalance = await tx.updateBalance(
        organizationId,
        lockedReservation.productId,
        lockedReservation.warehouseId,
        { reservedQuantity: nextReserved },
      );

      const releasedAt = new Date();
      const updatedReservation = await tx.markReservationReleased(
        organizationId,
        lockedReservation.id,
        {
          releasedByUserId: actorUserId,
          releasedAt,
          releaseIdempotencyKey: idempotencyKey ?? null,
        },
      );

      await recordAuditLog(tx, {
        organizationId,
        actorUserId,
        action: "inventory.reservation.released",
        entityType: "Reservation",
        entityId: updatedReservation.id,
        metadata: {
          reservationId: updatedReservation.id,
          productId: updatedReservation.productId,
          warehouseId: updatedReservation.warehouseId,
          quantity: formatDecimal(updatedReservation.quantity),
          reservedAfter: formatDecimal(updatedBalance.reservedQuantity),
          onHandQuantity: formatDecimal(updatedBalance.quantity),
          idempotencyKey: idempotencyKey ?? null,
        },
      });

      return {
        replayed: false,
        reservation: formatReservationDto(updatedReservation),
        balance: formatBalanceDto(updatedBalance),
      };
    });
  } catch (error) {
    if (idempotencyKey && isReservationIdempotencyViolation(error)) {
      const existing = await runner.findReservationByReleaseIdempotencyKey(
        organizationId,
        idempotencyKey,
      );
      if (existing) {
        if (existing.id !== reservationId) {
          throw new ConflictError(
            "Idempotency-Key was already used to release a different reservation.",
          );
        }
        const balance = await runner.findBalance(
          organizationId,
          existing.productId,
          existing.warehouseId,
        );
        return {
          replayed: true,
          reservation: formatReservationDto(existing),
          balance: formatBalanceDto(
            balance ??
              emptyBalanceRow(
                organizationId,
                existing.productId,
                existing.warehouseId,
                existing.updatedAt,
              ),
          ),
        };
      }
    }
    throw error;
  }
}

export async function consumeReservationWithRunner(
  runner: ReservationRunner,
  organizationId: string,
  actorUserId: string,
  reservationIdInput: string,
  input: ReservationActionInput = {},
): Promise<ReservationLifecycleResult> {
  const reservationId = requireIdentifier(
    reservationIdInput,
    "reservationId",
    "reservationId",
  );
  const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);

  try {
    return await runner.runTransaction(async (tx) => {
      if (idempotencyKey) {
        const existing = await tx.findReservationByConsumeIdempotencyKey(
          organizationId,
          idempotencyKey,
        );
        if (existing) {
          if (existing.id !== reservationId) {
            throw new ConflictError(
              "Idempotency-Key was already used to consume a different reservation.",
            );
          }
          const balance = await tx.findBalance(
            organizationId,
            existing.productId,
            existing.warehouseId,
          );
          return {
            replayed: true,
            reservation: formatReservationDto(existing),
            balance: formatBalanceDto(
              balance ??
                emptyBalanceRow(
                  organizationId,
                  existing.productId,
                  existing.warehouseId,
                  existing.updatedAt,
                ),
            ),
          };
        }
      }

      const lockedReservation = await tx.lockReservationById(
        organizationId,
        reservationId,
      );
      if (!lockedReservation) {
        throw new NotFoundError("Reservation not found in this organization.");
      }

      if (lockedReservation.status !== "ACTIVE") {
        throw new ConflictError(
          `Cannot consume a reservation with status ${lockedReservation.status}.`,
        );
      }

      const lockedBalance = await tx.lockExistingBalance(
        organizationId,
        lockedReservation.productId,
        lockedReservation.warehouseId,
      );
      if (
        !lockedBalance ||
        lockedBalance.reservedQuantity.lt(lockedReservation.quantity) ||
        lockedBalance.quantity.lt(lockedReservation.quantity)
      ) {
        throw new ConflictError(
          "Inventory balance is insufficient to consume this reservation.",
        );
      }

      const nextQty = lockedBalance.quantity.minus(lockedReservation.quantity);
      const nextReserved = lockedBalance.reservedQuantity.minus(
        lockedReservation.quantity,
      );

      const updatedBalance = await tx.updateBalance(
        organizationId,
        lockedReservation.productId,
        lockedReservation.warehouseId,
        {
          quantity: nextQty,
          reservedQuantity: nextReserved,
        },
      );

      const movement = await tx.createMovement({
        organizationId,
        productId: lockedReservation.productId,
        warehouseId: lockedReservation.warehouseId,
        type: "OUTBOUND",
        direction: "OUT",
        quantity: lockedReservation.quantity,
        balanceAfter: updatedBalance.quantity,
        reference:
          lockedReservation.reference ?? `reservation:${lockedReservation.id}`,
        note: lockedReservation.note,
        createdByUserId: actorUserId,
        transferGroupId: null,
        idempotencyKey: null,
      });

      const consumedAt = new Date();
      const updatedReservation = await tx.markReservationConsumed(
        organizationId,
        lockedReservation.id,
        {
          consumedByUserId: actorUserId,
          consumedAt,
          consumeIdempotencyKey: idempotencyKey ?? null,
        },
      );

      await recordAuditLog(tx, {
        organizationId,
        actorUserId,
        action: "inventory.reservation.consumed",
        entityType: "Reservation",
        entityId: updatedReservation.id,
        metadata: {
          reservationId: updatedReservation.id,
          movementId: movement.id,
          productId: updatedReservation.productId,
          warehouseId: updatedReservation.warehouseId,
          quantity: formatDecimal(updatedReservation.quantity),
          balanceAfter: formatDecimal(updatedBalance.quantity),
          reservedAfter: formatDecimal(updatedBalance.reservedQuantity),
          reference: movement.reference,
          idempotencyKey: idempotencyKey ?? null,
        },
      });

      return {
        replayed: false,
        reservation: formatReservationDto(updatedReservation),
        balance: formatBalanceDto(updatedBalance),
        movement: formatMovementDto(movement),
      };
    });
  } catch (error) {
    if (idempotencyKey && isReservationIdempotencyViolation(error)) {
      const existing = await runner.findReservationByConsumeIdempotencyKey(
        organizationId,
        idempotencyKey,
      );
      if (existing) {
        if (existing.id !== reservationId) {
          throw new ConflictError(
            "Idempotency-Key was already used to consume a different reservation.",
          );
        }
        const balance = await runner.findBalance(
          organizationId,
          existing.productId,
          existing.warehouseId,
        );
        return {
          replayed: true,
          reservation: formatReservationDto(existing),
          balance: formatBalanceDto(
            balance ??
              emptyBalanceRow(
                organizationId,
                existing.productId,
                existing.warehouseId,
                existing.updatedAt,
              ),
          ),
        };
      }
    }
    throw error;
  }
}

export async function listReservationsWithRepo(
  repo: ReservationReadRepository,
  organizationId: string,
  query: ReservationListQuery,
): Promise<PaginatedResult<ReservationDto>> {
  const where: Record<string, unknown> = {
    organizationId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.productId ? { productId: query.productId.trim() } : {}),
    ...(query.warehouseId ? { warehouseId: query.warehouseId.trim() } : {}),
  };

  const include = {
    product: { select: { id: true, sku: true, name: true } },
    warehouse: { select: { id: true, code: true, name: true } },
    createdBy: { select: { id: true, name: true, email: true } },
    releasedBy: { select: { id: true, name: true, email: true } },
    consumedBy: { select: { id: true, name: true, email: true } },
  } as const;

  const [rows, total] = await Promise.all([
    repo.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: query.skip,
      take: query.take,
      include,
    }),
    repo.count({ where }),
  ]);

  return createPaginatedResult(rows.map(formatReservationDto), total, query);
}

export async function getReservationWithRepo(
  repo: ReservationReadRepository,
  organizationId: string,
  reservationIdInput: string,
): Promise<ReservationDto> {
  const reservationId = requireIdentifier(
    reservationIdInput,
    "reservationId",
    "reservationId",
  );

  const row = await repo.findFirst({
    where: { id: reservationId, organizationId },
    include: {
      product: { select: { id: true, sku: true, name: true } },
      warehouse: { select: { id: true, code: true, name: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      releasedBy: { select: { id: true, name: true, email: true } },
      consumedBy: { select: { id: true, name: true, email: true } },
    },
  });

  if (!row) {
    throw new NotFoundError("Reservation not found in this organization.");
  }

  return formatReservationDto(row);
}

async function getPrismaReservationRepo(): Promise<ReservationReadRepository> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return prisma.reservation as unknown as ReservationReadRepository;
}

export async function createReservation(
  organizationId: string,
  actorUserId: string,
  input: CreateReservationInput,
): Promise<ReservationLifecycleResult> {
  const runner = await createPrismaReservationRunner();
  return createReservationWithRunner(runner, organizationId, actorUserId, input);
}

export async function releaseReservation(
  organizationId: string,
  actorUserId: string,
  reservationId: string,
  input: ReservationActionInput = {},
): Promise<ReservationLifecycleResult> {
  const runner = await createPrismaReservationRunner();
  return releaseReservationWithRunner(
    runner,
    organizationId,
    actorUserId,
    reservationId,
    input,
  );
}

export async function consumeReservation(
  organizationId: string,
  actorUserId: string,
  reservationId: string,
  input: ReservationActionInput = {},
): Promise<ReservationLifecycleResult> {
  const runner = await createPrismaReservationRunner();
  return consumeReservationWithRunner(
    runner,
    organizationId,
    actorUserId,
    reservationId,
    input,
  );
}

export async function listReservations(
  organizationId: string,
  query: ReservationListQuery,
): Promise<PaginatedResult<ReservationDto>> {
  const repo = await getPrismaReservationRepo();
  return listReservationsWithRepo(repo, organizationId, query);
}

export async function getReservation(
  organizationId: string,
  reservationId: string,
): Promise<ReservationDto> {
  const repo = await getPrismaReservationRepo();
  return getReservationWithRepo(repo, organizationId, reservationId);
}

export async function listReservationsForTenant(
  tenant: TenantContext,
  query: ReservationListQuery,
): Promise<PaginatedResult<ReservationDto>> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_READ);
  return listReservations(tenant.organization.id, query);
}

export async function getReservationForTenant(
  tenant: TenantContext,
  reservationId: string,
): Promise<ReservationDto> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_READ);
  return getReservation(tenant.organization.id, reservationId);
}

export async function createReservationForTenant(
  tenant: TenantContext,
  input: CreateReservationInput,
): Promise<ReservationLifecycleResult> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_ADJUST);
  return createReservation(tenant.organization.id, tenant.user.id, input);
}

export async function releaseReservationForTenant(
  tenant: TenantContext,
  reservationId: string,
  input: ReservationActionInput = {},
): Promise<ReservationLifecycleResult> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_ADJUST);
  return releaseReservation(
    tenant.organization.id,
    tenant.user.id,
    reservationId,
    input,
  );
}

export async function consumeReservationForTenant(
  tenant: TenantContext,
  reservationId: string,
  input: ReservationActionInput = {},
): Promise<ReservationLifecycleResult> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_ADJUST);
  return consumeReservation(
    tenant.organization.id,
    tenant.user.id,
    reservationId,
    input,
  );
}
