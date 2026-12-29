import type {
  StockMovementDirection,
  StockMovementType,
} from "../../../generated/prisma-client/enums.ts";
import { Decimal } from "../../../generated/prisma-client/internal/prismaNamespace.ts";
import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { PaginatedResult, PaginationParams } from "../../../types/api.ts";
import type { TenantContext } from "../../../types/auth.ts";
import type {
  InventoryBalanceDto,
  InventoryMutationResult,
  ReservationMutationResult,
  StockMovementDto,
} from "../../../types/inventory.ts";
import { assertPermission } from "../../middleware/authorize.ts";
import {
  ConflictError,
  NotFoundError,
} from "../../shared/errors/app-error.ts";
import { createPaginatedResult } from "../../shared/utils/pagination.ts";
import { recordAuditLog } from "../audit/audit.service.ts";
import {
  formatDecimal,
  parsePositiveQuantity,
  toDecimal,
  type DecimalInput,
} from "./inventory.decimal.ts";
import {
  createPrismaInventoryRunner,
  isIdempotencyUniqueViolation,
  type InventoryProductEntity,
  type InventoryRunner,
  type InventoryTx,
  type InventoryWarehouseEntity,
  type LockedBalanceRow,
  type StoredStockMovementRow,
} from "./inventory.persistence.ts";
import { normalizeIdempotencyKey } from "./inventory.schemas.ts";

export interface InventoryBalanceListQuery extends PaginationParams {
  productId?: string;
  warehouseId?: string;
  search?: string;
  inStockOnly?: boolean;
}

export interface StockMovementListQuery extends PaginationParams {
  productId?: string;
  warehouseId?: string;
  type?: StockMovementType;
  direction?: StockMovementDirection;
  transferGroupId?: string;
}

export interface StockInInput {
  productId: string;
  warehouseId: string;
  quantity: DecimalInput;
  type?: "OPENING" | "INBOUND";
  reference?: string | null;
  note?: string | null;
  idempotencyKey?: string | null;
}

export interface StockOutInput {
  productId: string;
  warehouseId: string;
  quantity: DecimalInput;
  reference?: string | null;
  note?: string | null;
  idempotencyKey?: string | null;
}

export interface StockAdjustmentInput {
  productId: string;
  warehouseId: string;
  direction: StockMovementDirection;
  quantity: DecimalInput;
  reference?: string | null;
  note: string;
  idempotencyKey?: string | null;
}

export interface ReservationInput {
  productId: string;
  warehouseId: string;
  quantity: DecimalInput;
  reference?: string | null;
  note?: string | null;
}

export function formatBalanceDto(
  row: LockedBalanceRow & {
    product?: { id: string; sku: string; name: string; status: string };
    warehouse?: { id: string; code: string; name: string; isActive: boolean };
  },
): InventoryBalanceDto {
  const qty = toDecimal(row.quantity);
  const reserved = toDecimal(row.reservedQuantity);
  const available = qty.minus(reserved);

  return {
    organizationId: row.organizationId,
    productId: row.productId,
    warehouseId: row.warehouseId,
    quantity: formatDecimal(qty),
    reservedQuantity: formatDecimal(reserved),
    availableQuantity: formatDecimal(available),
    updatedAt: row.updatedAt,
    ...(row.product ? { product: row.product } : {}),
    ...(row.warehouse ? { warehouse: row.warehouse } : {}),
  };
}

export function formatMovementDto(
  row: StoredStockMovementRow & {
    product?: { id: string; sku: string; name: string };
    warehouse?: { id: string; code: string; name: string };
    createdBy?: { id: string; name: string | null; email: string } | null;
  },
): StockMovementDto {
  return {
    id: row.id,
    organizationId: row.organizationId,
    productId: row.productId,
    warehouseId: row.warehouseId,
    type: row.type,
    direction: row.direction,
    quantity: formatDecimal(row.quantity),
    balanceAfter: formatDecimal(row.balanceAfter),
    reference: row.reference,
    note: row.note,
    createdByUserId: row.createdByUserId,
    transferGroupId: row.transferGroupId,
    idempotencyKey: row.idempotencyKey,
    occurredAt: row.occurredAt,
    ...(row.product ? { product: row.product } : {}),
    ...(row.warehouse ? { warehouse: row.warehouse } : {}),
    ...(row.createdBy !== undefined ? { createdBy: row.createdBy } : {}),
  };
}

export async function assertActiveProductInOrg(
  tx: Pick<InventoryTx, "findProduct">,
  organizationId: string,
  productId: string,
): Promise<InventoryProductEntity> {
  const product = await tx.findProduct(organizationId, productId.trim());
  if (!product) {
    throw new NotFoundError("Product not found in this organization.");
  }
  if (product.status !== "ACTIVE") {
    throw new ConflictError(
      "Inventory operations are not allowed for archived products.",
    );
  }
  return product;
}

export async function assertActiveWarehouseInOrg(
  tx: Pick<InventoryTx, "findWarehouse">,
  organizationId: string,
  warehouseId: string,
): Promise<InventoryWarehouseEntity> {
  const warehouse = await tx.findWarehouse(organizationId, warehouseId.trim());
  if (!warehouse) {
    throw new NotFoundError("Warehouse not found in this organization.");
  }
  if (!warehouse.isActive) {
    throw new ConflictError(
      "Inventory operations are not allowed for inactive warehouses.",
    );
  }
  return warehouse;
}

interface SingleMovementFingerprint {
  productId: string;
  warehouseId: string;
  type: StockMovementType;
  direction: StockMovementDirection;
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

function matchesSingleFingerprint(
  existing: StoredStockMovementRow[],
  expected: SingleMovementFingerprint,
): StoredStockMovementRow | null {
  if (existing.length !== 1) {
    return null;
  }
  const row = existing[0]!;
  if (
    row.productId === expected.productId &&
    row.warehouseId === expected.warehouseId &&
    row.type === expected.type &&
    row.direction === expected.direction &&
    row.quantity.eq(expected.quantity) &&
    (row.reference ?? null) === expected.reference &&
    (row.note ?? null) === expected.note &&
    row.transferGroupId === null
  ) {
    return row;
  }
  return null;
}

function buildReplayResult(
  movement: StoredStockMovementRow,
  currentBalance: LockedBalanceRow | null,
): InventoryMutationResult {
  const fallbackBalance: LockedBalanceRow = currentBalance ?? {
    organizationId: movement.organizationId,
    productId: movement.productId,
    warehouseId: movement.warehouseId,
    quantity: movement.balanceAfter,
    reservedQuantity: new Decimal(0),
    updatedAt: movement.occurredAt,
  };

  return {
    replayed: true,
    balance: formatBalanceDto(fallbackBalance),
    movement: formatMovementDto(movement),
  };
}

async function resolveIdempotencyReplayOrConflict(
  existing: StoredStockMovementRow[],
  fingerprint: SingleMovementFingerprint,
  lookupBalance: () => Promise<LockedBalanceRow | null>,
): Promise<InventoryMutationResult> {
  const matched = matchesSingleFingerprint(existing, fingerprint);
  if (!matched) {
    throw new ConflictError(
      "Idempotency-Key has already been used with different operation parameters.",
    );
  }
  const currentBalance = await lookupBalance();
  return buildReplayResult(matched, currentBalance);
}

async function executeSingleMovementMutation(
  runner: InventoryRunner,
  organizationId: string,
  actorUserId: string,
  params: {
    productId: string;
    warehouseId: string;
    type: StockMovementType;
    direction: StockMovementDirection;
    quantity: Decimal;
    reference: string | null;
    note: string | null;
    idempotencyKey?: string;
    auditAction: string;
  },
): Promise<InventoryMutationResult> {
  const fingerprint: SingleMovementFingerprint = {
    productId: params.productId,
    warehouseId: params.warehouseId,
    type: params.type,
    direction: params.direction,
    quantity: params.quantity,
    reference: params.reference,
    note: params.note,
  };

  try {
    return await runner.runTransaction(async (tx) => {
      if (params.idempotencyKey) {
        const existing = await tx.findMovementsByIdempotencyKey(
          organizationId,
          params.idempotencyKey,
        );
        if (existing.length > 0) {
          return resolveIdempotencyReplayOrConflict(
            existing,
            fingerprint,
            () => tx.findBalance(organizationId, params.productId, params.warehouseId),
          );
        }
      }

      await assertActiveProductInOrg(tx, organizationId, params.productId);
      await assertActiveWarehouseInOrg(tx, organizationId, params.warehouseId);

      let nextQty: Decimal;
      let lockedBalance: LockedBalanceRow;

      if (params.direction === "IN") {
        lockedBalance = await tx.ensureAndLockBalance(
          organizationId,
          params.productId,
          params.warehouseId,
        );
        nextQty = lockedBalance.quantity.plus(params.quantity);
      } else {
        const existingBalance = await tx.lockExistingBalance(
          organizationId,
          params.productId,
          params.warehouseId,
        );
        if (!existingBalance) {
          throw new ConflictError(
            "Insufficient available stock for this product and warehouse.",
          );
        }

        const available = existingBalance.quantity.minus(
          existingBalance.reservedQuantity,
        );
        if (available.lt(params.quantity)) {
          throw new ConflictError(
            "Insufficient available stock; reserved or on-hand balance cannot be exceeded.",
          );
        }

        lockedBalance = existingBalance;
        nextQty = existingBalance.quantity.minus(params.quantity);
      }

      const updatedBalance = await tx.updateBalance(
        organizationId,
        params.productId,
        params.warehouseId,
        { quantity: nextQty },
      );

      const movement = await tx.createMovement({
        organizationId,
        productId: params.productId,
        warehouseId: params.warehouseId,
        type: params.type,
        direction: params.direction,
        quantity: params.quantity,
        balanceAfter: updatedBalance.quantity,
        reference: params.reference,
        note: params.note,
        createdByUserId: actorUserId,
        transferGroupId: null,
        idempotencyKey: params.idempotencyKey ?? null,
      });

      await recordAuditLog(tx, {
        organizationId,
        actorUserId,
        action: params.auditAction,
        entityType: "StockMovement",
        entityId: movement.id,
        metadata: {
          productId: params.productId,
          warehouseId: params.warehouseId,
          type: params.type,
          direction: params.direction,
          quantity: formatDecimal(params.quantity),
          balanceAfter: formatDecimal(updatedBalance.quantity),
          reference: params.reference,
          idempotencyKey: params.idempotencyKey ?? null,
        },
      });

      return {
        replayed: false,
        balance: formatBalanceDto(updatedBalance),
        movement: formatMovementDto(movement),
      };
    });
  } catch (error) {
    if (params.idempotencyKey && isIdempotencyUniqueViolation(error)) {
      const committed = await runner.findMovementsByIdempotencyKey(
        organizationId,
        params.idempotencyKey,
      );
      if (committed.length > 0) {
        return resolveIdempotencyReplayOrConflict(
          committed,
          fingerprint,
          () =>
            runner.findBalance(
              organizationId,
              params.productId,
              params.warehouseId,
            ),
        );
      }
    }
    throw error;
  }
}

export async function stockInWithRunner(
  runner: InventoryRunner,
  organizationId: string,
  actorUserId: string,
  input: StockInInput,
): Promise<InventoryMutationResult> {
  const quantity = parsePositiveQuantity(input.quantity);
  const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);

  return executeSingleMovementMutation(runner, organizationId, actorUserId, {
    productId: input.productId.trim(),
    warehouseId: input.warehouseId.trim(),
    type: input.type ?? "INBOUND",
    direction: "IN",
    quantity,
    reference: normalizeOptionalText(input.reference),
    note: normalizeOptionalText(input.note),
    idempotencyKey,
    auditAction: "inventory.stock_in",
  });
}

export async function stockOutWithRunner(
  runner: InventoryRunner,
  organizationId: string,
  actorUserId: string,
  input: StockOutInput,
): Promise<InventoryMutationResult> {
  const quantity = parsePositiveQuantity(input.quantity);
  const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);

  return executeSingleMovementMutation(runner, organizationId, actorUserId, {
    productId: input.productId.trim(),
    warehouseId: input.warehouseId.trim(),
    type: "OUTBOUND",
    direction: "OUT",
    quantity,
    reference: normalizeOptionalText(input.reference),
    note: normalizeOptionalText(input.note),
    idempotencyKey,
    auditAction: "inventory.stock_out",
  });
}

export async function adjustStockWithRunner(
  runner: InventoryRunner,
  organizationId: string,
  actorUserId: string,
  input: StockAdjustmentInput,
): Promise<InventoryMutationResult> {
  const quantity = parsePositiveQuantity(input.quantity);
  const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);
  const note = normalizeOptionalText(input.note);
  if (!note) {
    throw new ConflictError("Adjustment note or reason is required.");
  }

  return executeSingleMovementMutation(runner, organizationId, actorUserId, {
    productId: input.productId.trim(),
    warehouseId: input.warehouseId.trim(),
    type: "ADJUSTMENT",
    direction: input.direction,
    quantity,
    reference: normalizeOptionalText(input.reference),
    note,
    idempotencyKey,
    auditAction: "inventory.adjusted",
  });
}

export async function reserveStockWithRunner(
  runner: InventoryRunner,
  organizationId: string,
  actorUserId: string,
  input: ReservationInput,
): Promise<ReservationMutationResult> {
  const quantity = parsePositiveQuantity(input.quantity);
  const productId = input.productId.trim();
  const warehouseId = input.warehouseId.trim();
  const reference = normalizeOptionalText(input.reference);
  const note = normalizeOptionalText(input.note);

  return runner.runTransaction(async (tx) => {
    await assertActiveProductInOrg(tx, organizationId, productId);
    await assertActiveWarehouseInOrg(tx, organizationId, warehouseId);

    const locked = await tx.lockExistingBalance(
      organizationId,
      productId,
      warehouseId,
    );
    if (!locked) {
      throw new ConflictError(
        "Insufficient available stock to reserve for this product and warehouse.",
      );
    }

    const available = locked.quantity.minus(locked.reservedQuantity);
    if (available.lt(quantity)) {
      throw new ConflictError(
        "Reserved quantity cannot exceed available physical stock.",
      );
    }

    const nextReserved = locked.reservedQuantity.plus(quantity);
    const updated = await tx.updateBalance(organizationId, productId, warehouseId, {
      reservedQuantity: nextReserved,
    });

    await recordAuditLog(tx, {
      organizationId,
      actorUserId,
      action: "inventory.reserved",
      entityType: "InventoryBalance",
      entityId: `${productId}:${warehouseId}`,
      metadata: {
        productId,
        warehouseId,
        reservedDelta: formatDecimal(quantity),
        reservedAfter: formatDecimal(updated.reservedQuantity),
        quantity: formatDecimal(updated.quantity),
        reference,
        note,
      },
    });

    return { balance: formatBalanceDto(updated) };
  });
}

export async function releaseReservedStockWithRunner(
  runner: InventoryRunner,
  organizationId: string,
  actorUserId: string,
  input: ReservationInput,
): Promise<ReservationMutationResult> {
  const quantity = parsePositiveQuantity(input.quantity);
  const productId = input.productId.trim();
  const warehouseId = input.warehouseId.trim();
  const reference = normalizeOptionalText(input.reference);
  const note = normalizeOptionalText(input.note);

  return runner.runTransaction(async (tx) => {
    const product = await tx.findProduct(organizationId, productId);
    if (!product) {
      throw new NotFoundError("Product not found in this organization.");
    }
    const warehouse = await tx.findWarehouse(organizationId, warehouseId);
    if (!warehouse) {
      throw new NotFoundError("Warehouse not found in this organization.");
    }

    const locked = await tx.lockExistingBalance(
      organizationId,
      productId,
      warehouseId,
    );
    if (!locked || locked.reservedQuantity.lt(quantity)) {
      throw new ConflictError(
        "Cannot release more stock than is currently reserved.",
      );
    }

    const nextReserved = locked.reservedQuantity.minus(quantity);
    const updated = await tx.updateBalance(organizationId, productId, warehouseId, {
      reservedQuantity: nextReserved,
    });

    await recordAuditLog(tx, {
      organizationId,
      actorUserId,
      action: "inventory.reservation_released",
      entityType: "InventoryBalance",
      entityId: `${productId}:${warehouseId}`,
      metadata: {
        productId,
        warehouseId,
        releasedDelta: formatDecimal(quantity),
        reservedAfter: formatDecimal(updated.reservedQuantity),
        quantity: formatDecimal(updated.quantity),
        reference,
        note,
      },
    });

    return { balance: formatBalanceDto(updated) };
  });
}

export interface InventoryBalanceReadRow extends LockedBalanceRow {
  product: { id: string; sku: string; name: string; status: string };
  warehouse: { id: string; code: string; name: string; isActive: boolean };
}

export interface InventoryBalanceReadRepository {
  findMany(args: {
    where: Record<string, unknown>;
    orderBy: [{ updatedAt: "desc" }];
    skip: number;
    take: number;
    include: {
      product: { select: { id: true; sku: true; name: true; status: true } };
      warehouse: { select: { id: true; code: true; name: true; isActive: true } };
    };
  }): Promise<InventoryBalanceReadRow[]>;
  count(args: { where: Record<string, unknown> }): Promise<number>;
  findUnique(args: {
    where: {
      organizationId_productId_warehouseId: {
        organizationId: string;
        productId: string;
        warehouseId: string;
      };
    };
    include: {
      product: { select: { id: true; sku: true; name: true; status: true } };
      warehouse: { select: { id: true; code: true; name: true; isActive: true } };
    };
  }): Promise<InventoryBalanceReadRow | null>;
}

export interface StockMovementReadRow extends StoredStockMovementRow {
  product: { id: string; sku: string; name: string };
  warehouse: { id: string; code: string; name: string };
  createdBy: { id: string; name: string | null; email: string } | null;
}

export interface StockMovementReadRepository {
  findMany(args: {
    where: Record<string, unknown>;
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }];
    skip: number;
    take: number;
    include: {
      product: { select: { id: true; sku: true; name: true } };
      warehouse: { select: { id: true; code: true; name: true } };
      createdBy: { select: { id: true; name: true; email: true } };
    };
  }): Promise<StockMovementReadRow[]>;
  count(args: { where: Record<string, unknown> }): Promise<number>;
}

export async function listInventoryBalancesWithRepo(
  repo: InventoryBalanceReadRepository,
  organizationId: string,
  query: InventoryBalanceListQuery,
): Promise<PaginatedResult<InventoryBalanceDto>> {
  const search = query.search?.trim();

  const where = {
    organizationId,
    ...(query.productId ? { productId: query.productId.trim() } : {}),
    ...(query.warehouseId ? { warehouseId: query.warehouseId.trim() } : {}),
    ...(query.inStockOnly ? { quantity: { gt: 0 } } : {}),
    ...(search
      ? {
          OR: [
            { product: { sku: { contains: search, mode: "insensitive" as const } } },
            { product: { name: { contains: search, mode: "insensitive" as const } } },
            { warehouse: { code: { contains: search, mode: "insensitive" as const } } },
            { warehouse: { name: { contains: search, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    repo.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: query.skip,
      take: query.take,
      include: {
        product: { select: { id: true, sku: true, name: true, status: true } },
        warehouse: { select: { id: true, code: true, name: true, isActive: true } },
      },
    }),
    repo.count({ where }),
  ]);

  return createPaginatedResult(
    rows.map((row) => formatBalanceDto(row)),
    total,
    query,
  );
}

export async function getInventoryBalanceWithRepo(
  deps: {
    balanceRepo: InventoryBalanceReadRepository;
    findProduct: (
      organizationId: string,
      productId: string,
    ) => Promise<InventoryProductEntity | null>;
    findWarehouse: (
      organizationId: string,
      warehouseId: string,
    ) => Promise<InventoryWarehouseEntity | null>;
  },
  organizationId: string,
  productId: string,
  warehouseId: string,
): Promise<InventoryBalanceDto> {
  const cleanProductId = productId.trim();
  const cleanWarehouseId = warehouseId.trim();

  const [product, warehouse] = await Promise.all([
    deps.findProduct(organizationId, cleanProductId),
    deps.findWarehouse(organizationId, cleanWarehouseId),
  ]);

  if (!product) {
    throw new NotFoundError("Product not found in this organization.");
  }
  if (!warehouse) {
    throw new NotFoundError("Warehouse not found in this organization.");
  }

  const row = await deps.balanceRepo.findUnique({
    where: {
      organizationId_productId_warehouseId: {
        organizationId,
        productId: cleanProductId,
        warehouseId: cleanWarehouseId,
      },
    },
    include: {
      product: { select: { id: true, sku: true, name: true, status: true } },
      warehouse: { select: { id: true, code: true, name: true, isActive: true } },
    },
  });

  if (!row) {
    return formatBalanceDto({
      organizationId,
      productId: product.id,
      warehouseId: warehouse.id,
      quantity: new Decimal(0),
      reservedQuantity: new Decimal(0),
      updatedAt: new Date(0),
      product: {
        id: product.id,
        sku: product.sku,
        name: product.name,
        status: product.status,
      },
      warehouse: {
        id: warehouse.id,
        code: warehouse.code,
        name: warehouse.name,
        isActive: warehouse.isActive,
      },
    });
  }

  return formatBalanceDto(row);
}

export async function listStockMovementsWithRepo(
  repo: StockMovementReadRepository,
  organizationId: string,
  query: StockMovementListQuery,
): Promise<PaginatedResult<StockMovementDto>> {
  const where = {
    organizationId,
    ...(query.productId ? { productId: query.productId.trim() } : {}),
    ...(query.warehouseId ? { warehouseId: query.warehouseId.trim() } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(query.direction ? { direction: query.direction } : {}),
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

export async function listInventoryBalances(
  organizationId: string,
  query: InventoryBalanceListQuery,
): Promise<PaginatedResult<InventoryBalanceDto>> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return listInventoryBalancesWithRepo(
    prisma.inventoryBalance as unknown as InventoryBalanceReadRepository,
    organizationId,
    query,
  );
}

export async function getInventoryBalance(
  organizationId: string,
  productId: string,
  warehouseId: string,
): Promise<InventoryBalanceDto> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return getInventoryBalanceWithRepo(
    {
      balanceRepo:
        prisma.inventoryBalance as unknown as InventoryBalanceReadRepository,
      findProduct: (orgId, id) =>
        prisma.product.findFirst({
          where: { id, organizationId: orgId },
          select: {
            id: true,
            organizationId: true,
            sku: true,
            name: true,
            status: true,
          },
        }),
      findWarehouse: (orgId, id) =>
        prisma.warehouse.findFirst({
          where: { id, organizationId: orgId },
          select: {
            id: true,
            organizationId: true,
            code: true,
            name: true,
            isActive: true,
          },
        }),
    },
    organizationId,
    productId,
    warehouseId,
  );
}

export async function listStockMovements(
  organizationId: string,
  query: StockMovementListQuery,
): Promise<PaginatedResult<StockMovementDto>> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return listStockMovementsWithRepo(
    prisma.stockMovement as unknown as StockMovementReadRepository,
    organizationId,
    query,
  );
}

export async function stockIn(
  organizationId: string,
  actorUserId: string,
  input: StockInInput,
): Promise<InventoryMutationResult> {
  const runner = await createPrismaInventoryRunner();
  return stockInWithRunner(runner, organizationId, actorUserId, input);
}

export async function stockOut(
  organizationId: string,
  actorUserId: string,
  input: StockOutInput,
): Promise<InventoryMutationResult> {
  const runner = await createPrismaInventoryRunner();
  return stockOutWithRunner(runner, organizationId, actorUserId, input);
}

export async function adjustStock(
  organizationId: string,
  actorUserId: string,
  input: StockAdjustmentInput,
): Promise<InventoryMutationResult> {
  const runner = await createPrismaInventoryRunner();
  return adjustStockWithRunner(runner, organizationId, actorUserId, input);
}

export async function reserveStock(
  organizationId: string,
  actorUserId: string,
  input: ReservationInput,
): Promise<ReservationMutationResult> {
  const runner = await createPrismaInventoryRunner();
  return reserveStockWithRunner(runner, organizationId, actorUserId, input);
}

export async function releaseReservedStock(
  organizationId: string,
  actorUserId: string,
  input: ReservationInput,
): Promise<ReservationMutationResult> {
  const runner = await createPrismaInventoryRunner();
  return releaseReservedStockWithRunner(runner, organizationId, actorUserId, input);
}

export async function listInventoryBalancesForTenant(
  tenant: TenantContext,
  query: InventoryBalanceListQuery,
): Promise<PaginatedResult<InventoryBalanceDto>> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_READ);
  return listInventoryBalances(tenant.organization.id, query);
}

export async function getInventoryBalanceForTenant(
  tenant: TenantContext,
  productId: string,
  warehouseId: string,
): Promise<InventoryBalanceDto> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_READ);
  return getInventoryBalance(tenant.organization.id, productId, warehouseId);
}

export async function listStockMovementsForTenant(
  tenant: TenantContext,
  query: StockMovementListQuery,
): Promise<PaginatedResult<StockMovementDto>> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_READ);
  return listStockMovements(tenant.organization.id, query);
}

export async function stockInForTenant(
  tenant: TenantContext,
  input: StockInInput,
): Promise<InventoryMutationResult> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_ADJUST);
  return stockIn(tenant.organization.id, tenant.user.id, input);
}

export async function stockOutForTenant(
  tenant: TenantContext,
  input: StockOutInput,
): Promise<InventoryMutationResult> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_ADJUST);
  return stockOut(tenant.organization.id, tenant.user.id, input);
}

export async function adjustStockForTenant(
  tenant: TenantContext,
  input: StockAdjustmentInput,
): Promise<InventoryMutationResult> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_ADJUST);
  return adjustStock(tenant.organization.id, tenant.user.id, input);
}

export async function reserveStockForTenant(
  tenant: TenantContext,
  input: ReservationInput,
): Promise<ReservationMutationResult> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_ADJUST);
  return reserveStock(tenant.organization.id, tenant.user.id, input);
}

export async function releaseReservedStockForTenant(
  tenant: TenantContext,
  input: ReservationInput,
): Promise<ReservationMutationResult> {
  assertPermission(tenant, PERMISSIONS.INVENTORY_ADJUST);
  return releaseReservedStock(tenant.organization.id, tenant.user.id, input);
}
