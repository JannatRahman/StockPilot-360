import assert from "node:assert/strict";
import test from "node:test";
import type { ProductStatus } from "../../../src/generated/prisma-client/enums.ts";
import { Decimal } from "../../../src/generated/prisma-client/internal/prismaNamespace.ts";
import { assertPermissionRequirement } from "../../../src/server/middleware/authorize.ts";
import { createInventoryRouteHandlers } from "../../../src/server/modules/inventory/inventory.handlers.ts";
import { toDecimal } from "../../../src/server/modules/inventory/inventory.decimal.ts";
import type {
  CreateMovementInput,
  InventoryProductEntity,
  InventoryRunner,
  InventoryTx,
  InventoryWarehouseEntity,
  LockedBalanceRow,
  StoredStockMovementRow,
} from "../../../src/server/modules/inventory/inventory.persistence.ts";
import {
  adjustStockWithRunner,
  listInventoryBalancesWithRepo,
  listStockMovementsWithRepo,
  stockInWithRunner,
  stockOutWithRunner,
  type InventoryBalanceReadRepository,
  type StockMovementReadRepository,
} from "../../../src/server/modules/inventory/inventory.service.ts";
import { DEFAULT_TENANT_ROLE_TEMPLATES } from "../../../src/server/modules/permissions/permissions.service.ts";
import { createTransfersRouteHandlers } from "../../../src/server/modules/transfers/transfers.handlers.ts";
import {
  listTransfersWithRepo,
  transferStockWithRunner,
} from "../../../src/server/modules/transfers/transfers.service.ts";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../../src/server/shared/errors/app-error.ts";
import type { TenantContext } from "../../../src/types/auth.ts";
import type { PermissionKey } from "../../../src/types/permission.ts";

interface RouteTestState {
  seq: number;
  products: Map<string, InventoryProductEntity>;
  warehouses: Map<string, InventoryWarehouseEntity>;
  balances: Map<string, LockedBalanceRow>;
  movements: StoredStockMovementRow[];
  auditLogs: Array<{ organizationId: string; action: string }>;
}

function balKey(orgId: string, productId: string, warehouseId: string): string {
  return `${orgId}:${productId}:${warehouseId}`;
}

function createState(): RouteTestState {
  return {
    seq: 0,
    products: new Map([
      [
        "prod-1",
        {
          id: "prod-1",
          organizationId: "org-1",
          sku: "SKU-1",
          name: "Widget 1",
          status: "ACTIVE",
        },
      ],
      [
        "prod-org2",
        {
          id: "prod-org2",
          organizationId: "org-2",
          sku: "SKU-2",
          name: "Org2 Widget",
          status: "ACTIVE",
        },
      ],
    ]),
    warehouses: new Map([
      [
        "wh-a",
        {
          id: "wh-a",
          organizationId: "org-1",
          code: "WH-A",
          name: "Warehouse A",
          isActive: true,
        },
      ],
      [
        "wh-b",
        {
          id: "wh-b",
          organizationId: "org-1",
          code: "WH-B",
          name: "Warehouse B",
          isActive: true,
        },
      ],
      [
        "wh-org2",
        {
          id: "wh-org2",
          organizationId: "org-2",
          code: "WH-2",
          name: "Org2 Warehouse",
          isActive: true,
        },
      ],
    ]),
    balances: new Map(),
    movements: [],
    auditLogs: [],
  };
}

function createRunner(state: RouteTestState): InventoryRunner {
  return {
    async runTransaction(fn) {
      const balancesSnapshot = new Map(
        [...state.balances.entries()].map(([k, v]) => [
          k,
          {
            ...v,
            quantity: toDecimal(v.quantity),
            reservedQuantity: toDecimal(v.reservedQuantity),
          },
        ]),
      );
      const movementsSnapshot = [...state.movements];
      const auditSnapshot = [...state.auditLogs];

      const tx: InventoryTx = {
        auditLog: {
          async create({ data }) {
            state.seq += 1;
            state.auditLogs.push({
              organizationId: data.organizationId,
              action: data.action,
            });
            return { id: `audit-${state.seq}` };
          },
        },
        async findProduct(orgId, id) {
          const p = state.products.get(id);
          return p && p.organizationId === orgId ? p : null;
        },
        async findWarehouse(orgId, id) {
          const w = state.warehouses.get(id);
          return w && w.organizationId === orgId ? w : null;
        },
        async findMovementsByIdempotencyKey(orgId, key) {
          return state.movements.filter(
            (m) => m.organizationId === orgId && m.idempotencyKey === key,
          );
        },
        async ensureAndLockBalance(orgId, productId, warehouseId) {
          const k = balKey(orgId, productId, warehouseId);
          if (!state.balances.has(k)) {
            state.balances.set(k, {
              organizationId: orgId,
              productId,
              warehouseId,
              quantity: new Decimal(0),
              reservedQuantity: new Decimal(0),
              updatedAt: new Date(),
            });
          }
          return state.balances.get(k)!;
        },
        async lockExistingBalance(orgId, productId, warehouseId) {
          return state.balances.get(balKey(orgId, productId, warehouseId)) ?? null;
        },
        async findBalance(orgId, productId, warehouseId) {
          return state.balances.get(balKey(orgId, productId, warehouseId)) ?? null;
        },
        async updateBalance(orgId, productId, warehouseId, next) {
          const k = balKey(orgId, productId, warehouseId);
          const cur = state.balances.get(k)!;
          const updated: LockedBalanceRow = {
            ...cur,
            quantity: next.quantity ?? cur.quantity,
            reservedQuantity: next.reservedQuantity ?? cur.reservedQuantity,
            updatedAt: new Date(),
          };
          state.balances.set(k, updated);
          return updated;
        },
        async createMovement(input: CreateMovementInput) {
          state.seq += 1;
          const row: StoredStockMovementRow = {
            id: `mov-${state.seq}`,
            ...input,
            occurredAt: new Date(),
          };
          state.movements.push(row);
          return row;
        },
      };

      try {
        return await fn(tx);
      } catch (err) {
        state.balances = balancesSnapshot;
        state.movements = movementsSnapshot;
        state.auditLogs = auditSnapshot;
        throw err;
      }
    },
    async findMovementsByIdempotencyKey(orgId, key) {
      return state.movements.filter(
        (m) => m.organizationId === orgId && m.idempotencyKey === key,
      );
    },
    async findBalance(orgId, productId, warehouseId) {
      return state.balances.get(balKey(orgId, productId, warehouseId)) ?? null;
    },
  };
}

function makeTenant(orgId: string, roleKey: string): TenantContext {
  const tpl = DEFAULT_TENANT_ROLE_TEMPLATES.find((t) => t.key === roleKey)!;
  return {
    user: {
      id: `user-${orgId}`,
      email: `user@${orgId}.test`,
      name: "Test User",
      emailVerified: true,
      image: null,
    },
    session: {
      id: "sess-1",
      token: "tok-1",
      expiresAt: new Date(Date.now() + 60_000),
      userId: `user-${orgId}`,
    },
    organization: {
      id: orgId,
      name: `Org ${orgId}`,
      slug: orgId,
      status: "ACTIVE",
    },
    membership: {
      id: `mem-${orgId}`,
      organizationId: orgId,
      userId: `user-${orgId}`,
      status: "ACTIVE",
    },
    roles: [{ id: `role-${roleKey}`, key: tpl.key, name: tpl.name }],
    permissions: new Set(tpl.permissionKeys),
  };
}

function createHarness(state: RouteTestState) {
  const runner = createRunner(state);

  const authorize = async (
    permission: PermissionKey,
    input: { request?: Request },
  ): Promise<TenantContext> => {
    const authHeader = input.request?.headers.get("authorization");
    if (authHeader === "Bearer invalid" || !authHeader) {
      throw new UnauthorizedError("Authentication is required.");
    }
    if (authHeader === "Bearer no-org") {
      throw new ForbiddenError("No active organization membership found.");
    }

    const [, orgId = "org-1", roleKey = "inventory_manager"] =
      authHeader.split(":");
    const tenant = makeTenant(orgId, roleKey);
    assertPermissionRequirement(tenant, permission);
    return tenant;
  };

  const balanceRepo: InventoryBalanceReadRepository = {
    async findMany({ where, skip, take }) {
      const list = [...state.balances.values()]
        .filter((b) => {
          if (b.organizationId !== where.organizationId) return false;
          if (where.productId && b.productId !== where.productId) return false;
          if (where.warehouseId && b.warehouseId !== where.warehouseId) return false;
          return true;
        })
        .map((b) => ({
          ...b,
          product: {
            id: b.productId,
            sku: state.products.get(b.productId)!.sku,
            name: state.products.get(b.productId)!.name,
            status: state.products.get(b.productId)!.status as ProductStatus,
          },
          warehouse: {
            id: b.warehouseId,
            code: state.warehouses.get(b.warehouseId)!.code,
            name: state.warehouses.get(b.warehouseId)!.name,
            isActive: state.warehouses.get(b.warehouseId)!.isActive,
          },
        }));
      return list.slice(skip, skip + take);
    },
    async count({ where }) {
      return [...state.balances.values()].filter((b) => {
        if (b.organizationId !== where.organizationId) return false;
        if (where.productId && b.productId !== where.productId) return false;
        if (where.warehouseId && b.warehouseId !== where.warehouseId) return false;
        return true;
      }).length;
    },
    async findUnique() {
      return null;
    },
  };

  const movementRepo: StockMovementReadRepository = {
    async findMany({ where, skip, take }) {
      const list = state.movements
        .filter((m) => {
          if (m.organizationId !== where.organizationId) return false;
          if (where.productId && m.productId !== where.productId) return false;
          if (where.warehouseId && m.warehouseId !== where.warehouseId) return false;
          if (typeof where.type === "string" && m.type !== where.type) return false;
          if (
            typeof where.type === "object" &&
            where.type !== null &&
            "in" in where.type &&
            Array.isArray((where.type as { in: string[] }).in) &&
            !(where.type as { in: string[] }).in.includes(m.type)
          ) {
            return false;
          }
          if (where.direction && m.direction !== where.direction) return false;
          return true;
        })
        .map((m) => ({
          ...m,
          product: {
            id: m.productId,
            sku: state.products.get(m.productId)!.sku,
            name: state.products.get(m.productId)!.name,
          },
          warehouse: {
            id: m.warehouseId,
            code: state.warehouses.get(m.warehouseId)!.code,
            name: state.warehouses.get(m.warehouseId)!.name,
          },
          createdBy: { id: m.createdByUserId ?? "u", name: "Test", email: "t@t" },
        }));
      return list.slice(skip, skip + take);
    },
    async count({ where }) {
      return state.movements.filter((m) => {
        if (m.organizationId !== where.organizationId) return false;
        if (typeof where.type === "string" && m.type !== where.type) return false;
        return true;
      }).length;
    },
  };

  const inventory = createInventoryRouteHandlers({
    authorize,
    listBalances: (t, q) =>
      listInventoryBalancesWithRepo(balanceRepo, t.organization.id, q),
    listMovements: (t, q) =>
      listStockMovementsWithRepo(movementRepo, t.organization.id, q),
    stockIn: (t, input) =>
      stockInWithRunner(runner, t.organization.id, t.user.id, input),
    stockOut: (t, input) =>
      stockOutWithRunner(runner, t.organization.id, t.user.id, input),
    adjustStock: (t, input) =>
      adjustStockWithRunner(runner, t.organization.id, t.user.id, input),
  });

  const transfers = createTransfersRouteHandlers({
    authorize,
    listTransfers: (t, q) =>
      listTransfersWithRepo(movementRepo, t.organization.id, q),
    transferStock: (t, input) =>
      transferStockWithRunner(runner, t.organization.id, t.user.id, input),
  });

  return { inventory, transfers };
}

test("inventory, movement, adjustment, and transfer routes handle full happy path and idempotency replay", async () => {
  const state = createState();
  const { inventory, transfers } = createHarness(state);
  const auth = "Bearer:org-1:inventory_manager";

  // 1. POST /api/v1/stock-movements (INBOUND with Idempotency-Key header)
  const inRes = await inventory.postStockMovement(
    new Request("https://example.test/api/v1/stock-movements", {
      method: "POST",
      headers: {
        authorization: auth,
        "content-type": "application/json",
        "idempotency-key": "req-in-1",
      },
      body: JSON.stringify({
        productId: "prod-1",
        warehouseId: "wh-a",
        type: "INBOUND",
        quantity: "25.5",
        reference: "PO-10",
      }),
    }),
  );
  assert.equal(inRes.status, 201);
  const inJson = await inRes.json();
  assert.equal(inJson.ok, true);
  assert.equal(inJson.data.replayed, false);
  assert.equal(inJson.data.balance.quantity, "25.5000");

  // Replay with same Idempotency-Key returns 200 and replayed: true
  const replayRes = await inventory.postStockMovement(
    new Request("https://example.test/api/v1/stock-movements", {
      method: "POST",
      headers: {
        authorization: auth,
        "content-type": "application/json",
        "idempotency-key": "req-in-1",
      },
      body: JSON.stringify({
        productId: "prod-1",
        warehouseId: "wh-a",
        type: "INBOUND",
        quantity: "25.5",
        reference: "PO-10",
      }),
    }),
  );
  assert.equal(replayRes.status, 200);
  const replayJson = await replayRes.json();
  assert.equal(replayJson.data.replayed, true);
  assert.equal(replayJson.data.movement.id, inJson.data.movement.id);

  // 2. POST /api/v1/stock-movements (OUTBOUND)
  const outRes = await inventory.postStockMovement(
    new Request("https://example.test/api/v1/stock-movements", {
      method: "POST",
      headers: { authorization: auth, "content-type": "application/json" },
      body: JSON.stringify({
        productId: "prod-1",
        warehouseId: "wh-a",
        type: "OUTBOUND",
        quantity: "5.5",
      }),
    }),
  );
  assert.equal(outRes.status, 201);
  const outJson = await outRes.json();
  assert.equal(outJson.data.balance.quantity, "20.0000");

  // 3. POST & GET /api/v1/stock-adjustments
  const adjRes = await inventory.postStockAdjustment(
    new Request("https://example.test/api/v1/stock-adjustments", {
      method: "POST",
      headers: { authorization: auth, "content-type": "application/json" },
      body: JSON.stringify({
        productId: "prod-1",
        warehouseId: "wh-a",
        direction: "OUT",
        quantity: "2",
        note: "Cycle count variance",
      }),
    }),
  );
  assert.equal(adjRes.status, 201);
  const adjJson = await adjRes.json();
  assert.equal(adjJson.data.balance.quantity, "18.0000");

  const getAdjRes = await inventory.getStockAdjustments(
    new Request("https://example.test/api/v1/stock-adjustments", {
      headers: { authorization: auth },
    }),
  );
  assert.equal(getAdjRes.status, 200);
  const getAdjJson = await getAdjRes.json();
  assert.equal(getAdjJson.ok, true);
  assert.equal(getAdjJson.data.length, 1);
  assert.equal(getAdjJson.data[0].type, "ADJUSTMENT");

  // 4. POST & GET /api/v1/transfers
  const trfRes = await transfers.postTransfer(
    new Request("https://example.test/api/v1/transfers", {
      method: "POST",
      headers: {
        authorization: auth,
        "content-type": "application/json",
        "idempotency-key": "trf-1",
      },
      body: JSON.stringify({
        sourceWarehouseId: "wh-a",
        destinationWarehouseId: "wh-b",
        productId: "prod-1",
        quantity: "8",
      }),
    }),
  );
  assert.equal(trfRes.status, 201);
  const trfJson = await trfRes.json();
  assert.equal(trfJson.data.sourceBalance.quantity, "10.0000");
  assert.equal(trfJson.data.destinationBalance.quantity, "8.0000");

  const getTrfRes = await transfers.getTransfers(
    new Request("https://example.test/api/v1/transfers", {
      headers: { authorization: auth },
    }),
  );
  assert.equal(getTrfRes.status, 200);
  const getTrfJson = await getTrfRes.json();
  assert.equal(getTrfJson.data.length, 2);

  // 5. GET /api/v1/inventory & GET /api/v1/stock-movements
  const invRes = await inventory.getInventory(
    new Request("https://example.test/api/v1/inventory?warehouseId=wh-b", {
      headers: { authorization: auth },
    }),
  );
  assert.equal(invRes.status, 200);
  const invJson = await invRes.json();
  assert.equal(invJson.data.length, 1);
  assert.equal(invJson.data[0].quantity, "8.0000");
  assert.equal(invJson.meta.total, 1);

  const movRes = await inventory.getStockMovements(
    new Request("https://example.test/api/v1/stock-movements", {
      headers: { authorization: auth },
    }),
  );
  assert.equal(movRes.status, 200);
  const movJson = await movRes.json();
  assert.equal(movJson.data.length, 5);
});

test("routes enforce authentication, tenant context, permissions, and tenant isolation", async () => {
  const state = createState();
  const { inventory, transfers } = createHarness(state);

  // Missing auth -> 401
  const unauthRes = await inventory.getInventory(
    new Request("https://example.test/api/v1/inventory"),
  );
  assert.equal(unauthRes.status, 401);
  assert.equal((await unauthRes.json()).error.code, "UNAUTHORIZED");

  // Missing tenant membership -> 403
  const noOrgRes = await inventory.getInventory(
    new Request("https://example.test/api/v1/inventory", {
      headers: { authorization: "Bearer no-org" },
    }),
  );
  assert.equal(noOrgRes.status, 403);
  assert.equal((await noOrgRes.json()).error.code, "FORBIDDEN");

  // Insufficient permission (viewer_auditor cannot adjust or transfer) -> 403
  const viewerAdjRes = await inventory.postStockAdjustment(
    new Request("https://example.test/api/v1/stock-adjustments", {
      method: "POST",
      headers: {
        authorization: "Bearer:org-1:viewer_auditor",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        productId: "prod-1",
        warehouseId: "wh-a",
        direction: "IN",
        quantity: "1",
        note: "Test",
      }),
    }),
  );
  assert.equal(viewerAdjRes.status, 403);

  const procTrfRes = await transfers.postTransfer(
    new Request("https://example.test/api/v1/transfers", {
      method: "POST",
      headers: {
        authorization: "Bearer:org-1:procurement_officer",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sourceWarehouseId: "wh-a",
        destinationWarehouseId: "wh-b",
        productId: "prod-1",
        quantity: "1",
      }),
    }),
  );
  assert.equal(procTrfRes.status, 403);

  // Cross-tenant product/warehouse -> 404 NotFoundError
  const crossOrgRes = await inventory.postStockMovement(
    new Request("https://example.test/api/v1/stock-movements", {
      method: "POST",
      headers: {
        authorization: "Bearer:org-1:inventory_manager",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        productId: "prod-org2",
        warehouseId: "wh-a",
        type: "INBOUND",
        quantity: "5",
      }),
    }),
  );
  assert.equal(crossOrgRes.status, 404);
  assert.equal((await crossOrgRes.json()).error.code, "NOT_FOUND");
});

test("routes return standardized 400 validation errors and 409 conflict errors", async () => {
  const state = createState();
  const { inventory, transfers } = createHarness(state);
  const auth = "Bearer:org-1:inventory_manager";

  // Malformed JSON -> 400 BAD_REQUEST
  const badJsonRes = await inventory.postStockMovement(
    new Request("https://example.test/api/v1/stock-movements", {
      method: "POST",
      headers: { authorization: auth, "content-type": "application/json" },
      body: "{bad-json",
    }),
  );
  assert.equal(badJsonRes.status, 400);
  assert.equal((await badJsonRes.json()).error.code, "BAD_REQUEST");

  // Invalid quantity -> 400 VALIDATION_ERROR
  const zeroQtyRes = await inventory.postStockMovement(
    new Request("https://example.test/api/v1/stock-movements", {
      method: "POST",
      headers: { authorization: auth, "content-type": "application/json" },
      body: JSON.stringify({
        productId: "prod-1",
        warehouseId: "wh-a",
        type: "INBOUND",
        quantity: "0",
      }),
    }),
  );
  assert.equal(zeroQtyRes.status, 400);
  assert.equal((await zeroQtyRes.json()).error.code, "VALIDATION_ERROR");

  // Header vs body Idempotency-Key mismatch -> 400 VALIDATION_ERROR
  const keyMismatchRes = await inventory.postStockMovement(
    new Request("https://example.test/api/v1/stock-movements", {
      method: "POST",
      headers: {
        authorization: auth,
        "content-type": "application/json",
        "idempotency-key": "header-key",
      },
      body: JSON.stringify({
        productId: "prod-1",
        warehouseId: "wh-a",
        type: "INBOUND",
        quantity: "1",
        idempotencyKey: "body-key",
      }),
    }),
  );
  assert.equal(keyMismatchRes.status, 400);
  assert.equal((await keyMismatchRes.json()).error.code, "VALIDATION_ERROR");

  // Insufficient stock -> 409 CONFLICT
  const insufficientRes = await inventory.postStockMovement(
    new Request("https://example.test/api/v1/stock-movements", {
      method: "POST",
      headers: { authorization: auth, "content-type": "application/json" },
      body: JSON.stringify({
        productId: "prod-1",
        warehouseId: "wh-a",
        type: "OUTBOUND",
        quantity: "5",
      }),
    }),
  );
  assert.equal(insufficientRes.status, 409);
  assert.equal((await insufficientRes.json()).error.code, "CONFLICT");

  // Idempotency key reuse with different parameters -> 409 CONFLICT
  await inventory.postStockMovement(
    new Request("https://example.test/api/v1/stock-movements", {
      method: "POST",
      headers: {
        authorization: auth,
        "content-type": "application/json",
        "idempotency-key": "dup-key",
      },
      body: JSON.stringify({
        productId: "prod-1",
        warehouseId: "wh-a",
        type: "INBOUND",
        quantity: "5",
      }),
    }),
  );

  const conflictRes = await transfers.postTransfer(
    new Request("https://example.test/api/v1/transfers", {
      method: "POST",
      headers: {
        authorization: auth,
        "content-type": "application/json",
        "idempotency-key": "dup-key",
      },
      body: JSON.stringify({
        sourceWarehouseId: "wh-a",
        destinationWarehouseId: "wh-b",
        productId: "prod-1",
        quantity: "2",
      }),
    }),
  );
  assert.equal(conflictRes.status, 409);
  assert.equal((await conflictRes.json()).error.code, "CONFLICT");
});
