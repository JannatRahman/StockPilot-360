import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { PaginatedResult, PaginationParams } from "../../../types/api.ts";
import type { TenantContext } from "../../../types/auth.ts";
import { assertPermission } from "../../middleware/authorize.ts";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../../shared/errors/app-error.ts";
import { runInTransaction } from "../../shared/transactions/index.ts";
import { createPaginatedResult } from "../../shared/utils/pagination.ts";
import { recordAuditLog, type AuditLogWriter } from "../audit/audit.service.ts";

export interface SupplierRecord {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count?: {
    purchaseOrders: number;
  };
}

export interface SupplierListQuery extends PaginationParams {
  isActive?: boolean;
  search?: string;
}

export interface CreateSupplierInput {
  code: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  isActive?: boolean;
}

export interface UpdateSupplierInput {
  code?: string;
  name?: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  isActive?: boolean;
}

export interface SupplierTx extends AuditLogWriter {
  supplier: {
    findFirst(args: {
      where: {
        id?: string;
        organizationId: string;
        code?: string;
        NOT?: { id: string };
      };
    }): Promise<SupplierRecord | null>;
    create(args: {
      data: {
        organizationId: string;
        code: string;
        name: string;
        email: string | null;
        phone: string | null;
        address: string | null;
        isActive: boolean;
      };
    }): Promise<SupplierRecord>;
    update(args: {
      where: { id: string };
      data: {
        code?: string;
        name?: string;
        email?: string | null;
        phone?: string | null;
        address?: string | null;
        isActive?: boolean;
      };
    }): Promise<SupplierRecord>;
    delete(args: { where: { id: string } }): Promise<unknown>;
  };
  purchaseOrder: {
    count(args: {
      where: { organizationId: string; supplierId: string };
    }): Promise<number>;
  };
}

export interface SupplierListRepository {
  findMany(args: {
    where: Record<string, unknown>;
    orderBy: [{ name: "asc" }, { createdAt: "desc" }];
    skip: number;
    take: number;
    include: { _count: { select: { purchaseOrders: true } } };
  }): Promise<SupplierRecord[]>;
  count(args: { where: Record<string, unknown> }): Promise<number>;
  findFirst(args: {
    where: { id: string; organizationId: string };
    include: { _count: { select: { purchaseOrders: true } } };
  }): Promise<SupplierRecord | null>;
}

function normalizeOptionalText(value?: string | null): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeOptionalEmail(value?: string | null): string | null {
  const normalized = normalizeOptionalText(value);
  return normalized ? normalized.toLowerCase() : null;
}

function isSupplierCodeUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const candidate = error as { code?: unknown; meta?: { target?: unknown } };
  if (candidate.code !== "P2002") {
    return false;
  }
  const target = candidate.meta?.target;
  if (Array.isArray(target)) {
    return target.includes("code");
  }
  return true;
}

export async function createSupplierWithTx(
  tx: SupplierTx,
  organizationId: string,
  actorUserId: string,
  input: CreateSupplierInput,
): Promise<SupplierRecord> {
  const code = input.code.trim();
  const name = input.name.trim();
  const email = normalizeOptionalEmail(input.email);
  const phone = normalizeOptionalText(input.phone);
  const address = normalizeOptionalText(input.address);
  const isActive = input.isActive ?? true;

  const duplicate = await tx.supplier.findFirst({
    where: { organizationId, code },
  });
  if (duplicate) {
    throw new ConflictError("A supplier with this code already exists.", [
      {
        field: "code",
        message: "Supplier code must be unique within the organization.",
        code: "UNIQUE_VIOLATION",
      },
    ]);
  }

  let created: SupplierRecord;
  try {
    created = await tx.supplier.create({
      data: {
        organizationId,
        code,
        name,
        email,
        phone,
        address,
        isActive,
      },
    });
  } catch (error) {
    if (isSupplierCodeUniqueViolation(error)) {
      throw new ConflictError("A supplier with this code already exists.", [
        {
          field: "code",
          message: "Supplier code must be unique within the organization.",
          code: "UNIQUE_VIOLATION",
        },
      ]);
    }
    throw error;
  }

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "supplier.created",
    entityType: "Supplier",
    entityId: created.id,
    metadata: {
      code: created.code,
      name: created.name,
      email: created.email,
      isActive: created.isActive,
    },
  });

  return created;
}

export async function updateSupplierWithTx(
  tx: SupplierTx,
  organizationId: string,
  actorUserId: string,
  supplierId: string,
  input: UpdateSupplierInput,
): Promise<SupplierRecord> {
  const existing = await tx.supplier.findFirst({
    where: { id: supplierId, organizationId },
  });
  if (!existing) {
    throw new NotFoundError("Supplier not found in this organization.");
  }

  const updateData: {
    code?: string;
    name?: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    isActive?: boolean;
  } = {};

  if (input.code !== undefined) {
    const nextCode = input.code.trim();
    const duplicate = await tx.supplier.findFirst({
      where: {
        organizationId,
        code: nextCode,
        NOT: { id: supplierId },
      },
    });
    if (duplicate) {
      throw new ConflictError("A supplier with this code already exists.", [
        {
          field: "code",
          message: "Supplier code must be unique within the organization.",
          code: "UNIQUE_VIOLATION",
        },
      ]);
    }
    updateData.code = nextCode;
  }

  if (input.name !== undefined) {
    updateData.name = input.name.trim();
  }
  if (input.email !== undefined) {
    updateData.email = normalizeOptionalEmail(input.email);
  }
  if (input.phone !== undefined) {
    updateData.phone = normalizeOptionalText(input.phone);
  }
  if (input.address !== undefined) {
    updateData.address = normalizeOptionalText(input.address);
  }
  if (input.isActive !== undefined) {
    updateData.isActive = input.isActive;
  }

  if (Object.keys(updateData).length === 0) {
    throw new BadRequestError("At least one field must be provided to update.");
  }

  let updated: SupplierRecord;
  try {
    updated = await tx.supplier.update({
      where: { id: supplierId },
      data: updateData,
    });
  } catch (error) {
    if (isSupplierCodeUniqueViolation(error)) {
      throw new ConflictError("A supplier with this code already exists.", [
        {
          field: "code",
          message: "Supplier code must be unique within the organization.",
          code: "UNIQUE_VIOLATION",
        },
      ]);
    }
    throw error;
  }

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "supplier.updated",
    entityType: "Supplier",
    entityId: supplierId,
    metadata: {
      changedFields: Object.keys(updateData),
      code: updated.code,
      isActive: updated.isActive,
    },
  });

  return updated;
}

export async function setSupplierActiveWithTx(
  tx: SupplierTx,
  organizationId: string,
  actorUserId: string,
  supplierId: string,
  isActive: boolean,
): Promise<SupplierRecord> {
  return updateSupplierWithTx(tx, organizationId, actorUserId, supplierId, {
    isActive,
  });
}

export async function deleteSupplierWithTx(
  tx: SupplierTx,
  organizationId: string,
  actorUserId: string,
  supplierId: string,
): Promise<void> {
  const existing = await tx.supplier.findFirst({
    where: { id: supplierId, organizationId },
  });
  if (!existing) {
    throw new NotFoundError("Supplier not found in this organization.");
  }

  const purchaseOrderCount = await tx.purchaseOrder.count({
    where: { organizationId, supplierId },
  });
  if (purchaseOrderCount > 0) {
    throw new ConflictError(
      "Cannot delete a supplier referenced by existing purchase orders. Deactivate it instead.",
    );
  }

  await tx.supplier.delete({ where: { id: supplierId } });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "supplier.deleted",
    entityType: "Supplier",
    entityId: supplierId,
    metadata: {
      code: existing.code,
      name: existing.name,
    },
  });
}

export async function listSuppliersWithRepo(
  repo: SupplierListRepository,
  organizationId: string,
  query: SupplierListQuery,
): Promise<PaginatedResult<SupplierRecord>> {
  const search = query.search?.trim();

  const where = {
    organizationId,
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(search
      ? {
          OR: [
            { code: { contains: search, mode: "insensitive" as const } },
            { name: { contains: search, mode: "insensitive" as const } },
            { email: { contains: search, mode: "insensitive" as const } },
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
      include: { _count: { select: { purchaseOrders: true } } },
    }),
    repo.count({ where }),
  ]);

  return createPaginatedResult(items, total, query);
}

export async function getSupplierWithRepo(
  repo: SupplierListRepository,
  organizationId: string,
  supplierId: string,
): Promise<SupplierRecord> {
  const trimmedId = supplierId.trim();
  if (!trimmedId) {
    throw new NotFoundError("Supplier not found in this organization.");
  }

  const supplier = await repo.findFirst({
    where: { id: trimmedId, organizationId },
    include: { _count: { select: { purchaseOrders: true } } },
  });

  if (!supplier) {
    throw new NotFoundError("Supplier not found in this organization.");
  }

  return supplier;
}

async function getPrismaSupplierRepo(): Promise<SupplierListRepository> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return prisma.supplier as unknown as SupplierListRepository;
}

export async function createSupplier(
  organizationId: string,
  actorUserId: string,
  input: CreateSupplierInput,
): Promise<SupplierRecord> {
  return runInTransaction((tx) =>
    createSupplierWithTx(
      tx as unknown as SupplierTx,
      organizationId,
      actorUserId,
      input,
    ),
  );
}

export async function updateSupplier(
  organizationId: string,
  actorUserId: string,
  supplierId: string,
  input: UpdateSupplierInput,
): Promise<SupplierRecord> {
  return runInTransaction((tx) =>
    updateSupplierWithTx(
      tx as unknown as SupplierTx,
      organizationId,
      actorUserId,
      supplierId,
      input,
    ),
  );
}

export async function deleteSupplier(
  organizationId: string,
  actorUserId: string,
  supplierId: string,
): Promise<void> {
  return runInTransaction((tx) =>
    deleteSupplierWithTx(
      tx as unknown as SupplierTx,
      organizationId,
      actorUserId,
      supplierId,
    ),
  );
}

export async function listSuppliers(
  organizationId: string,
  query: SupplierListQuery,
): Promise<PaginatedResult<SupplierRecord>> {
  const repo = await getPrismaSupplierRepo();
  return listSuppliersWithRepo(repo, organizationId, query);
}

export async function getSupplier(
  organizationId: string,
  supplierId: string,
): Promise<SupplierRecord> {
  const repo = await getPrismaSupplierRepo();
  return getSupplierWithRepo(repo, organizationId, supplierId);
}

export async function listSuppliersForTenant(
  tenant: TenantContext,
  query: SupplierListQuery,
): Promise<PaginatedResult<SupplierRecord>> {
  assertPermission(tenant, PERMISSIONS.PROCUREMENT_READ);
  return listSuppliers(tenant.organization.id, query);
}

export async function getSupplierForTenant(
  tenant: TenantContext,
  supplierId: string,
): Promise<SupplierRecord> {
  assertPermission(tenant, PERMISSIONS.PROCUREMENT_READ);
  return getSupplier(tenant.organization.id, supplierId);
}

export async function createSupplierForTenant(
  tenant: TenantContext,
  input: CreateSupplierInput,
): Promise<SupplierRecord> {
  assertPermission(tenant, PERMISSIONS.PROCUREMENT_WRITE);
  return createSupplier(tenant.organization.id, tenant.user.id, input);
}

export async function updateSupplierForTenant(
  tenant: TenantContext,
  supplierId: string,
  input: UpdateSupplierInput,
): Promise<SupplierRecord> {
  assertPermission(tenant, PERMISSIONS.PROCUREMENT_WRITE);
  return updateSupplier(
    tenant.organization.id,
    tenant.user.id,
    supplierId,
    input,
  );
}

export async function deleteSupplierForTenant(
  tenant: TenantContext,
  supplierId: string,
): Promise<void> {
  assertPermission(tenant, PERMISSIONS.PROCUREMENT_WRITE);
  return deleteSupplier(tenant.organization.id, tenant.user.id, supplierId);
}
