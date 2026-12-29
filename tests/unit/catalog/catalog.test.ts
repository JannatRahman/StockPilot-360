import assert from "node:assert/strict";
import test from "node:test";
import type { ProductStatus } from "../../../src/generated/prisma-client/enums.ts";
import { PERMISSIONS } from "../../../src/lib/permissions.ts";
import { createAuthorizer } from "../../../src/server/middleware/authorize.ts";
import {
  parseJsonBody,
  validateSearchParams,
} from "../../../src/server/middleware/validate-request.ts";
import {
  createCategorySchema,
  listCategoriesQuerySchema,
} from "../../../src/server/modules/categories/categories.schemas.ts";
import {
  createCategoryWithTx,
  deleteCategoryWithTx,
  listCategoriesWithRepo,
  updateCategoryWithTx,
  type CategoryListRepository,
  type CategoryRecord,
  type CategoryTx,
} from "../../../src/server/modules/categories/categories.service.ts";
import { DEFAULT_TENANT_ROLE_TEMPLATES } from "../../../src/server/modules/permissions/permissions.service.ts";
import {
  createProductSchema,
  listProductsQuerySchema,
} from "../../../src/server/modules/products/products.schemas.ts";
import {
  createProductWithTx,
  deleteProductWithTx,
  listProductsWithRepo,
  updateProductWithTx,
  type ProductListRepository,
  type ProductRecord,
  type ProductTx,
} from "../../../src/server/modules/products/products.service.ts";
import {
  createWarehouseSchema,
  listWarehousesQuerySchema,
} from "../../../src/server/modules/warehouses/warehouses.schemas.ts";
import {
  createWarehouseWithTx,
  deleteWarehouseWithTx,
  listWarehousesWithRepo,
  updateWarehouseWithTx,
  type WarehouseListRepository,
  type WarehouseRecord,
  type WarehouseTx,
} from "../../../src/server/modules/warehouses/warehouses.service.ts";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../../src/server/shared/errors/app-error.ts";
import { parsePaginationParams } from "../../../src/server/shared/utils/pagination.ts";
import type { TenantContext } from "../../../src/types/auth.ts";

interface CatalogStore {
  seq: number;
  categories: Map<string, CategoryRecord>;
  products: Map<string, ProductRecord>;
  warehouses: Map<string, WarehouseRecord>;
  balances: Array<{ organizationId: string; productId: string; warehouseId: string }>;
  movements: Array<{ organizationId: string; productId: string; warehouseId: string }>;
  auditLogs: Array<{
    organizationId: string;
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string;
  }>;
}

function createCatalogStore(): CatalogStore {
  return {
    seq: 0,
    categories: new Map(),
    products: new Map(),
    warehouses: new Map(),
    balances: [],
    movements: [],
    auditLogs: [],
  };
}

function createCatalogTx(store: CatalogStore) {
  const nextId = (prefix: string) => {
    store.seq += 1;
    return `${prefix}-${store.seq}`;
  };

  return {
    category: {
      async findFirst({
        where,
      }: {
        where: {
          id?: string;
          organizationId: string;
          name?: string;
          NOT?: { id: string };
        };
      }) {
        for (const cat of store.categories.values()) {
          if (cat.organizationId !== where.organizationId) continue;
          if (where.id && cat.id !== where.id) continue;
          if (where.name !== undefined && cat.name !== where.name) continue;
          if (where.NOT?.id && cat.id === where.NOT.id) continue;
          return cat;
        }
        return null;
      },
      async create({
        data,
      }: {
        data: { organizationId: string; name: string; description: string | null };
      }) {
        const now = new Date();
        const cat: CategoryRecord = {
          id: nextId("cat"),
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        store.categories.set(cat.id, cat);
        return cat;
      },
      async update({
        where,
        data,
      }: {
        where: { id: string };
        data: { name?: string; description?: string | null };
      }) {
        const existing = store.categories.get(where.id)!;
        const updated = { ...existing, ...data, updatedAt: new Date() };
        store.categories.set(where.id, updated);
        return updated;
      },
      async delete({ where }: { where: { id: string } }) {
        store.categories.delete(where.id);
      },
    },
    product: {
      async findFirst({
        where,
      }: {
        where: {
          id?: string;
          organizationId: string;
          sku?: string;
          NOT?: { id: string };
        };
      }) {
        for (const prod of store.products.values()) {
          if (prod.organizationId !== where.organizationId) continue;
          if (where.id && prod.id !== where.id) continue;
          if (where.sku !== undefined && prod.sku !== where.sku) continue;
          if (where.NOT?.id && prod.id === where.NOT.id) continue;
          return prod;
        }
        return null;
      },
      async create({
        data,
      }: {
        data: {
          organizationId: string;
          categoryId: string | null;
          sku: string;
          name: string;
          description: string | null;
          status: ProductStatus;
        };
      }) {
        const now = new Date();
        const prod: ProductRecord = {
          id: nextId("prod"),
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        store.products.set(prod.id, prod);
        return prod;
      },
      async update({
        where,
        data,
      }: {
        where: { id: string };
        data: {
          categoryId?: string | null;
          sku?: string;
          name?: string;
          description?: string | null;
          status?: ProductStatus;
        };
      }) {
        const existing = store.products.get(where.id)!;
        const updated = { ...existing, ...data, updatedAt: new Date() };
        store.products.set(where.id, updated);
        return updated;
      },
      async delete({ where }: { where: { id: string } }) {
        store.products.delete(where.id);
      },
      async count({
        where,
      }: {
        where: { organizationId: string; categoryId: string };
      }) {
        return [...store.products.values()].filter(
          (p) =>
            p.organizationId === where.organizationId &&
            p.categoryId === where.categoryId,
        ).length;
      },
    },
    warehouse: {
      async findFirst({
        where,
      }: {
        where: {
          id?: string;
          organizationId: string;
          code?: string;
          NOT?: { id: string };
        };
      }) {
        for (const wh of store.warehouses.values()) {
          if (wh.organizationId !== where.organizationId) continue;
          if (where.id && wh.id !== where.id) continue;
          if (where.code !== undefined && wh.code !== where.code) continue;
          if (where.NOT?.id && wh.id === where.NOT.id) continue;
          return wh;
        }
        return null;
      },
      async create({
        data,
      }: {
        data: {
          organizationId: string;
          code: string;
          name: string;
          isActive: boolean;
        };
      }) {
        const now = new Date();
        const wh: WarehouseRecord = {
          id: nextId("wh"),
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        store.warehouses.set(wh.id, wh);
        return wh;
      },
      async update({
        where,
        data,
      }: {
        where: { id: string };
        data: { code?: string; name?: string; isActive?: boolean };
      }) {
        const existing = store.warehouses.get(where.id)!;
        const updated = { ...existing, ...data, updatedAt: new Date() };
        store.warehouses.set(where.id, updated);
        return updated;
      },
      async delete({ where }: { where: { id: string } }) {
        store.warehouses.delete(where.id);
      },
    },
    inventoryBalance: {
      async count({
        where,
      }: {
        where: { organizationId: string; productId?: string; warehouseId?: string };
      }) {
        return store.balances.filter(
          (b) =>
            b.organizationId === where.organizationId &&
            (where.productId === undefined || b.productId === where.productId) &&
            (where.warehouseId === undefined || b.warehouseId === where.warehouseId),
        ).length;
      },
    },
    stockMovement: {
      async count({
        where,
      }: {
        where: { organizationId: string; productId?: string; warehouseId?: string };
      }) {
        return store.movements.filter(
          (m) =>
            m.organizationId === where.organizationId &&
            (where.productId === undefined || m.productId === where.productId) &&
            (where.warehouseId === undefined || m.warehouseId === where.warehouseId),
        ).length;
      },
    },
    auditLog: {
      async create({
        data,
      }: {
        data: {
          organizationId: string;
          actorUserId: string | null;
          action: string;
          entityType: string;
          entityId: string;
        };
      }) {
        store.auditLogs.push(data);
        return { id: nextId("audit") };
      },
    },
  };
}

function makeRoleContext(roleKey: string): TenantContext {
  const template = DEFAULT_TENANT_ROLE_TEMPLATES.find((t) => t.key === roleKey)!;
  return {
    user: {
      id: "user-1",
      email: "user@acme.test",
      name: "User One",
      emailVerified: true,
      image: null,
    },
    session: {
      id: "sess-1",
      token: "tok-1",
      expiresAt: new Date(Date.now() + 60_000),
      userId: "user-1",
    },
    organization: {
      id: "org-1",
      name: "Acme",
      slug: "acme",
      status: "ACTIVE",
    },
    membership: {
      id: "mem-1",
      organizationId: "org-1",
      userId: "user-1",
      status: "ACTIVE",
    },
    roles: [{ id: "role-1", key: template.key, name: template.name }],
    permissions: new Set(template.permissionKeys),
  };
}

test("category, product, and warehouse CRUD operations succeed and write audit logs", async () => {
  const store = createCatalogStore();
  const tx = createCatalogTx(store);

  const cat = await createCategoryWithTx(
    tx as unknown as CategoryTx,
    "org-1",
    "user-1",
    { name: "  Electronics  ", description: "  Hardware items  " },
  );
  assert.equal(cat.name, "Electronics");
  assert.equal(cat.description, "Hardware items");

  const updatedCat = await updateCategoryWithTx(
    tx as unknown as CategoryTx,
    "org-1",
    "user-1",
    cat.id,
    { name: "Consumer Electronics" },
  );
  assert.equal(updatedCat.name, "Consumer Electronics");

  const prod = await createProductWithTx(
    tx as unknown as ProductTx,
    "org-1",
    "user-1",
    { sku: "  SKU-100  ", name: "  Barcode Scanner  ", categoryId: cat.id },
  );
  assert.equal(prod.sku, "SKU-100");
  assert.equal(prod.status, "ACTIVE");
  assert.equal(prod.categoryId, cat.id);

  const archivedProd = await updateProductWithTx(
    tx as unknown as ProductTx,
    "org-1",
    "user-1",
    prod.id,
    { status: "ARCHIVED", categoryId: null },
  );
  assert.equal(archivedProd.status, "ARCHIVED");
  assert.equal(archivedProd.categoryId, null);

  const wh = await createWarehouseWithTx(
    tx as unknown as WarehouseTx,
    "org-1",
    "user-1",
    { code: "  WH-MAIN  ", name: "  Main Warehouse  " },
  );
  assert.equal(wh.code, "WH-MAIN");
  assert.equal(wh.isActive, true);

  const updatedWh = await updateWarehouseWithTx(
    tx as unknown as WarehouseTx,
    "org-1",
    "user-1",
    wh.id,
    { isActive: false },
  );
  assert.equal(updatedWh.isActive, false);

  assert.deepEqual(
    store.auditLogs.map((a) => a.action),
    [
      "category.created",
      "category.updated",
      "product.created",
      "product.updated",
      "warehouse.created",
      "warehouse.updated",
    ],
  );
});

test("duplicate names, SKUs, and codes are rejected within the same org but permitted across orgs", async () => {
  const store = createCatalogStore();
  const tx = createCatalogTx(store);

  await createCategoryWithTx(tx as unknown as CategoryTx, "org-1", "user-1", {
    name: "Beverages",
  });
  await assert.rejects(
    createCategoryWithTx(tx as unknown as CategoryTx, "org-1", "user-1", {
      name: "Beverages",
    }),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );
  const org2Cat = await createCategoryWithTx(
    tx as unknown as CategoryTx,
    "org-2",
    "user-2",
    { name: "Beverages" },
  );
  assert.equal(org2Cat.organizationId, "org-2");

  await createProductWithTx(tx as unknown as ProductTx, "org-1", "user-1", {
    sku: "SKU-001",
    name: "Item A",
  });
  await assert.rejects(
    createProductWithTx(tx as unknown as ProductTx, "org-1", "user-1", {
      sku: "SKU-001",
      name: "Item B",
    }),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );
  const org2Prod = await createProductWithTx(
    tx as unknown as ProductTx,
    "org-2",
    "user-2",
    { sku: "SKU-001", name: "Item A" },
  );
  assert.equal(org2Prod.organizationId, "org-2");

  await createWarehouseWithTx(tx as unknown as WarehouseTx, "org-1", "user-1", {
    code: "WH-01",
    name: "East Hub",
  });
  await assert.rejects(
    createWarehouseWithTx(tx as unknown as WarehouseTx, "org-1", "user-1", {
      code: "WH-01",
      name: "Duplicate Hub",
    }),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );
  const org2Wh = await createWarehouseWithTx(
    tx as unknown as WarehouseTx,
    "org-2",
    "user-2",
    { code: "WH-01", name: "East Hub" },
  );
  assert.equal(org2Wh.organizationId, "org-2");
});

test("cross-organization access and category assignment across orgs are rejected", async () => {
  const store = createCatalogStore();
  const tx = createCatalogTx(store);

  const org2Cat = await createCategoryWithTx(
    tx as unknown as CategoryTx,
    "org-2",
    "user-2",
    { name: "Org 2 Only" },
  );
  const org2Prod = await createProductWithTx(
    tx as unknown as ProductTx,
    "org-2",
    "user-2",
    { sku: "O2-1", name: "Org 2 Product", categoryId: org2Cat.id },
  );
  const org2Wh = await createWarehouseWithTx(
    tx as unknown as WarehouseTx,
    "org-2",
    "user-2",
    { code: "O2-WH", name: "Org 2 Warehouse" },
  );

  // Org 1 cannot attach Org 2's category to an Org 1 product
  await assert.rejects(
    createProductWithTx(tx as unknown as ProductTx, "org-1", "user-1", {
      sku: "O1-1",
      name: "Org 1 Product",
      categoryId: org2Cat.id,
    }),
    (err: unknown) => err instanceof NotFoundError && err.statusCode === 404,
  );

  // Org 1 cannot update or delete Org 2's category, product, or warehouse
  await assert.rejects(
    updateCategoryWithTx(tx as unknown as CategoryTx, "org-1", "user-1", org2Cat.id, {
      name: "Hijacked",
    }),
    (err: unknown) => err instanceof NotFoundError && err.statusCode === 404,
  );
  await assert.rejects(
    deleteProductWithTx(tx as unknown as ProductTx, "org-1", "user-1", org2Prod.id),
    (err: unknown) => err instanceof NotFoundError && err.statusCode === 404,
  );
  await assert.rejects(
    deleteWarehouseWithTx(tx as unknown as WarehouseTx, "org-1", "user-1", org2Wh.id),
    (err: unknown) => err instanceof NotFoundError && err.statusCode === 404,
  );
});

test("safe deletion blocks deleting assigned categories and referenced products or warehouses", async () => {
  const store = createCatalogStore();
  const tx = createCatalogTx(store);

  const cat = await createCategoryWithTx(
    tx as unknown as CategoryTx,
    "org-1",
    "user-1",
    { name: "Assigned Category" },
  );
  const prod = await createProductWithTx(
    tx as unknown as ProductTx,
    "org-1",
    "user-1",
    { sku: "REF-1", name: "Referenced Product", categoryId: cat.id },
  );
  const wh = await createWarehouseWithTx(
    tx as unknown as WarehouseTx,
    "org-1",
    "user-1",
    { code: "REF-WH", name: "Referenced Warehouse" },
  );

  // Category assigned to a product cannot be deleted
  await assert.rejects(
    deleteCategoryWithTx(tx as unknown as CategoryTx, "org-1", "user-1", cat.id),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );

  // Reference product & warehouse in stock movement / balance
  store.balances.push({
    organizationId: "org-1",
    productId: prod.id,
    warehouseId: wh.id,
  });

  await assert.rejects(
    deleteProductWithTx(tx as unknown as ProductTx, "org-1", "user-1", prod.id),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );
  await assert.rejects(
    deleteWarehouseWithTx(tx as unknown as WarehouseTx, "org-1", "user-1", wh.id),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );

  // Once unreferenced / unassigned, deletion succeeds cleanly
  await updateProductWithTx(
    tx as unknown as ProductTx,
    "org-1",
    "user-1",
    prod.id,
    { categoryId: null },
  );
  await deleteCategoryWithTx(tx as unknown as CategoryTx, "org-1", "user-1", cat.id);
  assert.equal(store.categories.has(cat.id), false);

  store.balances.length = 0;
  await deleteProductWithTx(tx as unknown as ProductTx, "org-1", "user-1", prod.id);
  await deleteWarehouseWithTx(tx as unknown as WarehouseTx, "org-1", "user-1", wh.id);
  assert.equal(store.products.has(prod.id), false);
  assert.equal(store.warehouses.has(wh.id), false);
});

test("RBAC enforces Phase 3 permissions consistently across default tenant roles", async () => {
  const viewerAuthorize = createAuthorizer(async () =>
    makeRoleContext("viewer_auditor"),
  );
  const invAuthorize = createAuthorizer(async () =>
    makeRoleContext("inventory_manager"),
  );
  const whAuthorize = createAuthorizer(async () =>
    makeRoleContext("warehouse_manager"),
  );

  await viewerAuthorize(PERMISSIONS.CATEGORY_READ);
  await viewerAuthorize(PERMISSIONS.PRODUCT_READ);
  await viewerAuthorize(PERMISSIONS.WAREHOUSE_READ);

  for (const perm of [
    PERMISSIONS.CATEGORY_CREATE,
    PERMISSIONS.PRODUCT_CREATE,
    PERMISSIONS.PRODUCT_UPDATE,
    PERMISSIONS.PRODUCT_DELETE,
    PERMISSIONS.WAREHOUSE_CREATE,
    PERMISSIONS.WAREHOUSE_UPDATE,
    PERMISSIONS.WAREHOUSE_DELETE,
  ]) {
    await assert.rejects(
      viewerAuthorize(perm),
      (err: unknown) => err instanceof ForbiddenError && err.statusCode === 403,
    );
  }

  await invAuthorize(PERMISSIONS.CATEGORY_CREATE);
  await invAuthorize(PERMISSIONS.PRODUCT_DELETE);
  await assert.rejects(
    invAuthorize(PERMISSIONS.WAREHOUSE_CREATE),
    (err: unknown) => err instanceof ForbiddenError && err.statusCode === 403,
  );

  await whAuthorize(PERMISSIONS.WAREHOUSE_CREATE);
  await assert.rejects(
    whAuthorize(PERMISSIONS.PRODUCT_CREATE),
    (err: unknown) => err instanceof ForbiddenError && err.statusCode === 403,
  );
});

test("request validation rejects malformed payloads and parses query filters cleanly", async () => {
  await assert.rejects(
    parseJsonBody(
      new Request("https://example.test/api/v1/categories", {
        method: "POST",
        body: JSON.stringify({ name: "   " }),
      }),
      createCategorySchema,
    ),
    (err: unknown) => err instanceof ValidationError && err.statusCode === 400,
  );

  await assert.rejects(
    parseJsonBody(
      new Request("https://example.test/api/v1/products", {
        method: "POST",
        body: JSON.stringify({ sku: "INVALID SKU!", name: "Widget" }),
      }),
      createProductSchema,
    ),
    (err: unknown) => err instanceof ValidationError && err.statusCode === 400,
  );

  await assert.rejects(
    parseJsonBody(
      new Request("https://example.test/api/v1/warehouses", {
        method: "POST",
        body: JSON.stringify({ code: "WH 01", name: "Main" }),
      }),
      createWarehouseSchema,
    ),
    (err: unknown) => err instanceof ValidationError && err.statusCode === 400,
  );

  const whQuery = validateSearchParams(
    new URL("https://example.test/api/v1/warehouses?isActive=false&search=main"),
    listWarehousesQuerySchema,
  );
  assert.deepEqual(whQuery, { isActive: false, search: "main" });

  await assert.rejects(
    async () =>
      validateSearchParams(
        new URL("https://example.test/api/v1/products?status=DELETED"),
        listProductsQuerySchema,
      ),
    (err: unknown) => err instanceof ValidationError && err.statusCode === 400,
  );

  const catQuery = validateSearchParams(
    new URL("https://example.test/api/v1/categories?search=elec"),
    listCategoriesQuerySchema,
  );
  assert.deepEqual(catQuery, { search: "elec" });
});

test("pagination and filtering helpers forward org-scoped filters and build page metadata", async () => {
  const store = createCatalogStore();
  const tx = createCatalogTx(store);

  const cat = await createCategoryWithTx(
    tx as unknown as CategoryTx,
    "org-1",
    "user-1",
    { name: "Accessories" },
  );
  await createProductWithTx(tx as unknown as ProductTx, "org-1", "user-1", {
    sku: "ACC-1",
    name: "USB Cable",
    categoryId: cat.id,
    status: "ACTIVE",
  });
  await createProductWithTx(tx as unknown as ProductTx, "org-1", "user-1", {
    sku: "ACC-2",
    name: "Legacy Adapter",
    categoryId: cat.id,
    status: "ARCHIVED",
  });
  await createProductWithTx(tx as unknown as ProductTx, "org-2", "user-2", {
    sku: "ACC-3",
    name: "Other Org Cable",
    status: "ACTIVE",
  });

  await createWarehouseWithTx(tx as unknown as WarehouseTx, "org-1", "user-1", {
    code: "WH-A",
    name: "Alpha Hub",
    isActive: true,
  });
  await createWarehouseWithTx(tx as unknown as WarehouseTx, "org-1", "user-1", {
    code: "WH-B",
    name: "Beta Hub",
    isActive: false,
  });

  const catRepo: CategoryListRepository = {
    async findMany({ where, skip, take }) {
      const orgId = where.organizationId as string;
      const list = [...store.categories.values()].filter(
        (c) => c.organizationId === orgId,
      );
      return list.slice(skip, skip + take);
    },
    async count({ where }) {
      const orgId = where.organizationId as string;
      return [...store.categories.values()].filter(
        (c) => c.organizationId === orgId,
      ).length;
    },
  };
  const pagedCats = await listCategoriesWithRepo(
    catRepo,
    "org-1",
    parsePaginationParams({ page: 1, pageSize: 10 }),
  );
  assert.equal(pagedCats.items.length, 1);
  assert.equal(pagedCats.meta.total, 1);

  const prodRepo: ProductListRepository = {
    async findMany({ where, skip, take }) {
      const list = [...store.products.values()].filter(
        (p) =>
          p.organizationId === where.organizationId &&
          (where.status === undefined || p.status === where.status) &&
          (where.categoryId === undefined || p.categoryId === where.categoryId),
      );
      return list.slice(skip, skip + take);
    },
    async count({ where }) {
      return [...store.products.values()].filter(
        (p) =>
          p.organizationId === where.organizationId &&
          (where.status === undefined || p.status === where.status) &&
          (where.categoryId === undefined || p.categoryId === where.categoryId),
      ).length;
    },
  };
  const activeOrg1Products = await listProductsWithRepo(prodRepo, "org-1", {
    ...parsePaginationParams({ page: 1, pageSize: 1 }),
    status: "ACTIVE",
    categoryId: cat.id,
  });
  assert.equal(activeOrg1Products.items.length, 1);
  assert.equal(activeOrg1Products.items[0]?.sku, "ACC-1");
  assert.equal(activeOrg1Products.meta.total, 1);

  const whRepo: WarehouseListRepository = {
    async findMany({ where, skip, take }) {
      const list = [...store.warehouses.values()].filter(
        (w) =>
          w.organizationId === where.organizationId &&
          (where.isActive === undefined || w.isActive === where.isActive),
      );
      return list.slice(skip, skip + take);
    },
    async count({ where }) {
      return [...store.warehouses.values()].filter(
        (w) =>
          w.organizationId === where.organizationId &&
          (where.isActive === undefined || w.isActive === where.isActive),
      ).length;
    },
  };
  const inactiveWarehouses = await listWarehousesWithRepo(whRepo, "org-1", {
    ...parsePaginationParams(),
    isActive: false,
  });
  assert.equal(inactiveWarehouses.items.length, 1);
  assert.equal(inactiveWarehouses.items[0]?.code, "WH-B");
});
