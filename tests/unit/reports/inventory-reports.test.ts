import assert from "node:assert/strict";
import test from "node:test";
import { Decimal } from "../../../src/generated/prisma-client/internal/prismaNamespace.ts";
import { assertPermissionRequirement } from "../../../src/server/middleware/authorize.ts";
import { createInventoryReportHandlers } from "../../../src/server/modules/reports/inventory-reports.handlers.ts";
import {
  parseRequiredUtcRange,
} from "../../../src/server/modules/reports/inventory-reports.schemas.ts";
import {
  listCurrentBalancesReport,
  listProductStockReport,
  listStockMovementReport,
  listWarehouseStockReport,
  summarizeStockMovements,
  type InventoryReportBalanceRow,
  type InventoryReportMovementRow,
  type InventoryReportRepository,
} from "../../../src/server/modules/reports/inventory-reports.service.ts";
import { NotFoundError } from "../../../src/server/shared/errors/app-error.ts";
import type { TenantContext } from "../../../src/types/auth.ts";
import type { PermissionRequirement } from "../../../src/types/permission.ts";

const reportRange = parseRequiredUtcRange({
  start: "2026-12-01T00:00:00Z",
  end: "2026-12-02T00:00:00Z",
});

const balanceRows: InventoryReportBalanceRow[] = [
  {
    organizationId: "org-1",
    productId: "product-1",
    warehouseId: "warehouse-1",
    quantity: new Decimal("10.1250"),
    reservedQuantity: new Decimal("2.0001"),
    updatedAt: new Date("2026-12-01T12:00:00Z"),
    product: { id: "product-1", sku: "SKU-1", name: "Widget", status: "ACTIVE" },
    warehouse: { id: "warehouse-1", code: "WH-1", name: "Main", isActive: true },
  },
  {
    organizationId: "org-1",
    productId: "product-2",
    warehouseId: "warehouse-1",
    quantity: new Decimal("3.5000"),
    reservedQuantity: new Decimal("1.0000"),
    updatedAt: new Date("2026-12-01T13:00:00Z"),
    product: { id: "product-2", sku: "SKU-2", name: "Gadget", status: "ACTIVE" },
    warehouse: { id: "warehouse-1", code: "WH-1", name: "Main", isActive: true },
  },
  {
    organizationId: "org-2",
    productId: "product-foreign",
    warehouseId: "warehouse-foreign",
    quantity: new Decimal("99.0000"),
    reservedQuantity: new Decimal("0"),
    updatedAt: new Date("2026-12-01T14:00:00Z"),
    product: { id: "product-foreign", sku: "SKU-X", name: "Foreign", status: "ACTIVE" },
    warehouse: { id: "warehouse-foreign", code: "WH-X", name: "Other", isActive: true },
  },
];

const movementRows: InventoryReportMovementRow[] = [
  movement("movement-in", "org-1", "IN", "2.2500", "2026-12-01T00:00:00Z"),
  movement("movement-out", "org-1", "OUT", "1.1250", "2026-12-01T23:59:59Z"),
  movement("movement-end", "org-1", "IN", "50.0000", "2026-12-02T00:00:00Z"),
  movement("movement-other-org", "org-2", "IN", "99.0000", "2026-12-01T12:00:00Z"),
];

function movement(id: string, organizationId: string, direction: "IN" | "OUT", quantity: string, occurredAt: string): InventoryReportMovementRow {
  return {
    id,
    organizationId,
    productId: organizationId === "org-1" ? "product-1" : "product-foreign",
    warehouseId: organizationId === "org-1" ? "warehouse-1" : "warehouse-foreign",
    type: direction === "IN" ? "INBOUND" : "OUTBOUND",
    direction,
    quantity: new Decimal(quantity),
    balanceAfter: new Decimal("10"),
    reference: null,
    note: null,
    occurredAt: new Date(occurredAt),
    product: { id: "p", sku: "SKU", name: "Widget" },
    warehouse: { id: "w", code: "WH", name: "Main" },
  };
}

const repository: InventoryReportRepository = {
  async findProduct(organizationId, productId) {
    return balanceRows.some((row) => row.organizationId === organizationId && row.productId === productId)
      ? { id: productId }
      : null;
  },
  async findWarehouse(organizationId, warehouseId) {
    return balanceRows.some((row) => row.organizationId === organizationId && row.warehouseId === warehouseId)
      ? { id: warehouseId }
      : null;
  },
  async findBalances(input) {
    return balanceRows
      .filter((row) => row.organizationId === input.organizationId)
      .filter((row) => !input.productId || row.productId === input.productId)
      .filter((row) => !input.warehouseId || row.warehouseId === input.warehouseId)
      .filter((row) => input.includeZero || row.quantity.gt(0))
      .sort((a, b) => a.productId.localeCompare(b.productId) || a.warehouseId.localeCompare(b.warehouseId))
      .slice(input.skip, input.skip + input.take);
  },
  async countBalances(input) {
    return balanceRows
      .filter((row) => row.organizationId === input.organizationId)
      .filter((row) => !input.productId || row.productId === input.productId)
      .filter((row) => !input.warehouseId || row.warehouseId === input.warehouseId)
      .filter((row) => input.includeZero || row.quantity.gt(0)).length;
  },
  async groupBalancesByProduct(input) {
    const selected = balanceRows.filter((row) => row.organizationId === input.organizationId)
      .filter((row) => !input.productId || row.productId === input.productId)
      .filter((row) => !input.warehouseId || row.warehouseId === input.warehouseId)
      .filter((row) => input.includeZero || row.quantity.gt(0));
    const items = selected.map((row) => ({
      productId: row.productId,
      sku: row.product.sku,
      name: row.product.name,
      status: row.product.status,
      quantity: row.quantity,
      reservedQuantity: row.reservedQuantity,
    })).sort((left, right) => (input.sortBy === "sku" ? left.sku.localeCompare(right.sku) : input.sortBy === "productId" ? left.productId.localeCompare(right.productId) : left.name.localeCompare(right.name)) || left.productId.localeCompare(right.productId));
    return { total: items.length, items: items.slice(input.skip, input.skip + input.take) };
  },
  async groupBalancesByWarehouse(input) {
    const selected = balanceRows.filter((row) => row.organizationId === input.organizationId)
      .filter((row) => !input.productId || row.productId === input.productId)
      .filter((row) => !input.warehouseId || row.warehouseId === input.warehouseId)
      .filter((row) => input.includeZero || row.quantity.gt(0));
    const grouped = new Map<string, (typeof selected)[number]>();
    for (const row of selected) {
      const current = grouped.get(row.warehouseId);
      if (current) {
        current.quantity = current.quantity.plus(row.quantity);
        current.reservedQuantity = current.reservedQuantity.plus(row.reservedQuantity);
      } else {
        grouped.set(row.warehouseId, { ...row });
      }
    }
    const items = [...grouped.values()].map((row) => ({
      warehouseId: row.warehouseId,
      code: row.warehouse.code,
      name: row.warehouse.name,
      isActive: row.warehouse.isActive,
      quantity: row.quantity,
      reservedQuantity: row.reservedQuantity,
    })).sort((left, right) => (input.sortBy === "code" ? left.code.localeCompare(right.code) : input.sortBy === "warehouseId" ? left.warehouseId.localeCompare(right.warehouseId) : left.name.localeCompare(right.name)) || left.warehouseId.localeCompare(right.warehouseId));
    return { total: items.length, items: items.slice(input.skip, input.skip + input.take) };
  },
  async findMovements(input) {
    return movementRows.filter((row) => matchesMovement(row, input))
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime() || a.id.localeCompare(b.id))
      .slice(input.skip, input.skip + input.take);
  },
  async countMovements(input) {
    return movementRows.filter((row) => matchesMovement(row, input)).length;
  },
  async aggregateMovements(input) {
    const rows = movementRows.filter((row) => matchesMovement(row, input));
    return {
      count: rows.length,
      quantity: rows.reduce((sum, row) => sum.plus(row.quantity), new Decimal(0)),
    };
  },
};

function matchesMovement(row: InventoryReportMovementRow, input: {
  organizationId: string;
  productId?: string;
  warehouseId?: string;
  type?: string;
  direction?: string;
  range?: { start: Date; end: Date };
}) {
  return row.organizationId === input.organizationId &&
    (!input.productId || row.productId === input.productId) &&
    (!input.warehouseId || row.warehouseId === input.warehouseId) &&
    (!input.type || row.type === input.type) &&
    (!input.direction || row.direction === input.direction) &&
    (!input.range || (row.occurredAt >= input.range.start && row.occurredAt < input.range.end));
}

function tenant(permissions: string[]): TenantContext {
  return {
    user: { id: "user-1", email: "user@example.test", name: "User", emailVerified: true, image: null },
    session: { id: "session-1", token: "token-1", userId: "user-1", expiresAt: new Date("2027-01-01T00:00:00Z") },
    organization: { id: "org-1", name: "Org 1", slug: "org-1", status: "ACTIVE" },
    membership: { id: "membership-1", organizationId: "org-1", userId: "user-1", status: "ACTIVE" },
    roles: [],
    permissions: new Set(permissions),
  };
}

test("balance, product, and warehouse reports calculate available stock with Decimal precision and scope organization", async () => {
  const balanceResult = await listCurrentBalancesReport(repository, "org-1", {
    page: 1, pageSize: 20, skip: 0, take: 20, sortBy: "productId", sortOrder: "asc", includeZero: true,
  });
  assert.equal(balanceResult.meta.total, 2);
  assert.equal(balanceResult.items[0]?.availableQuantity, "8.1249");

  const productResult = await listProductStockReport(repository, "org-1", {
    page: 1, pageSize: 20, skip: 0, take: 20, sortBy: "name", sortOrder: "asc", includeZero: true,
  });
  assert.equal(productResult.items.length, 2);
  assert.equal(productResult.items[0]?.name, "Gadget");
  assert.equal(productResult.items[1]?.availableQuantity, "8.1249");

  const warehouseResult = await listWarehouseStockReport(repository, "org-1", {
    page: 1, pageSize: 20, skip: 0, take: 20, sortBy: "name", sortOrder: "asc", includeZero: true,
  });
  assert.equal(warehouseResult.meta.total, 1);
  assert.equal(warehouseResult.items[0]?.availableQuantity, "10.6249");
});

test("movement history applies product, warehouse, type, and UTC date filters with stable pagination", async () => {
  const result = await listStockMovementReport(repository, "org-1", {
    productId: "product-1",
    warehouseId: "warehouse-1",
    type: "INBOUND",
    range: reportRange,
    page: 1,
    pageSize: 1,
    skip: 0,
    take: 1,
    sortBy: "occurredAt",
    sortOrder: "asc",
  });
  assert.equal(result.meta.total, 1);
  assert.equal(result.items[0]?.id, "movement-in");
  assert.equal(result.items[0]?.quantity, "2.2500");
});

test("movement summary filters by tenant and [start, end), and returns exact inbound, outbound, and net quantities", async () => {
  const result = await summarizeStockMovements(repository, "org-1", {
    range: reportRange,
  });
  assert.deepEqual(result, {
    movementCount: 2,
    inboundQuantity: "2.2500",
    outboundQuantity: "1.1250",
    netQuantity: "1.1250",
  });
});

test("report filters validate tenant ownership and reject malformed or reversed dates", async () => {
  await assert.rejects(
    () => listCurrentBalancesReport(repository, "org-1", {
      page: 1, pageSize: 20, skip: 0, take: 20, sortBy: "productId", sortOrder: "asc", productId: "product-foreign",
    }),
    NotFoundError,
  );
  assert.throws(() => parseRequiredUtcRange({ start: "2026-12-01", end: "2026-12-02T00:00:00Z" }));
  assert.throws(() => parseRequiredUtcRange({ start: "2026-12-03T00:00:00Z", end: "2026-12-02T00:00:00Z" }));
});

test("report handlers require both REPORT_READ and INVENTORY_READ and return pagination metadata", async () => {
  let current = tenant(["report:read", "inventory:read"]);
  const handlers = createInventoryReportHandlers({
    authorize: async (requirement: string | PermissionRequirement) => {
      assertPermissionRequirement(current, requirement);
      return current;
    },
    listBalances: (orgId, query) => listCurrentBalancesReport(repository, orgId, query),
    listProducts: (orgId, query) => listProductStockReport(repository, orgId, query),
    listWarehouses: async () => ({ items: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false } }),
    listMovements: async () => ({ items: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false } }),
    summarizeMovements: (orgId, query) => summarizeStockMovements(repository, orgId, query),
  });

  const response = await handlers.getBalances(new Request("https://example.test/api/v1/reports/inventory/balances?pageSize=1"));
  assert.equal(response.status, 200);
  const json = await response.json();
  assert.equal(json.data[0].availableQuantity, "8.1249");
  assert.equal(json.meta.total, 2);
  assert.equal(json.meta.pageSize, 1);

  current = tenant(["inventory:read"]);
  const forbidden = await handlers.getBalances(new Request("https://example.test/api/v1/reports/inventory/balances"));
  assert.equal(forbidden.status, 403);
  assert.equal((await forbidden.json()).error.code, "FORBIDDEN");
});

test("movement date-range summary requires both UTC timestamps", async () => {
  const handlers = createInventoryReportHandlers({
    authorize: async () => tenant(["report:read", "inventory:read"]),
    listBalances: async () => { throw new Error("unused"); },
    listProducts: async () => { throw new Error("unused"); },
    listWarehouses: async () => { throw new Error("unused"); },
    listMovements: async () => { throw new Error("unused"); },
    summarizeMovements: (orgId, query) => summarizeStockMovements(repository, orgId, query),
  });
  const response = await handlers.getMovementSummary(new Request("https://example.test/api/v1/reports/inventory/movements/summary?start=2026-12-01T00%3A00%3A00Z&end=2026-12-02T00%3A00%3A00Z"));
  assert.equal(response.status, 200);
  const json = await response.json();
  assert.equal(json.data.netQuantity, "1.1250");
  assert.equal(json.meta.range.end, "2026-12-02T00:00:00.000Z");
});
