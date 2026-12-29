import type { PaginatedResult, PaginationParams } from "../../../types/api.ts";
import { ConflictError, NotFoundError } from "../../shared/errors/app-error.ts";
import { runInTransaction } from "../../shared/transactions/index.ts";
import { createPaginatedResult } from "../../shared/utils/pagination.ts";
import { recordAuditLog, type AuditLogWriter } from "../audit/audit.service.ts";

export interface CategoryRecord {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  _count?: {
    products: number;
  };
}

export interface CategoryListQuery extends PaginationParams {
  search?: string;
}

export interface CreateCategoryInput {
  name: string;
  description?: string | null;
}

export interface UpdateCategoryInput {
  name?: string;
  description?: string | null;
}

export interface CategoryTx extends AuditLogWriter {
  category: {
    findFirst(args: {
      where: {
        id?: string;
        organizationId: string;
        name?: string;
        NOT?: { id: string };
      };
      include?: unknown;
    }): Promise<CategoryRecord | null>;
    create(args: {
      data: {
        organizationId: string;
        name: string;
        description: string | null;
      };
    }): Promise<CategoryRecord>;
    update(args: {
      where: { id: string };
      data: { name?: string; description?: string | null };
    }): Promise<CategoryRecord>;
    delete(args: { where: { id: string } }): Promise<unknown>;
  };
  product: {
    count(args: {
      where: { organizationId: string; categoryId: string };
    }): Promise<number>;
  };
}

export async function createCategoryWithTx(
  tx: CategoryTx,
  organizationId: string,
  actorUserId: string,
  input: CreateCategoryInput,
): Promise<CategoryRecord> {
  const name = input.name.trim();
  const description = input.description ? input.description.trim() : null;

  const duplicate = await tx.category.findFirst({
    where: { organizationId, name },
  });
  if (duplicate) {
    throw new ConflictError("A category with this name already exists.", [
      { field: "name", message: "Category name must be unique.", code: "UNIQUE_VIOLATION" },
    ]);
  }

  const created = await tx.category.create({
    data: {
      organizationId,
      name,
      description,
    },
  });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "category.created",
    entityType: "Category",
    entityId: created.id,
    metadata: { name: created.name },
  });

  return created;
}

export async function updateCategoryWithTx(
  tx: CategoryTx,
  organizationId: string,
  actorUserId: string,
  categoryId: string,
  input: UpdateCategoryInput,
): Promise<CategoryRecord> {
  const existing = await tx.category.findFirst({
    where: { id: categoryId, organizationId },
  });
  if (!existing) {
    throw new NotFoundError("Category not found in this organization.");
  }

  const updateData: { name?: string; description?: string | null } = {};
  if (input.name !== undefined) {
    const nextName = input.name.trim();
    const duplicate = await tx.category.findFirst({
      where: {
        organizationId,
        name: nextName,
        NOT: { id: categoryId },
      },
    });
    if (duplicate) {
      throw new ConflictError("A category with this name already exists.", [
        { field: "name", message: "Category name must be unique.", code: "UNIQUE_VIOLATION" },
      ]);
    }
    updateData.name = nextName;
  }

  if (input.description !== undefined) {
    updateData.description = input.description ? input.description.trim() : null;
  }

  const updated = await tx.category.update({
    where: { id: categoryId },
    data: updateData,
  });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "category.updated",
    entityType: "Category",
    entityId: categoryId,
    metadata: {
      changedFields: Object.keys(updateData),
      name: updated.name,
    },
  });

  return updated;
}

export async function deleteCategoryWithTx(
  tx: CategoryTx,
  organizationId: string,
  actorUserId: string,
  categoryId: string,
): Promise<void> {
  const existing = await tx.category.findFirst({
    where: { id: categoryId, organizationId },
  });
  if (!existing) {
    throw new NotFoundError("Category not found in this organization.");
  }

  const assignedProducts = await tx.product.count({
    where: { organizationId, categoryId },
  });
  if (assignedProducts > 0) {
    throw new ConflictError(
      "Cannot delete a category that is still assigned to products.",
    );
  }

  await tx.category.delete({ where: { id: categoryId } });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "category.deleted",
    entityType: "Category",
    entityId: categoryId,
    metadata: { name: existing.name },
  });
}

export interface CategoryListRepository {
  findMany(args: {
    where: Record<string, unknown>;
    orderBy: { name: "asc" };
    skip: number;
    take: number;
    include: { _count: { select: { products: true } } };
  }): Promise<CategoryRecord[]>;
  count(args: { where: Record<string, unknown> }): Promise<number>;
}

export async function listCategoriesWithRepo(
  repo: CategoryListRepository,
  organizationId: string,
  query: CategoryListQuery,
): Promise<PaginatedResult<CategoryRecord>> {
  const search = query.search?.trim();

  const where = {
    organizationId,
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { description: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    repo.findMany({
      where,
      orderBy: { name: "asc" },
      skip: query.skip,
      take: query.take,
      include: {
        _count: {
          select: { products: true },
        },
      },
    }),
    repo.count({ where }),
  ]);

  return createPaginatedResult(items, total, query);
}

export async function listCategories(
  organizationId: string,
  query: CategoryListQuery,
): Promise<PaginatedResult<CategoryRecord>> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return listCategoriesWithRepo(prisma.category, organizationId, query);
}

export async function getCategory(
  organizationId: string,
  categoryId: string,
): Promise<CategoryRecord> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  const category = await prisma.category.findFirst({
    where: { id: categoryId, organizationId },
    include: {
      _count: {
        select: { products: true },
      },
    },
  });

  if (!category) {
    throw new NotFoundError("Category not found in this organization.");
  }

  return category;
}

export async function createCategory(
  organizationId: string,
  actorUserId: string,
  input: CreateCategoryInput,
): Promise<CategoryRecord> {
  const created = await runInTransaction((tx) =>
    createCategoryWithTx(
      tx as unknown as CategoryTx,
      organizationId,
      actorUserId,
      input,
    ),
  );
  return getCategory(organizationId, created.id);
}

export async function updateCategory(
  organizationId: string,
  actorUserId: string,
  categoryId: string,
  input: UpdateCategoryInput,
): Promise<CategoryRecord> {
  await runInTransaction((tx) =>
    updateCategoryWithTx(
      tx as unknown as CategoryTx,
      organizationId,
      actorUserId,
      categoryId,
      input,
    ),
  );
  return getCategory(organizationId, categoryId);
}

export async function deleteCategory(
  organizationId: string,
  actorUserId: string,
  categoryId: string,
): Promise<void> {
  await runInTransaction((tx) =>
    deleteCategoryWithTx(
      tx as unknown as CategoryTx,
      organizationId,
      actorUserId,
      categoryId,
    ),
  );
}
