import type { PaginatedResult, PaginationParams } from "../../../types/api.ts";
import { ConflictError, NotFoundError } from "../../shared/errors/app-error.ts";
import { runInTransaction } from "../../shared/transactions/index.ts";
import { createPaginatedResult } from "../../shared/utils/pagination.ts";
import { recordAuditLog, type AuditLogWriter } from "../audit/audit.service.ts";

export interface WarehouseRecord {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count?: {
    balances: number;
    movements: number;
  };
}

export interface WarehouseListQuery extends PaginationParams {
  isActive?: boolean;
  search?: string;
}

export interface CreateWarehouseInput {
  code: string;
  name: string;
  isActive?: boolean;
}

export interface UpdateWarehouseInput {
  code?: string;
  name?: string;
  isActive?: boolean;
}

export interface WarehouseTx extends AuditLogWriter {
  warehouse: {
    findFirst(args: {
      where: {
        id?: string;
        organizationId: string;
        code?: string;
        NOT?: { id: string };
      };
    }): Promise<WarehouseRecord | null>;
    create(args: {
      data: {
        organizationId: string;
        code: string;
        name: string;
        isActive: boolean;
      };
    }): Promise<WarehouseRecord>;
    update(args: {
      where: { id: string };
      data: {
        code?: string;
        name?: string;
        isActive?: boolean;
      };
    }): Promise<WarehouseRecord>;
    delete(args: { where: { id: string } }): Promise<unknown>;
  };
  inventoryBalance: {
    count(args: {
      where: { organizationId: string; warehouseId: string };
    }): Promise<number>;
  };
  stockMovement: {
    count(args: {
      where: { organizationId: string; warehouseId: string };
    }): Promise<number>;
  };
}

export async function createWarehouseWithTx(
  tx: WarehouseTx,
  organizationId: string,
  actorUserId: string,
  input: CreateWarehouseInput,
): Promise<WarehouseRecord> {
  const code = input.code.trim();
  const name = input.name.trim();
  const isActive = input.isActive ?? true;

  const duplicate = await tx.warehouse.findFirst({
    where: { organizationId, code },
  });
  if (duplicate) {
    throw new ConflictError("A warehouse with this code already exists.", [
      { field: "code", message: "Warehouse code must be unique within the organization.", code: "UNIQUE_VIOLATION" },
    ]);
  }

  const created = await tx.warehouse.create({
    data: {
      organizationId,
      code,
      name,
      isActive,
    },
  });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "warehouse.created",
    entityType: "Warehouse",
    entityId: created.id,
    metadata: {
      code: created.code,
      name: created.name,
      isActive: created.isActive,
    },
  });

  return created;
}

export async function updateWarehouseWithTx(
  tx: WarehouseTx,
  organizationId: string,
  actorUserId: string,
  warehouseId: string,
  input: UpdateWarehouseInput,
): Promise<WarehouseRecord> {
  const existing = await tx.warehouse.findFirst({
    where: { id: warehouseId, organizationId },
  });
  if (!existing) {
    throw new NotFoundError("Warehouse not found in this organization.");
  }

  const updateData: {
    code?: string;
    name?: string;
    isActive?: boolean;
  } = {};

  if (input.code !== undefined) {
    const nextCode = input.code.trim();
    const duplicate = await tx.warehouse.findFirst({
      where: {
        organizationId,
        code: nextCode,
        NOT: { id: warehouseId },
      },
    });
    if (duplicate) {
      throw new ConflictError("A warehouse with this code already exists.", [
        { field: "code", message: "Warehouse code must be unique within the organization.", code: "UNIQUE_VIOLATION" },
      ]);
    }
    updateData.code = nextCode;
  }

  if (input.name !== undefined) {
    updateData.name = input.name.trim();
  }

  if (input.isActive !== undefined) {
    updateData.isActive = input.isActive;
  }

  const updated = await tx.warehouse.update({
    where: { id: warehouseId },
    data: updateData,
  });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "warehouse.updated",
    entityType: "Warehouse",
    entityId: warehouseId,
    metadata: {
      changedFields: Object.keys(updateData),
      code: updated.code,
      isActive: updated.isActive,
    },
  });

  return updated;
}

export async function deleteWarehouseWithTx(
  tx: WarehouseTx,
  organizationId: string,
  actorUserId: string,
  warehouseId: string,
): Promise<void> {
  const existing = await tx.warehouse.findFirst({
    where: { id: warehouseId, organizationId },
  });
  if (!existing) {
    throw new NotFoundError("Warehouse not found in this organization.");
  }

  const [balanceCount, movementCount] = await Promise.all([
    tx.inventoryBalance.count({ where: { organizationId, warehouseId } }),
    tx.stockMovement.count({ where: { organizationId, warehouseId } }),
  ]);

  if (balanceCount > 0 || movementCount > 0) {
    throw new ConflictError(
      "Cannot delete a warehouse referenced by existing inventory balances or stock movements. Deactivate it instead.",
    );
  }

  await tx.warehouse.delete({ where: { id: warehouseId } });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "warehouse.deleted",
    entityType: "Warehouse",
    entityId: warehouseId,
    metadata: { code: existing.code, name: existing.name },
  });
}

export interface WarehouseListRepository {
  findMany(args: {
    where: Record<string, unknown>;
    orderBy: [{ name: "asc" }, { createdAt: "desc" }];
    skip: number;
    take: number;
    include: { _count: { select: { balances: true; movements: true } } };
  }): Promise<WarehouseRecord[]>;
  count(args: { where: Record<string, unknown> }): Promise<number>;
}

export async function listWarehousesWithRepo(
  repo: WarehouseListRepository,
  organizationId: string,
  query: WarehouseListQuery,
): Promise<PaginatedResult<WarehouseRecord>> {
  const search = query.search?.trim();

  const where = {
    organizationId,
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(search
      ? {
          OR: [
            { code: { contains: search, mode: "insensitive" as const } },
            { name: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    repo.findMany({
      where,
      orderBy: [{ name: "asc" }, { createdAt: "desc" }],
      skip: query.skip,
      take: query.take,
      include: {
        _count: {
          select: { balances: true, movements: true },
        },
      },
    }),
    repo.count({ where }),
  ]);

  return createPaginatedResult(items, total, query);
}

export async function listWarehouses(
  organizationId: string,
  query: WarehouseListQuery,
): Promise<PaginatedResult<WarehouseRecord>> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return listWarehousesWithRepo(prisma.warehouse, organizationId, query);
}

export async function getWarehouse(
  organizationId: string,
  warehouseId: string,
): Promise<WarehouseRecord> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  const warehouse = await prisma.warehouse.findFirst({
    where: { id: warehouseId, organizationId },
    include: {
      _count: {
        select: { balances: true, movements: true },
      },
    },
  });

  if (!warehouse) {
    throw new NotFoundError("Warehouse not found in this organization.");
  }

  return warehouse;
}

export async function createWarehouse(
  organizationId: string,
  actorUserId: string,
  input: CreateWarehouseInput,
): Promise<WarehouseRecord> {
  const created = await runInTransaction((tx) =>
    createWarehouseWithTx(
      tx as unknown as WarehouseTx,
      organizationId,
      actorUserId,
      input,
    ),
  );
  return getWarehouse(organizationId, created.id);
}

export async function updateWarehouse(
  organizationId: string,
  actorUserId: string,
  warehouseId: string,
  input: UpdateWarehouseInput,
): Promise<WarehouseRecord> {
  await runInTransaction((tx) =>
    updateWarehouseWithTx(
      tx as unknown as WarehouseTx,
      organizationId,
      actorUserId,
      warehouseId,
      input,
    ),
  );
  return getWarehouse(organizationId, warehouseId);
}

export async function deleteWarehouse(
  organizationId: string,
  actorUserId: string,
  warehouseId: string,
): Promise<void> {
  await runInTransaction((tx) =>
    deleteWarehouseWithTx(
      tx as unknown as WarehouseTx,
      organizationId,
      actorUserId,
      warehouseId,
    ),
  );
}
