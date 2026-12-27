import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import {
  assertFinancePermission,
  type VerifiedFinanceActor,
} from "./auth";
import { FinanceServiceError } from "./errors";

export async function listSuppliers(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: { search?: string | null; status?: string | null; page?: number; pageSize?: number } = {},
) {
  assertFinancePermission(actor, "SUPPLIER_INVOICE_READ");

  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));
  const where: Prisma.SupplierWhereInput = {
    organizationId: actor.organizationId,
  };
  if (options.status && ["ACTIVE", "INACTIVE", "BLOCKED"].includes(options.status)) {
    where.status = options.status as "ACTIVE" | "INACTIVE" | "BLOCKED";
  }
  if (options.search?.trim()) {
    const q = options.search.trim();
    where.OR = [
      { code: { contains: q, mode: "insensitive" } },
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
    ];
  }

  const items = await prisma.supplier.findMany({
    where,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  const total = await prisma.supplier.count({ where });

  return { items, total, page, pageSize };
}

export async function createSupplier(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  input: {
    code: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    taxId?: string | null;
    paymentTermsDays?: number;
    defaultCurrency?: string | null;
  },
) {
  assertFinancePermission(actor, "SUPPLIER_INVOICE_WRITE", { isMutation: true });

  const normalizedCode = input.code.trim().toUpperCase();
  const existing = await prisma.supplier.findUnique({
    where: {
      organizationId_code: {
        organizationId: actor.organizationId,
        code: normalizedCode,
      },
    },
  });
  if (existing) {
    throw new FinanceServiceError(
      409,
      "DUPLICATE_SUPPLIER_CODE",
      `Supplier code ${normalizedCode} already exists in this organization.`,
    );
  }

  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.create({
      data: {
        organizationId: actor.organizationId,
        code: normalizedCode,
        name: input.name.trim(),
        email: input.email ?? null,
        phone: input.phone ?? null,
        taxId: input.taxId ?? null,
        paymentTermsDays: input.paymentTermsDays ?? 30,
        defaultCurrency: input.defaultCurrency ?? null,
      },
    });

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actor.roleKeys.join(",") || "MEMBER",
        action: "CREATE",
        resourceType: "Supplier",
        resourceId: supplier.id,
        status: "SUCCESS",
        metadata: { code: supplier.code, name: supplier.name },
      },
    });

    return supplier;
  });
}

export async function updateSupplier(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  supplierId: string,
  input: {
    name?: string;
    email?: string | null;
    phone?: string | null;
    taxId?: string | null;
    status?: "ACTIVE" | "INACTIVE" | "BLOCKED";
    paymentTermsDays?: number;
    defaultCurrency?: string | null;
  },
) {
  assertFinancePermission(actor, "SUPPLIER_INVOICE_WRITE", { isMutation: true });

  return prisma.$transaction(async (tx) => {
    const existing = await tx.supplier.findUnique({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: supplierId,
        },
      },
    });
    if (!existing) {
      throw new FinanceServiceError(
        404,
        "SUPPLIER_NOT_FOUND",
        "Supplier not found in your organization.",
      );
    }

    const updated = await tx.supplier.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: supplierId,
        },
      },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.taxId !== undefined ? { taxId: input.taxId } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.paymentTermsDays !== undefined
          ? { paymentTermsDays: input.paymentTermsDays }
          : {}),
        ...(input.defaultCurrency !== undefined
          ? { defaultCurrency: input.defaultCurrency }
          : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actor.roleKeys.join(",") || "MEMBER",
        action: "UPDATE",
        resourceType: "Supplier",
        resourceId: updated.id,
        status: "SUCCESS",
        metadata: { status: updated.status },
      },
    });

    return updated;
  });
}
