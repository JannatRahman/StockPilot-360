import type { ProductStatus } from "../../../generated/prisma/enums.ts";
import type { PaginatedResult, PaginationParams } from "../../../types/api.ts";
import { ConflictError, NotFoundError } from "../../shared/errors/app-error.ts";
import { runInTransaction } from "../../shared/transactions/index.ts";
import { createPaginatedResult } from "../../shared/utils/pagination.ts";
import { recordAuditLog, type AuditLogWriter } from "../audit/audit.service.ts";

export interface ProductRecord {
  id: string;
  organizationId: string;
  categoryId: string | null;
  sku: string;
  name: string;
  description: string | null;
  weightKg?: unknown;
  volumeM3?: unknown;
  reorderLevel?: unknown;
  status: ProductStatus;
  createdAt: Date;
  updatedAt: Date;
  category?: { id: string; name: string } | null;
  _count?: {
    balances: number;
    movements: number;
  };
}

export interface ProductListQuery extends PaginationParams {
  status?: ProductStatus;
  weightKg?: string | null;
  volumeM3?: string | null;
  categoryId?: string;
  search?: string;
}

export interface CreateProductInput {
  sku: string;
  name: string;
  description?: string | null;
  categoryId?: string | null;
  status?: ProductStatus;
  weightKg?: string | null;
  volumeM3?: string | null;
  reorderLevel?: string;
}

export interface UpdateProductInput {
  sku?: string;
  name?: string;
  description?: string | null;
  categoryId?: string | null;
  status?: ProductStatus;
  weightKg?: string | null;
  volumeM3?: string | null;
  reorderLevel?: string;
}

export interface ProductTx extends AuditLogWriter {
  category: {
    findFirst(args: {
      where: { id: string; organizationId: string };
    }): Promise<{ id: string; organizationId: string; name: string } | null>;
  };
  product: {
    findFirst(args: {
      where: {
        id?: string;
        organizationId: string;
        sku?: string;
        NOT?: { id: string };
      };
    }): Promise<ProductRecord | null>;
    create(args: {
      data: {
        organizationId: string;
        categoryId: string | null;
        sku: string;
        name: string;
        description: string | null;
        status: ProductStatus;
        weightKg: string | null;
        volumeM3: string | null;
        reorderLevel: string;
      };
    }): Promise<ProductRecord>;
    update(args: {
      where: { id: string };
      data: {
        categoryId?: string | null;
        sku?: string;
        name?: string;
        description?: string | null;
        status?: ProductStatus;
        weightKg?: string | null;
        volumeM3?: string | null;
        reorderLevel?: string;
      };
    }): Promise<ProductRecord>;
    delete(args: { where: { id: string } }): Promise<unknown>;
  };
  inventoryBalance: {
    count(args: {
      where: { organizationId: string; productId: string };
    }): Promise<number>;
  };
  stockMovement: {
    count(args: {
      where: { organizationId: string; productId: string };
    }): Promise<number>;
  };
}

async function assertCategoryInOrganization(
  tx: Pick<ProductTx, "category">,
  organizationId: string,
  categoryId: string,
): Promise<void> {
  const category = await tx.category.findFirst({
    where: { id: categoryId, organizationId },
  });
  if (!category) {
    throw new NotFoundError("Category not found in this organization.");
  }
}

export async function createProductWithTx(
  tx: ProductTx,
  organizationId: string,
  actorUserId: string,
  input: CreateProductInput,
): Promise<ProductRecord> {
  const sku = input.sku.trim();
  const name = input.name.trim();
  const description = input.description ? input.description.trim() : null;
  const categoryId = input.categoryId ? input.categoryId.trim() : null;

  if (categoryId) {
    await assertCategoryInOrganization(tx, organizationId, categoryId);
  }

  const duplicate = await tx.product.findFirst({
    where: { organizationId, sku },
  });
  if (duplicate) {
    throw new ConflictError("A product with this SKU already exists.", [
      { field: "sku", message: "SKU must be unique within the organization.", code: "UNIQUE_VIOLATION" },
    ]);
  }

  const created = await tx.product.create({
    data: {
      organizationId,
      categoryId,
      sku,
      name,
      description,
      status: input.status ?? "ACTIVE",
      weightKg: input.weightKg ?? null,
      volumeM3: input.volumeM3 ?? null,
      reorderLevel: input.reorderLevel ?? "0",
    },
  });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "product.created",
    entityType: "Product",
    entityId: created.id,
    metadata: {
      sku: created.sku,
      name: created.name,
      categoryId: created.categoryId,
      status: created.status,
      reorderLevel: String(created.reorderLevel),
    },
  });

  return created;
}

export async function updateProductWithTx(
  tx: ProductTx,
  organizationId: string,
  actorUserId: string,
  productId: string,
  input: UpdateProductInput,
): Promise<ProductRecord> {
  const existing = await tx.product.findFirst({
    where: { id: productId, organizationId },
  });
  if (!existing) {
    throw new NotFoundError("Product not found in this organization.");
  }

  const updateData: {
    categoryId?: string | null;
    sku?: string;
    name?: string;
    description?: string | null;
    status?: ProductStatus;
    weightKg?: string | null;
    volumeM3?: string | null;
    reorderLevel?: string;
  } = {};

  if (input.sku !== undefined) {
    const nextSku = input.sku.trim();
    const duplicate = await tx.product.findFirst({
      where: {
        organizationId,
        sku: nextSku,
        NOT: { id: productId },
      },
    });
    if (duplicate) {
      throw new ConflictError("A product with this SKU already exists.", [
        { field: "sku", message: "SKU must be unique within the organization.", code: "UNIQUE_VIOLATION" },
      ]);
    }
    updateData.sku = nextSku;
  }

  if (input.name !== undefined) {
    updateData.name = input.name.trim();
  }

  if (input.description !== undefined) {
    updateData.description = input.description ? input.description.trim() : null;
  }

  if (input.categoryId !== undefined) {
    if (input.categoryId === null || input.categoryId.trim() === "") {
      updateData.categoryId = null;
    } else {
      const nextCategoryId = input.categoryId.trim();
      await assertCategoryInOrganization(tx, organizationId, nextCategoryId);
      updateData.categoryId = nextCategoryId;
    }
  }

  if (input.status !== undefined) {
    updateData.status = input.status;
  }
  if (input.weightKg !== undefined) updateData.weightKg = input.weightKg;
  if (input.volumeM3 !== undefined) updateData.volumeM3 = input.volumeM3;
  if (input.reorderLevel !== undefined) updateData.reorderLevel = input.reorderLevel;

  const updated = await tx.product.update({
    where: { id: productId },
    data: updateData,
  });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "product.updated",
    entityType: "Product",
    entityId: productId,
    metadata: {
      changedFields: Object.keys(updateData),
      sku: updated.sku,
      status: updated.status,
      reorderLevel: String(updated.reorderLevel),
    },
  });

  return updated;
}

export async function deleteProductWithTx(
  tx: ProductTx,
  organizationId: string,
  actorUserId: string,
  productId: string,
): Promise<void> {
  const existing = await tx.product.findFirst({
    where: { id: productId, organizationId },
  });
  if (!existing) {
    throw new NotFoundError("Product not found in this organization.");
  }

  const [balanceCount, movementCount] = await Promise.all([
    tx.inventoryBalance.count({ where: { organizationId, productId } }),
    tx.stockMovement.count({ where: { organizationId, productId } }),
  ]);

  if (balanceCount > 0 || movementCount > 0) {
    throw new ConflictError(
      "Cannot delete a product referenced by inventory balances or stock movements. Archive it instead.",
    );
  }

  await tx.product.delete({ where: { id: productId } });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "product.deleted",
    entityType: "Product",
    entityId: productId,
    metadata: { sku: existing.sku, name: existing.name },
  });
}

export interface ProductListRepository {
  findMany(args: {
    where: Record<string, unknown>;
    orderBy: [{ name: "asc" }, { createdAt: "desc" }];
    skip: number;
    take: number;
    include: {
      category: { select: { id: true; name: true } };
      _count: { select: { balances: true; movements: true } };
    };
  }): Promise<ProductRecord[]>;
  count(args: { where: Record<string, unknown> }): Promise<number>;
}

export async function listProductsWithRepo(
  repo: ProductListRepository,
  organizationId: string,
  query: ProductListQuery,
): Promise<PaginatedResult<ProductRecord>> {
  const search = query.search?.trim();

  const where = {
    organizationId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(search
      ? {
          OR: [
            { sku: { contains: search, mode: "insensitive" as const } },
            { name: { contains: search, mode: "insensitive" as const } },
            { description: { contains: search, mode: "insensitive" as const } },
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
        category: {
          select: { id: true, name: true },
        },
        _count: {
          select: { balances: true, movements: true },
        },
      },
    }),
    repo.count({ where }),
  ]);

  return createPaginatedResult(items, total, query);
}

export async function listProducts(
  organizationId: string,
  query: ProductListQuery,
): Promise<PaginatedResult<ProductRecord>> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return listProductsWithRepo(prisma.product, organizationId, query);
}

export async function getProduct(
  organizationId: string,
  productId: string,
): Promise<ProductRecord> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  const product = await prisma.product.findFirst({
    where: { id: productId, organizationId },
    include: {
      category: {
        select: { id: true, name: true },
      },
      _count: {
        select: { balances: true, movements: true },
      },
    },
  });

  if (!product) {
    throw new NotFoundError("Product not found in this organization.");
  }

  return product;
}

export async function createProduct(
  organizationId: string,
  actorUserId: string,
  input: CreateProductInput,
): Promise<ProductRecord> {
  const created = await runInTransaction((tx) =>
    createProductWithTx(
      tx as unknown as ProductTx,
      organizationId,
      actorUserId,
      input,
    ),
  );
  return getProduct(organizationId, created.id);
}

export async function updateProduct(
  organizationId: string,
  actorUserId: string,
  productId: string,
  input: UpdateProductInput,
): Promise<ProductRecord> {
  await runInTransaction((tx) =>
    updateProductWithTx(
      tx as unknown as ProductTx,
      organizationId,
      actorUserId,
      productId,
      input,
    ),
  );
  return getProduct(organizationId, productId);
}

export async function deleteProduct(
  organizationId: string,
  actorUserId: string,
  productId: string,
): Promise<void> {
  await runInTransaction((tx) =>
    deleteProductWithTx(
      tx as unknown as ProductTx,
      organizationId,
      actorUserId,
      productId,
    ),
  );
}
