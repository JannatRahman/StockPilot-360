import assert from "node:assert/strict";
import test from "node:test";
import { ForbiddenError } from "../../../src/server/shared/errors/app-error.ts";
import { createLowStockHandlers } from "../../../src/server/modules/inventory/low-stock.handlers.ts";
import {
  listLowStock,
  type LowStockRepository,
} from "../../../src/server/modules/inventory/low-stock.service.ts";
import {
  createProductSchema,
  updateProductSchema,
} from "../../../src/server/modules/products/products.schemas.ts";
import {
  createProductWithTx,
  updateProductWithTx,
  type ProductRecord,
  type ProductTx,
} from "../../../src/server/modules/products/products.service.ts";
import type { TenantContext } from "../../../src/types/auth.ts";
import type { PermissionRequirement } from "../../../src/types/permission.ts";

const products = [
  { id: "below", sku: "SKU-BELOW", name: "Below threshold", reorderLevel: "10.0000" },
  { id: "boundary", sku: "SKU-BOUNDARY", name: "At threshold", reorderLevel: "5.0000" },
  { id: "enough", sku: "SKU-ENOUGH", name: "Sufficient stock", reorderLevel: "5.0000" },
  { id: "disabled", sku: "SKU-DISABLED", name: "No threshold", reorderLevel: "0.0000" },
];

const warehouses = [
  { id: "main", code: "MAIN", name: "Main Warehouse" },
  { id: "overflow", code: "OVER", name: "Overflow Warehouse" },
];

function repositoryFor(organizationId: string, calls: string[] = []): LowStockRepository {
  return {
    async listProducts(requestedOrganizationId) {
      calls.push(`products:${requestedOrganizationId}`);
      return requestedOrganizationId === organizationId ? products : [];
    },
    async listWarehouses(requestedOrganizationId) {
      calls.push(`warehouses:${requestedOrganizationId}`);
      return requestedOrganizationId === organizationId ? warehouses : [];
    },
    async listBalances(requestedOrganizationId, productIds, warehouseIds) {
      calls.push(`balances:${requestedOrganizationId}`);
      assert.deepEqual(productIds, products.map((product) => product.id));
      assert.deepEqual(warehouseIds, warehouses.map((warehouse) => warehouse.id));
      if (requestedOrganizationId !== organizationId) return [];
      return [
        { productId: "below", warehouseId: "main", quantity: "8.0000", reservedQuantity: "2.0000" },
        { productId: "boundary", warehouseId: "main", quantity: "6.0000", reservedQuantity: "1.0000" },
        { productId: "enough", warehouseId: "main", quantity: "6.0000", reservedQuantity: "0.0000" },
        { productId: "boundary", warehouseId: "overflow", quantity: "5.0000", reservedQuantity: "0.0000" },
        { productId: "enough", warehouseId: "overflow", quantity: "6.0000", reservedQuantity: "0.0000" },
      ];
    },
  };
}

test("low-stock detection uses available stock, includes zero balances, and excludes the boundary", async () => {
  const result = await listLowStock(repositoryFor("org-a"), "org-a");

  assert.deepEqual(result, [
    {
      productId: "below",
      sku: "SKU-BELOW",
      productName: "Below threshold",
      warehouseId: "main",
      warehouseCode: "MAIN",
      warehouseName: "Main Warehouse",
      availableQuantity: "6.0000",
      reorderLevel: "10.0000",
      suggestedReorderQuantity: "4.0000",
    },
    {
      productId: "below",
      sku: "SKU-BELOW",
      productName: "Below threshold",
      warehouseId: "overflow",
      warehouseCode: "OVER",
      warehouseName: "Overflow Warehouse",
      availableQuantity: "0.0000",
      reorderLevel: "10.0000",
      suggestedReorderQuantity: "10.0000",
    },
  ]);
});

test("low-stock repository access is scoped to the requested organization", async () => {
  const calls: string[] = [];
  const result = await listLowStock(repositoryFor("org-a", calls), "org-b");

  assert.deepEqual(result, []);
  assert.deepEqual(calls, ["products:org-b", "warehouses:org-b"]);
});

function tenant(permissions: string[]): TenantContext {
  return {
    user: { id: "user-a", email: "a@example.test", name: null, emailVerified: true, image: null },
    session: { id: "session-a", token: "token-a", expiresAt: new Date("2027-01-01T00:00:00Z"), userId: "user-a" },
    organization: { id: "org-a", name: "Org A", slug: "org-a", status: "ACTIVE" },
    membership: { id: "membership-a", organizationId: "org-a", userId: "user-a", status: "ACTIVE" },
    roles: [],
    permissions: new Set(permissions),
  };
}

test("low-stock endpoint requires report and inventory permissions and uses authenticated tenant", async () => {
  let current = tenant(["report:read", "inventory:read"]);
  const requestedOrganizations: string[] = [];
  const handlers = createLowStockHandlers({
    authorize: async (requirement: PermissionRequirement) => {
      if (requirement.allOf?.some((permission) => !current.permissions.has(permission))) {
        throw new ForbiddenError("The current tenant is missing a required permission.");
      }
      return current;
    },
    list: async (organizationId) => {
      requestedOrganizations.push(organizationId);
      return [];
    },
  });

  const response = await handlers.getLowStockItems(
    new Request("https://example.test/api/v1/reports/inventory/low-stock"),
  );
  assert.equal(response.status, 200);
  assert.deepEqual(requestedOrganizations, ["org-a"]);

  current = tenant(["inventory:read"]);
  const forbidden = await handlers.getLowStockItems(
    new Request("https://example.test/api/v1/reports/inventory/low-stock"),
  );
  assert.equal(forbidden.status, 403);
  assert.deepEqual(requestedOrganizations, ["org-a"]);
});

test("product reorder levels accept zero and reject negatives or more than four decimals", () => {
  assert.equal(createProductSchema.parse({ sku: "SKU-1", name: "One", reorderLevel: "0" }).ok, true);
  assert.equal(updateProductSchema.parse({ reorderLevel: "0.1250" }).ok, true);
  assert.equal(updateProductSchema.parse({ reorderLevel: "-1" }).ok, false);
  assert.equal(updateProductSchema.parse({ reorderLevel: "1.00001" }).ok, false);
});

test("product create and update persist the configured reorder level", async () => {
  let stored: ProductRecord | null = null;
  const tx: ProductTx = {
    auditLog: { create: async () => ({ id: "audit-1" }) },
    category: { findFirst: async () => null },
    product: {
      findFirst: async ({ where }) => {
        if (!stored || stored.organizationId !== where.organizationId) return null;
        if (where.id && stored.id !== where.id) return null;
        if (where.sku && stored.sku !== where.sku) return null;
        if (where.NOT?.id === stored.id) return null;
        return stored;
      },
      create: async ({ data }) => {
        stored = { id: "product-a", ...data, createdAt: new Date(), updatedAt: new Date() };
        return stored;
      },
      update: async ({ data }) => {
        assert.ok(stored);
        stored = { ...stored, ...data, updatedAt: new Date() };
        return stored;
      },
      delete: async () => undefined,
    },
    inventoryBalance: { count: async () => 0 },
    stockMovement: { count: async () => 0 },
  };

  const created = await createProductWithTx(tx, "org-a", "user-a", {
    sku: "SKU-A",
    name: "Product A",
    reorderLevel: "8.5000",
  });
  assert.equal(String(created.reorderLevel), "8.5000");

  const updated = await updateProductWithTx(tx, "org-a", "user-a", created.id, {
    reorderLevel: "12.7500",
  });
  assert.equal(String(updated.reorderLevel), "12.7500");
});
