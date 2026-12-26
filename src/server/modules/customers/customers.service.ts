import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { PaginatedResult, PaginationParams } from "../../../types/api.ts";
import type { TenantContext } from "../../../types/auth.ts";
import { assertPermission } from "../../middleware/authorize.ts";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors/app-error.ts";
import { runInTransaction } from "../../shared/transactions/index.ts";
import { createPaginatedResult } from "../../shared/utils/pagination.ts";
import { recordAuditLog, type AuditLogWriter } from "../audit/audit.service.ts";

export interface CustomerRecord {
  id: string;
  organizationId: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count?: { salesOrders: number };
}

export interface CustomerListQuery extends PaginationParams {
  search?: string;
  isActive?: boolean;
}

export interface CreateCustomerInput {
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  isActive?: boolean;
}

export interface UpdateCustomerInput {
  name?: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  isActive?: boolean;
}

export interface CustomerTx extends AuditLogWriter {
  customer: {
    findFirst(args: {
      where: { id?: string; organizationId: string };
    }): Promise<CustomerRecord | null>;
    create(args: {
      data: {
        organizationId: string;
        name: string;
        email: string | null;
        phone: string | null;
        address: string | null;
        isActive: boolean;
      };
    }): Promise<CustomerRecord>;
    update(args: {
      where: { id: string };
      data: {
        name?: string;
        email?: string | null;
        phone?: string | null;
        address?: string | null;
        isActive?: boolean;
      };
    }): Promise<CustomerRecord>;
    delete(args: { where: { id: string } }): Promise<unknown>;
  };
  salesOrder: {
    count(args: { where: { organizationId: string; customerId: string } }): Promise<number>;
  };
}

export interface CustomerListRepository {
  findMany(args: {
    where: Record<string, unknown>;
    orderBy: [{ name: "asc" }, { createdAt: "desc" }];
    skip: number;
    take: number;
    include: { _count: { select: { salesOrders: true } } };
  }): Promise<CustomerRecord[]>;
  count(args: { where: Record<string, unknown> }): Promise<number>;
  findFirst(args: {
    where: { id: string; organizationId: string };
    include: { _count: { select: { salesOrders: true } } };
  }): Promise<CustomerRecord | null>;
}

function normalizeOptionalText(value?: string | null): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeOptionalEmail(value?: string | null): string | null {
  return normalizeOptionalText(value)?.toLowerCase() ?? null;
}

function normalizeName(value: string): string {
  const name = value.trim();
  if (!name) {
    throw new ValidationError("Invalid customer name.", [
      { field: "name", message: "Customer name cannot be blank.", code: "INVALID_NAME" },
    ]);
  }
  return name;
}

function isForeignKeyViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "P2003"
  );
}

export async function createCustomerWithTx(
  tx: CustomerTx,
  organizationId: string,
  actorUserId: string,
  input: CreateCustomerInput,
): Promise<CustomerRecord> {
  const created = await tx.customer.create({
    data: {
      organizationId,
      name: normalizeName(input.name),
      email: normalizeOptionalEmail(input.email),
      phone: normalizeOptionalText(input.phone),
      address: normalizeOptionalText(input.address),
      isActive: input.isActive ?? true,
    },
  });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "customer.created",
    entityType: "Customer",
    entityId: created.id,
  });

  return created;
}

export async function updateCustomerWithTx(
  tx: CustomerTx,
  organizationId: string,
  actorUserId: string,
  customerId: string,
  input: UpdateCustomerInput,
): Promise<CustomerRecord> {
  const existing = await tx.customer.findFirst({
    where: { id: customerId.trim(), organizationId },
  });
  if (!existing) throw new NotFoundError("Customer not found in this organization.");

  const data: {
    name?: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    isActive?: boolean;
  } = {};
  if (input.name !== undefined) data.name = normalizeName(input.name);
  if (input.email !== undefined) data.email = normalizeOptionalEmail(input.email);
  if (input.phone !== undefined) data.phone = normalizeOptionalText(input.phone);
  if (input.address !== undefined) data.address = normalizeOptionalText(input.address);
  if (input.isActive !== undefined) data.isActive = input.isActive;
  if (Object.keys(data).length === 0) {
    throw new BadRequestError("At least one field must be provided to update.");
  }

  const updated = await tx.customer.update({ where: { id: existing.id }, data });
  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "customer.updated",
    entityType: "Customer",
    entityId: existing.id,
    metadata: { changedFields: Object.keys(data) },
  });
  return updated;
}

export async function deleteCustomerWithTx(
  tx: CustomerTx,
  organizationId: string,
  actorUserId: string,
  customerId: string,
): Promise<void> {
  const existing = await tx.customer.findFirst({
    where: { id: customerId.trim(), organizationId },
  });
  if (!existing) throw new NotFoundError("Customer not found in this organization.");

  const orderCount = await tx.salesOrder.count({
    where: { organizationId, customerId: existing.id },
  });
  if (orderCount > 0) {
    throw new ConflictError(
      "Cannot delete a customer referenced by sales orders. Deactivate the customer instead.",
    );
  }

  try {
    await tx.customer.delete({ where: { id: existing.id } });
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      throw new ConflictError(
        "Cannot delete a customer referenced by sales orders. Deactivate the customer instead.",
        undefined,
        error,
      );
    }
    throw error;
  }

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "customer.deleted",
    entityType: "Customer",
    entityId: existing.id,
  });
}

export async function listCustomersWithRepo(
  repo: CustomerListRepository,
  organizationId: string,
  query: CustomerListQuery,
): Promise<PaginatedResult<CustomerRecord>> {
  const search = query.search?.trim();
  const where = {
    organizationId,
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { email: { contains: search, mode: "insensitive" as const } },
            { phone: { contains: search, mode: "insensitive" as const } },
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
      include: { _count: { select: { salesOrders: true } } },
    }),
    repo.count({ where }),
  ]);
  return createPaginatedResult(items, total, query);
}

export async function getCustomerWithRepo(
  repo: CustomerListRepository,
  organizationId: string,
  customerId: string,
): Promise<CustomerRecord> {
  const id = customerId.trim();
  if (!id) throw new NotFoundError("Customer not found in this organization.");
  const customer = await repo.findFirst({
    where: { id, organizationId },
    include: { _count: { select: { salesOrders: true } } },
  });
  if (!customer) throw new NotFoundError("Customer not found in this organization.");
  return customer;
}

async function getPrismaCustomerRepo(): Promise<CustomerListRepository> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return prisma.customer as unknown as CustomerListRepository;
}

export async function createCustomer(
  organizationId: string,
  actorUserId: string,
  input: CreateCustomerInput,
): Promise<CustomerRecord> {
  const created = await runInTransaction((tx) =>
    createCustomerWithTx(tx as unknown as CustomerTx, organizationId, actorUserId, input),
  );
  return getCustomer(organizationId, created.id);
}

export async function updateCustomer(
  organizationId: string,
  actorUserId: string,
  customerId: string,
  input: UpdateCustomerInput,
): Promise<CustomerRecord> {
  await runInTransaction((tx) =>
    updateCustomerWithTx(tx as unknown as CustomerTx, organizationId, actorUserId, customerId, input),
  );
  return getCustomer(organizationId, customerId);
}

export async function deleteCustomer(
  organizationId: string,
  actorUserId: string,
  customerId: string,
): Promise<void> {
  await runInTransaction((tx) =>
    deleteCustomerWithTx(tx as unknown as CustomerTx, organizationId, actorUserId, customerId),
  );
}

export async function listCustomers(
  organizationId: string,
  query: CustomerListQuery,
): Promise<PaginatedResult<CustomerRecord>> {
  return listCustomersWithRepo(await getPrismaCustomerRepo(), organizationId, query);
}

export async function getCustomer(
  organizationId: string,
  customerId: string,
): Promise<CustomerRecord> {
  const repo = await getPrismaCustomerRepo();
  const customer = await repo.findFirst({
    where: { id: customerId.trim(), organizationId },
    include: { _count: { select: { salesOrders: true } } },
  });
  if (!customer) throw new NotFoundError("Customer not found in this organization.");
  return customer;
}

export async function listCustomersForTenant(
  tenant: TenantContext,
  query: CustomerListQuery,
): Promise<PaginatedResult<CustomerRecord>> {
  assertPermission(tenant, PERMISSIONS.SALES_READ);
  return listCustomers(tenant.organization.id, query);
}

export async function getCustomerForTenant(
  tenant: TenantContext,
  customerId: string,
): Promise<CustomerRecord> {
  assertPermission(tenant, PERMISSIONS.SALES_READ);
  return getCustomer(tenant.organization.id, customerId);
}

export async function createCustomerForTenant(
  tenant: TenantContext,
  input: CreateCustomerInput,
): Promise<CustomerRecord> {
  assertPermission(tenant, PERMISSIONS.SALES_WRITE);
  return createCustomer(tenant.organization.id, tenant.user.id, input);
}

export async function updateCustomerForTenant(
  tenant: TenantContext,
  customerId: string,
  input: UpdateCustomerInput,
): Promise<CustomerRecord> {
  assertPermission(tenant, PERMISSIONS.SALES_WRITE);
  return updateCustomer(tenant.organization.id, tenant.user.id, customerId, input);
}

export async function deleteCustomerForTenant(
  tenant: TenantContext,
  customerId: string,
): Promise<void> {
  assertPermission(tenant, PERMISSIONS.SALES_WRITE);
  return deleteCustomer(tenant.organization.id, tenant.user.id, customerId);
}
