import { randomUUID } from "node:crypto";
import { Decimal } from "../../../generated/prisma-client/internal/prismaNamespace.ts";
import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { PaginatedResult, PaginationParams } from "../../../types/api.ts";
import type { TenantContext } from "../../../types/auth.ts";
import type {
  StockMovementDto,
  WarehouseTransferResult,
} from "../../../types/inventory.ts";
import { assertPermission } from "../../middleware/authorize.ts";
import {
  BadRequestError,
  ConflictError,
} from "../../shared/errors/app-error.ts";
import { createPaginatedResult } from "../../shared/utils/pagination.ts";
import { recordAuditLog } from "../audit/audit.service.ts";
import {
  formatDecimal,
  parsePositiveQuantity,
  type DecimalInput,
} from "../inventory/inventory.decimal.ts";
import {
  createPrismaInventoryRunner,
  isIdempotencyUniqueViolation,
  type InventoryRunner,
  type LockedBalanceRow,
  type StoredStockMovementRow,
} from "../inventory/inventory.persistence.ts";
import { normalizeIdempotencyKey } from "../inventory/inventory.schemas.ts";
import {
  assertActiveProductInOrg,
  assertActiveWarehouseInOrg,
  formatBalanceDto,
  formatMovementDto,
  type StockMovementReadRepository,
} from "../inventory/inventory.service.ts";

export interface TransferStockInput {
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  productId: string;
  quantity: DecimalInput;
  reference?: string | null;
  note?: string | null;
  idempotencyKey?: string | null;
}

export interface TransferListQuery extends PaginationParams {
  productId?: string;
  warehouseId?: string;
  transferGroupId?: string;
}

interface TransferFingerprint {
  productId: string;
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  quantity: Decimal;
  reference: string | null;
  note: string | null;
}

function normalizeOptionalText(value?: string | null): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function matchTransferMovements(
  existing: StoredStockMovementRow[],
  expected: TransferFingerprint,
): { out: StoredStockMovementRow; in: StoredStockMovementRow } | null {
  if (existing.length !== 2) {
    return null;
  }

  const out = existing.find(
    (row) => row.type === "TRANSFER_OUT" && row.direction === "OUT",
  );
  const inbound = existing.find(
    (row) => row.type === "TRANSFER_IN" && row.direction === "IN",
  );

  if (!out || !inbound) {
    return null;
  }

  if (
    out.transferGroupId &&
    out.transferGroupId === inbound.transferGroupId &&
    out.productId === expected.productId &&
    inbound.productId === expected.productId &&
    out.warehouseId === expected.sourceWarehouseId &&
    inbound.warehouseId === expected.destinationWarehouseId &&
    out.quantity.eq(expected.quantity) &&
    inbound.quantity.eq(expected.quantity) &&
    (out.reference ?? null) === expected.reference &&
    (inbound.reference ?? null) === expected.reference &&
    (out.note ?? null) === expected.note &&
    (inbound.note ?? null) === expected.note
  ) {
    return { out, in: inbound };
  }

  return null;
}

async function resolveTransferReplayOrConflict(
  existing: StoredStockMovementRow[],
  fingerprint: TransferFingerprint,
  lookupBalance: (warehouseId: string) => Promise<LockedBalanceRow | null>,
): Promise<WarehouseTransferResult> {
  const matched = matchTransferMovements(existing, fingerprint);
  if (!matched) {
    throw new ConflictError(
      "Idempotency-Key has already been used with different operation parameters.",
    );
  }

  const [sourceCurrent, destCurrent] = await Promise.all([
    lookupBalance(matched.out.warehouseId),
    lookupBalance(matched.in.warehouseId),
  ]);

  const sourceFallback: LockedBalanceRow = sourceCurrent ?? {
    organizationId: matched.out.organizationId,
    productId: matched.out.productId,
    warehouseId: matched.out.warehouseId,
    quantity: matched.out.balanceAfter,
    reservedQuantity: new Decimal(0),
    updatedAt: matched.out.occurredAt,
  };

  const destFallback: LockedBalanceRow = destCurrent ?? {
    organizationId: matched.in.organizationId,
    productId: matched.in.productId,
    warehouseId: matched.in.warehouseId,
    quantity: matched.in.balanceAfter,
    reservedQuantity: new Decimal(0),
    updatedAt: matched.in.occurredAt,
  };

  return {
    replayed: true,
    transferGroupId: matched.out.transferGroupId!,
    idempotencyKey: matched.out.idempotencyKey,
    sourceBalance: formatBalanceDto(sourceFallback),
    destinationBalance: formatBalanceDto(destFallback),
    outboundMovement: formatMovementDto(matched.out),
    inboundMovement: formatMovementDto(matched.in),
  };
}

/**
 * Atomically transfers stock between two active warehouses in the same organization
 * using deterministic sorted row-lock ordering to prevent deadlocks.
 */
export async function transferStockWithRunner(
  runner: InventoryRunner,
  organizationId: string,
  actorUserId: string,
  input: TransferStockInput,
): Promise<WarehouseTransferResult> {
  const sourceWarehouseId = input.sourceWarehouseId.trim();
  const destinationWarehouseId = input.destinationWarehouseId.trim();
  const productId = input.productId.trim();

  if (sourceWarehouseId === destinationWarehouseId) {
    throw new BadRequestError(
      "Source and destination warehouses must be different.",
      [
        {
          field: "destinationWarehouseId",
          message: "Cannot transfer stock to the same warehouse.",
          code: "SAME_WAREHOUSE_TRANSFER",
        },
      ],
    );
  }

  const quantity = parsePositiveQuantity(input.quantity);
  const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);
  const reference = normalizeOptionalText(input.reference);
  const note = normalizeOptionalText(input.note);

  const fingerprint: TransferFingerprint = {
    productId,
    sourceWarehouseId,
    destinationWarehouseId,
    quantity,
    reference,
    note,
  };

  try {
    return await runner.runTransaction(async (tx) => {
      if (idempotencyKey) {
        const existing = await tx.findMovementsByIdempotencyKey(
          organizationId,
          idempotencyKey,
        );
        if (existing.length > 0) {
          return resolveTransferReplayOrConflict(
            existing,
            fingerprint,
            (warehouseId) =>
              tx.findBalance(organizationId, productId, warehouseId),
          );
        }
      }

      await assertActiveProductInOrg(tx, organizationId, productId);
      await assertActiveWarehouseInOrg(tx, organizationId, sourceWarehouseId);
      await assertActiveWarehouseInOrg(tx, organizationId, destinationWarehouseId);

      // Lock warehouses in deterministic lexicographic order to eliminate circular deadlocks.
      const orderedWarehouseIds =
        sourceWarehouseId < destinationWarehouseId
          ? [sourceWarehouseId, destinationWarehouseId]
          : [destinationWarehouseId, sourceWarehouseId];

      let sourceLocked: LockedBalanceRow | null = null;
      let destLocked: LockedBalanceRow | null = null;

      for (const warehouseId of orderedWarehouseIds) {
        if (warehouseId === sourceWarehouseId) {
          sourceLocked = await tx.lockExistingBalance(
            organizationId,
            productId,
            sourceWarehouseId,
          );
        } else {
          destLocked = await tx.ensureAndLockBalance(
            organizationId,
            productId,
            destinationWarehouseId,
          );
        }
      }

      if (!sourceLocked) {
        throw new ConflictError(
          "Insufficient available stock in the source warehouse.",
        );
      }
      if (!destLocked) {
        throw new Error("Failed to lock destination warehouse balance.");
      }

      const sourceAvailable = sourceLocked.quantity.minus(
        sourceLocked.reservedQuantity,
      );
      if (sourceAvailable.lt(quantity)) {
        throw new ConflictError(
          "Insufficient available stock in the source warehouse.",
        );
      }

      const nextSourceQty = sourceLocked.quantity.minus(quantity);
      const nextDestQty = destLocked.quantity.plus(quantity);

      const updatedSource = await tx.updateBalance(
        organizationId,
        productId,
        sourceWarehouseId,
        { quantity: nextSourceQty },
      );

      const updatedDest = await tx.updateBalance(
        organizationId,
        productId,
        destinationWarehouseId,
        { quantity: nextDestQty },
      );

      const transferGroupId = randomUUID();

      const outboundMovement = await tx.createMovement({
        organizationId,
        productId,
        warehouseId: sourceWarehouseId,
        type: "TRANSFER_OUT",
        direction: "OUT",
        quantity,
        balanceAfter: updatedSource.quantity,
        reference,
        note,
        createdByUserId: actorUserId,
        transferGroupId,
        idempotencyKey: idempotencyKey ?? null,
      });

      const inboundMovement = await tx.createMovement({
        organizationId,
        productId,
        warehouseId: destinationWarehouseId,
        type: "TRANSFER_IN",
        direction: "IN",
        quantity,
        balanceAfter: updatedDest.quantity,
        reference,
        note,
        createdByUserId: actorUserId,
        transferGroupId,
        idempotencyKey: idempotencyKey ?? null,
      });

      await recordAuditLog(tx, {
        organizationId,
        actorUserId,
        action: "inventory.transferred",
        entityType: "StockMovement",
        entityId: transferGroupId,
        metadata: {
          transferGroupId,
          productId,
          sourceWarehouseId,
          destinationWarehouseId,
          quantity: formatDecimal(quantity),
          sourceBalanceAfter: formatDecimal(updatedSource.quantity),
          destinationBalanceAfter: formatDecimal(updatedDest.quantity),
          outboundMovementId: outboundMovement.id,
          inboundMovementId: inboundMovement.id,
          reference,
          idempotencyKey: idempotencyKey ?? null,
        },
      });

      return {
        replayed: false,
        transferGroupId,
        idempotencyKey: idempotencyKey ?? null,
        sourceBalance: formatBalanceDto(updatedSource),
        destinationBalance: formatBalanceDto(updatedDest),
        outboundMovement: formatMovementDto(outboundMovement),
        inboundMovement: formatMovementDto(inboundMovement),
      };
    });
  } catch (error) {
    if (idempotencyKey && isIdempotencyUniqueViolation(error)) {
      const committed = await runner.findMovementsByIdempotencyKey(
        organizationId,
        idempotencyKey,
      );
      if (committed.length > 0) {
        return resolveTransferReplayOrConflict(
          committed,
          fingerprint,
          (warehouseId) =>
            runner.findBalance(organizationId, productId, warehouseId),
        );
      }
    }
    throw error;
  }
}

export async function transferStock(
  organizationId: string,
  actorUserId: string,
  input: TransferStockInput,
): Promise<WarehouseTransferResult> {
  const runner = await createPrismaInventoryRunner();
  return transferStockWithRunner(runner, organizationId, actorUserId, input);
}

export async function listTransfersWithRepo(
  repo: StockMovementReadRepository,
  organizationId: string,
  query: TransferListQuery,
): Promise<PaginatedResult<StockMovementDto>> {
  const where = {
    organizationId,
    type: { in: ["TRANSFER_OUT", "TRANSFER_IN"] },
    ...(query.productId ? { productId: query.productId.trim() } : {}),
    ...(query.warehouseId ? { warehouseId: query.warehouseId.trim() } : {}),
    ...(query.transferGroupId
      ? { transferGroupId: query.transferGroupId.trim() }
      : {}),
  };

  const [rows, total] = await Promise.all([
    repo.findMany({
      where,
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      skip: query.skip,
      take: query.take,
      include: {
        product: { select: { id: true, sku: true, name: true } },
        warehouse: { select: { id: true, code: true, name: true } },
        createdBy: { select: { id: true, name: true, email: true } },
      },
    }),
    repo.count({ where }),
  ]);

  return createPaginatedResult(
    rows.map((row) => formatMovementDto(row)),
    total,
    query,
  );
}

export async function listTransfers(
  organizationId: string,
  query: TransferListQuery,
): Promise<PaginatedResult<StockMovementDto>> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return listTransfersWithRepo(
    prisma.stockMovement as unknown as StockMovementReadRepository,
    organizationId,
    query,
  );
}

export async function transferStockForTenant(
  tenant: TenantContext,
  input: TransferStockInput,
): Promise<WarehouseTransferResult> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_TRANSFER);
  return transferStock(tenant.organization.id, tenant.user.id, input);
}

export async function listTransfersForTenant(
  tenant: TenantContext,
  query: TransferListQuery,
): Promise<PaginatedResult<StockMovementDto>> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_READ);
  return listTransfers(tenant.organization.id, query);
}
