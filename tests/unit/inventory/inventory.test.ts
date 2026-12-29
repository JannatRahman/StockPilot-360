import assert from "node:assert/strict";
import test from "node:test";
import type {
  ProductStatus,
  StockMovementDirection,
  StockMovementType,
} from "../../../src/generated/prisma-client/enums.ts";
import { Decimal } from "../../../src/generated/prisma-client/internal/prismaNamespace.ts";
import { PERMISSIONS } from "../../../src/lib/permissions.ts";
import { assertPermission } from "../../../src/server/middleware/authorize.ts";
import {
  formatDecimal,
  parsePositiveQuantity,
  toDecimal,
} from "../../../src/server/modules/inventory/inventory.decimal.ts";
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
  getInventoryBalanceWithRepo,
  listInventoryBalancesWithRepo,
  listStockMovementsWithRepo,
  releaseReservedStockWithRunner,
  reserveStockWithRunner,
  stockInWithRunner,
  stockOutWithRunner,
  type InventoryBalanceReadRepository,
  type StockMovementReadRepository,
} from "../../../src/server/modules/inventory/inventory.service.ts";
import { DEFAULT_TENANT_ROLE_TEMPLATES } from "../../../src/server/modules/permissions/permissions.service.ts";
import { transferStockWithRunner } from "../../../src/server/modules/transfers/transfers.service.ts";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../../src/server/shared/errors/app-error.ts";
import { mapErrorToAppError } from "../../../src/server/shared/errors/error-handler.ts";
import { parsePaginationParams } from "../../../src/server/shared/utils/pagination.ts";
import type { TenantContext } from "../../../src/types/auth.ts";

interface InMemoryInventoryState {
  seq: number;
  products: Map<string, InventoryProductEntity>;
  warehouses: Map<string, InventoryWarehouseEntity>;
  balances: Map<string, LockedBalanceRow>;
  movements: StoredStockMovementRow[];
  auditLogs: Array<{
    organizationId: string;
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadata?: unknown;
  }>;
  lockOrderLog: string[];
  injectFailureOnSecondUpdate?: boolean;
}

function balanceKey(orgId: string, productId: string, warehouseId: string): string {
  return `${orgId}:${productId}:${warehouseId}`;
}

function cloneState(state: InMemoryInventoryState): {
  balances: Map<string, LockedBalanceRow>;
  movements: StoredStockMovementRow[];
  auditLogs: typeof state.auditLogs;
} {
  const balances = new Map<string, LockedBalanceRow>();
  for (const [k, v] of state.balances.entries()) {
    balances.set(k, {
      ...v,
      quantity: toDecimal(v.quantity),
      reservedQuantity: toDecimal(v.reservedQuantity),
    });
  }
  return {
    balances,
    movements: state.movements.map((m) => ({
      ...m,
      quantity: toDecimal(m.quantity),
      balanceAfter: toDecimal(m.balanceAfter),
    })),
    auditLogs: [...state.auditLogs],
  };
}

function createInMemoryState(): InMemoryInventoryState {
  const state: InMemoryInventoryState = {
    seq: 0,
    products: new Map(),
    warehouses: new Map(),
    balances: new Map(),
    movements: [],
    auditLogs: [],
    lockOrderLog: [],
  };

  state.products.set("prod-1", {
    id: "prod-1",
    organizationId: "org-1",
    sku: "SKU-1",
    name: "Widget One",
    status: "ACTIVE",
  });
  state.products.set("prod-arch", {
    id: "prod-arch",
    organizationId: "org-1",
    sku: "SKU-ARCH",
    name: "Archived Widget",
    status: "ARCHIVED",
  });
  state.products.set("prod-org2", {
    id: "prod-org2",
    organizationId: "org-2",
    sku: "SKU-1",
    name: "Org 2 Widget",
    status: "ACTIVE",
  });

  state.warehouses.set("wh-a", {
    id: "wh-a",
    organizationId: "org-1",
    code: "WH-A",
    name: "Warehouse A",
    isActive: true,
  });
  state.warehouses.set("wh-b", {
    id: "wh-b",
    organizationId: "org-1",
    code: "WH-B",
    name: "Warehouse B",
    isActive: true,
  });
  state.warehouses.set("wh-inactive", {
    id: "wh-inactive",
    organizationId: "org-1",
    code: "WH-OLD",
    name: "Inactive Warehouse",
    isActive: false,
  });
  state.warehouses.set("wh-org2", {
    id: "wh-org2",
    organizationId: "org-2",
    code: "WH-A",
    name: "Org 2 Warehouse",
    isActive: true,
  });

  return state;
}

function createTxOnState(
  state: InMemoryInventoryState,
  options?: { simulateMovementRaceP2002?: boolean },
): InventoryTx {
  let balanceUpdatesInTx = 0;

  return {
    auditLog: {
      async create({ data }) {
        state.seq += 1;
        state.auditLogs.push(data);
        return { id: `audit-${state.seq}` };
      },
    },

    async findProduct(organizationId, productId) {
      const p = state.products.get(productId);
      return p && p.organizationId === organizationId ? p : null;
    },

    async findWarehouse(organizationId, warehouseId) {
      const w = state.warehouses.get(warehouseId);
      return w && w.organizationId === organizationId ? w : null;
    },

    async findMovementsByIdempotencyKey(organizationId, idempotencyKey) {
      return state.movements.filter(
        (m) => m.organizationId === organizationId && m.idempotencyKey === idempotencyKey,
      );
    },

    async ensureAndLockBalance(organizationId, productId, warehouseId) {
      const key = balanceKey(organizationId, productId, warehouseId);
      if (!state.balances.has(key)) {
        state.balances.set(key, {
          organizationId,
          productId,
          warehouseId,
          quantity: new Decimal(0),
          reservedQuantity: new Decimal(0),
          updatedAt: new Date(),
        });
      }
      state.lockOrderLog.push(warehouseId);
      return state.balances.get(key)!;
    },

    async lockExistingBalance(organizationId, productId, warehouseId) {
      state.lockOrderLog.push(warehouseId);
      const key = balanceKey(organizationId, productId, warehouseId);
      return state.balances.get(key) ?? null;
    },

    async findBalance(organizationId, productId, warehouseId) {
      const key = balanceKey(organizationId, productId, warehouseId);
      return state.balances.get(key) ?? null;
    },

    async updateBalance(organizationId, productId, warehouseId, next) {
      balanceUpdatesInTx += 1;
      if (state.injectFailureOnSecondUpdate && balanceUpdatesInTx === 2) {
        throw new Error("Simulated transient DB failure after first update");
      }

      const key = balanceKey(organizationId, productId, warehouseId);
      const existing = state.balances.get(key)!;
      const updated: LockedBalanceRow = {
        ...existing,
        quantity: next.quantity ?? existing.quantity,
        reservedQuantity: next.reservedQuantity ?? existing.reservedQuantity,
        updatedAt: new Date(),
      };

      // Enforce DB CHECK invariants inside mock
      if (
        updated.quantity.lt(0) ||
        updated.reservedQuantity.lt(0) ||
        updated.reservedQuantity.gt(updated.quantity)
      ) {
        throw Object.assign(new Error("CHECK constraint failed"), { code: "23514" });
      }

      state.balances.set(key, updated);
      return updated;
    },

    async createMovement(input: CreateMovementInput) {
      if (input.quantity.lte(0)) {
        throw Object.assign(new Error("StockMovement_quantity_positive"), {
          code: "23514",
        });
      }

      if (input.idempotencyKey !== null) {
        const duplicate = state.movements.some(
          (m) =>
            m.organizationId === input.organizationId &&
            m.idempotencyKey === input.idempotencyKey &&
            m.type === input.type,
        );
        if (duplicate || options?.simulateMovementRaceP2002) {
          throw Object.assign(new Error("Unique constraint failed"), {
            code: "P2002",
            meta: { target: ["organizationId", "idempotencyKey", "type"] },
          });
        }
      }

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
}

function createInMemoryRunner(state: InMemoryInventoryState): InventoryRunner {
  return {
    async runTransaction(fn) {
      const snapshot = cloneState(state);
      try {
        return await fn(createTxOnState(state));
      } catch (error) {
        // Full ACID rollback on failure
        state.balances = snapshot.balances;
        state.movements = snapshot.movements;
        state.auditLogs = snapshot.auditLogs;
        throw error;
      }
    },
    async findMovementsByIdempotencyKey(organizationId, idempotencyKey) {
      return state.movements.filter(
        (m) => m.organizationId === organizationId && m.idempotencyKey === idempotencyKey,
      );
    },
    async findBalance(organizationId, productId, warehouseId) {
      return state.balances.get(balanceKey(organizationId, productId, warehouseId)) ?? null;
    },
  };
}

function makeTenantContext(roleKey: string): TenantContext {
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

test("Stock In, Stock Out, and Increasing/Decreasing Adjustments track accurate balanceAfter and audit logs", async () => {
  const state = createInMemoryState();
  const runner = createInMemoryRunner(state);

  const opening = await stockInWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    quantity: "10.1234",
    type: "OPENING",
    reference: "OPEN-1",
  });
  assert.equal(opening.replayed, false);
  assert.equal(opening.movement.type, "OPENING");
  assert.equal(opening.movement.direction, "IN");
  assert.equal(opening.movement.balanceAfter, "10.1234");
  assert.equal(opening.movement.createdByUserId, "user-1");
  assert.equal(opening.balance.quantity, "10.1234");
  assert.equal(opening.balance.availableQuantity, "10.1234");

  const inbound = await stockInWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    quantity: "0.8766",
  });
  assert.equal(inbound.movement.type, "INBOUND");
  assert.equal(inbound.movement.balanceAfter, "11.0000");

  const outbound = await stockOutWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    quantity: "3.25",
    reference: "SO-100",
  });
  assert.equal(outbound.movement.type, "OUTBOUND");
  assert.equal(outbound.movement.direction, "OUT");
  assert.equal(outbound.movement.balanceAfter, "7.7500");

  const adjIn = await adjustStockWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    direction: "IN",
    quantity: "2.25",
    note: "Found during cycle count",
  });
  assert.equal(adjIn.movement.type, "ADJUSTMENT");
  assert.equal(adjIn.movement.direction, "IN");
  assert.equal(adjIn.movement.balanceAfter, "10.0000");

  const adjOut = await adjustStockWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    direction: "OUT",
    quantity: "1.5",
    note: "Damaged unit write-off",
  });
  assert.equal(adjOut.movement.type, "ADJUSTMENT");
  assert.equal(adjOut.movement.direction, "OUT");
  assert.equal(adjOut.movement.balanceAfter, "8.5000");

  assert.deepEqual(
    state.auditLogs.map((a) => a.action),
    [
      "inventory.stock_in",
      "inventory.stock_in",
      "inventory.stock_out",
      "inventory.adjusted",
      "inventory.adjusted",
    ],
  );
});

test("negative stock and reserved stock protections prevent overselling", async () => {
  const state = createInMemoryState();
  const runner = createInMemoryRunner(state);

  // Stock out before any balance exists fails
  await assert.rejects(
    stockOutWithRunner(runner, "org-1", "user-1", {
      productId: "prod-1",
      warehouseId: "wh-a",
      quantity: "1",
    }),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );

  await stockInWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    quantity: "10",
  });
  await reserveStockWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    quantity: "6",
    reference: "SO-1",
  });

  // Available is 4; requesting 5 via stockOut or decreasing adjustment or transfer fails
  await assert.rejects(
    stockOutWithRunner(runner, "org-1", "user-1", {
      productId: "prod-1",
      warehouseId: "wh-a",
      quantity: "5",
    }),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );

  await assert.rejects(
    adjustStockWithRunner(runner, "org-1", "user-1", {
      productId: "prod-1",
      warehouseId: "wh-a",
      direction: "OUT",
      quantity: "4.0001",
      note: "Attempt over-adjustment",
    }),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );

  await assert.rejects(
    transferStockWithRunner(runner, "org-1", "user-1", {
      sourceWarehouseId: "wh-a",
      destinationWarehouseId: "wh-b",
      productId: "prod-1",
      quantity: "5",
    }),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );

  // Requesting exact available 4 succeeds and leaves 6 reserved
  const validOut = await stockOutWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    quantity: "4",
  });
  assert.equal(validOut.balance.quantity, "6.0000");
  assert.equal(validOut.balance.reservedQuantity, "6.0000");
  assert.equal(validOut.balance.availableQuantity, "0.0000");
});

test("quantity validation rejects zero, negative, non-numeric, and >4 decimal places while preserving Decimal precision", () => {
  for (const invalid of ["0", "0.0000", "-1", "-0.0001", "1.12345", "1e3", "abc", "", NaN, Infinity]) {
    assert.throws(
      () => parsePositiveQuantity(invalid),
      (err: unknown) => err instanceof ValidationError && err.statusCode === 400,
    );
  }

  // Exact decimal math: 0.1 + 0.2 === 0.3000 without IEEE 754 float error
  const d1 = parsePositiveQuantity("0.1");
  const d2 = parsePositiveQuantity("0.2");
  assert.equal(formatDecimal(d1.plus(d2)), "0.3000");
  assert.equal(formatDecimal(parsePositiveQuantity("123.4567")), "123.4567");
});

test("warehouse transfers reject same-warehouse, use deterministic lock order, update both balances atomically, and roll back on failure", async () => {
  const state = createInMemoryState();
  const runner = createInMemoryRunner(state);

  await assert.rejects(
    transferStockWithRunner(runner, "org-1", "user-1", {
      sourceWarehouseId: "wh-a",
      destinationWarehouseId: "wh-a",
      productId: "prod-1",
      quantity: "1",
    }),
    (err: unknown) => err instanceof BadRequestError && err.statusCode === 400,
  );

  await stockInWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-b",
    quantity: "25",
  });

  // Transfer wh-b -> wh-a must lock wh-a before wh-b deterministically
  state.lockOrderLog = [];
  const transfer = await transferStockWithRunner(runner, "org-1", "user-1", {
    sourceWarehouseId: "wh-b",
    destinationWarehouseId: "wh-a",
    productId: "prod-1",
    quantity: "10.5",
    reference: "TRF-001",
    idempotencyKey: "trf-key-1",
  });

  assert.deepEqual(state.lockOrderLog, ["wh-a", "wh-b"]);
  assert.equal(transfer.replayed, false);
  assert.ok(transfer.transferGroupId);
  assert.equal(transfer.outboundMovement.type, "TRANSFER_OUT");
  assert.equal(transfer.outboundMovement.direction, "OUT");
  assert.equal(transfer.outboundMovement.balanceAfter, "14.5000");
  assert.equal(transfer.outboundMovement.transferGroupId, transfer.transferGroupId);
  assert.equal(transfer.inboundMovement.type, "TRANSFER_IN");
  assert.equal(transfer.inboundMovement.direction, "IN");
  assert.equal(transfer.inboundMovement.balanceAfter, "10.5000");
  assert.equal(transfer.inboundMovement.transferGroupId, transfer.transferGroupId);
  assert.equal(transfer.sourceBalance.quantity, "14.5000");
  assert.equal(transfer.destinationBalance.quantity, "10.5000");

  // Failure midway during transfer rolls back both balances and creates zero movements
  const movementsBefore = state.movements.length;
  state.injectFailureOnSecondUpdate = true;
  await assert.rejects(
    transferStockWithRunner(runner, "org-1", "user-1", {
      sourceWarehouseId: "wh-b",
      destinationWarehouseId: "wh-a",
      productId: "prod-1",
      quantity: "4",
    }),
    /Simulated transient DB failure/,
  );
  state.injectFailureOnSecondUpdate = false;

  assert.equal(state.movements.length, movementsBefore);
  assert.equal(
    formatDecimal(state.balances.get(balanceKey("org-1", "prod-1", "wh-b"))!.quantity),
    "14.5000",
  );
  assert.equal(
    formatDecimal(state.balances.get(balanceKey("org-1", "prod-1", "wh-a"))!.quantity),
    "10.5000",
  );
});

test("idempotency replays identical requests, rejects parameter mismatch, isolates orgs, and recovers from concurrent P2002 race", async () => {
  const state = createInMemoryState();
  const runner = createInMemoryRunner(state);

  const first = await stockInWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    quantity: "12",
    reference: "GRN-1",
    idempotencyKey: "key-in-1",
  });
  assert.equal(first.replayed, false);
  assert.equal(first.balance.quantity, "12.0000");

  // Identical replay returns original movement without doubling balance
  const replay = await stockInWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    quantity: "12",
    reference: "GRN-1",
    idempotencyKey: "key-in-1",
  });
  assert.equal(replay.replayed, true);
  assert.equal(replay.movement.id, first.movement.id);
  assert.equal(replay.balance.quantity, "12.0000");

  // Same key with different quantity or operation type fails with 409
  await assert.rejects(
    stockInWithRunner(runner, "org-1", "user-1", {
      productId: "prod-1",
      warehouseId: "wh-a",
      quantity: "15",
      reference: "GRN-1",
      idempotencyKey: "key-in-1",
    }),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );
  await assert.rejects(
    stockOutWithRunner(runner, "org-1", "user-1", {
      productId: "prod-1",
      warehouseId: "wh-a",
      quantity: "12",
      reference: "GRN-1",
      idempotencyKey: "key-in-1",
    }),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );

  // Same idempotencyKey in org-2 does NOT collide or leak org-1 data
  const org2In = await stockInWithRunner(runner, "org-2", "user-2", {
    productId: "prod-org2",
    warehouseId: "wh-org2",
    quantity: "5",
    idempotencyKey: "key-in-1",
  });
  assert.equal(org2In.replayed, false);
  assert.equal(org2In.balance.organizationId, "org-2");

  // Transfer idempotency replay
  const trf1 = await transferStockWithRunner(runner, "org-1", "user-1", {
    sourceWarehouseId: "wh-a",
    destinationWarehouseId: "wh-b",
    productId: "prod-1",
    quantity: "2",
    idempotencyKey: "key-trf-1",
  });
  const trfReplay = await transferStockWithRunner(runner, "org-1", "user-1", {
    sourceWarehouseId: "wh-a",
    destinationWarehouseId: "wh-b",
    productId: "prod-1",
    quantity: "2",
    idempotencyKey: "key-trf-1",
  });
  assert.equal(trfReplay.replayed, true);
  assert.equal(trfReplay.transferGroupId, trf1.transferGroupId);
  assert.equal(trfReplay.sourceBalance.quantity, "10.0000");

  // Simulated concurrent duplicate request: both pass initial check, second hits P2002 on movement insert,
  // rolls back its balance write, and resolves to replay of the committed row.
  let txCall = 0;
  const raceRunner: InventoryRunner = {
    async runTransaction(fn) {
      txCall += 1;
      const snapshot = cloneState(state);
      const tx = createTxOnState(state, {
        simulateMovementRaceP2002: txCall === 1,
      });
      // Simulate that Request A committed while Request B was waiting, before Request B hit P2002
      const wrappedTx: InventoryTx = {
        ...tx,
        async findMovementsByIdempotencyKey() {
          return [];
        },
      };
      try {
        return await fn(wrappedTx);
      } catch (error) {
        state.balances = snapshot.balances;
        state.movements = snapshot.movements;
        state.auditLogs = snapshot.auditLogs;
        throw error;
      }
    },
    findMovementsByIdempotencyKey: runner.findMovementsByIdempotencyKey,
    findBalance: runner.findBalance,
  };

  const raceResult = await stockInWithRunner(raceRunner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    quantity: "12",
    reference: "GRN-1",
    idempotencyKey: "key-in-1",
  });
  assert.equal(raceResult.replayed, true);
  assert.equal(raceResult.movement.id, first.movement.id);
});

test("reservation and release preserve 0 <= reservedQuantity <= quantity without fake StockMovements", async () => {
  const state = createInMemoryState();
  const runner = createInMemoryRunner(state);

  await stockInWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    quantity: "10",
  });
  const movementCountBefore = state.movements.length;

  const reserved = await reserveStockWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    quantity: "7.5",
    reference: "SO-10",
  });
  assert.equal(reserved.balance.quantity, "10.0000");
  assert.equal(reserved.balance.reservedQuantity, "7.5000");
  assert.equal(reserved.balance.availableQuantity, "2.5000");
  assert.equal(state.movements.length, movementCountBefore);

  // Cannot reserve more than available (2.5)
  await assert.rejects(
    reserveStockWithRunner(runner, "org-1", "user-1", {
      productId: "prod-1",
      warehouseId: "wh-a",
      quantity: "3",
    }),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );

  // Release partial
  const released = await releaseReservedStockWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    quantity: "2.5",
    reference: "SO-10",
  });
  assert.equal(released.balance.reservedQuantity, "5.0000");
  assert.equal(released.balance.availableQuantity, "5.0000");
  assert.equal(state.movements.length, movementCountBefore);

  // Cannot release more than remaining reserved (5)
  await assert.rejects(
    releaseReservedStockWithRunner(runner, "org-1", "user-1", {
      productId: "prod-1",
      warehouseId: "wh-a",
      quantity: "5.0001",
    }),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );
});

test("tenant isolation, inactive entities, read queries, permissions, and DB constraint error mapping behave safely", async () => {
  const state = createInMemoryState();
  const runner = createInMemoryRunner(state);

  // Cross-org product/warehouse rejected with 404
  await assert.rejects(
    stockInWithRunner(runner, "org-1", "user-1", {
      productId: "prod-org2",
      warehouseId: "wh-a",
      quantity: "1",
    }),
    (err: unknown) => err instanceof NotFoundError && err.statusCode === 404,
  );
  await assert.rejects(
    transferStockWithRunner(runner, "org-1", "user-1", {
      sourceWarehouseId: "wh-a",
      destinationWarehouseId: "wh-org2",
      productId: "prod-1",
      quantity: "1",
    }),
    (err: unknown) => err instanceof NotFoundError && err.statusCode === 404,
  );

  // Inactive product & warehouse rejected with 409
  await assert.rejects(
    stockInWithRunner(runner, "org-1", "user-1", {
      productId: "prod-arch",
      warehouseId: "wh-a",
      quantity: "1",
    }),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );
  await assert.rejects(
    stockInWithRunner(runner, "org-1", "user-1", {
      productId: "prod-1",
      warehouseId: "wh-inactive",
      quantity: "1",
    }),
    (err: unknown) => err instanceof ConflictError && err.statusCode === 409,
  );

  // Read queries compute availableQuantity and scope by organizationId
  await stockInWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    quantity: "20",
  });
  await reserveStockWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-a",
    quantity: "5",
  });

  const balanceRepo: InventoryBalanceReadRepository = {
    async findMany({ where }) {
      const orgId = where.organizationId as string;
      return [...state.balances.values()]
        .filter((b) => b.organizationId === orgId)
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
    },
    async count({ where }) {
      const orgId = where.organizationId as string;
      return [...state.balances.values()].filter((b) => b.organizationId === orgId)
        .length;
    },
    async findUnique({ where }) {
      const { organizationId, productId, warehouseId } =
        where.organizationId_productId_warehouseId;
      const b = state.balances.get(balanceKey(organizationId, productId, warehouseId));
      if (!b) return null;
      return {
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
      };
    },
  };

  const single = await getInventoryBalanceWithRepo(
    {
      balanceRepo,
      findProduct: async (orgId, id) => {
        const p = state.products.get(id);
        return p && p.organizationId === orgId ? p : null;
      },
      findWarehouse: async (orgId, id) => {
        const w = state.warehouses.get(id);
        return w && w.organizationId === orgId ? w : null;
      },
    },
    "org-1",
    "prod-1",
    "wh-a",
  );
  assert.equal(single.quantity, "20.0000");
  assert.equal(single.reservedQuantity, "5.0000");
  assert.equal(single.availableQuantity, "15.0000");

  const listed = await listInventoryBalancesWithRepo(
    balanceRepo,
    "org-1",
    parsePaginationParams(),
  );
  assert.equal(listed.items.length, 1);

  const movementRepo: StockMovementReadRepository = {
    async findMany({ where }) {
      return state.movements
        .filter((m) => m.organizationId === where.organizationId)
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
          createdBy: { id: "user-1", name: "User One", email: "user@acme.test" },
        }));
    },
    async count({ where }) {
      return state.movements.filter((m) => m.organizationId === where.organizationId)
        .length;
    },
  };
  const movements = await listStockMovementsWithRepo(
    movementRepo,
    "org-1",
    parsePaginationParams(),
  );
  assert.equal(movements.items.length, 1);

  // Permission enforcement
  const viewer = makeTenantContext("viewer_auditor");
  assert.doesNotThrow(() => assertPermission(viewer, PERMISSIONS.INVENTORY_READ));
  assert.throws(
    () => assertPermission(viewer, PERMISSIONS.INVENTORY_ADJUST),
    (err: unknown) => err instanceof ForbiddenError && err.statusCode === 403,
  );
  assert.throws(
    () => assertPermission(viewer, PERMISSIONS.INVENTORY_TRANSFER),
    (err: unknown) => err instanceof ForbiddenError && err.statusCode === 403,
  );

  // DB CHECK (23514) and Serialization (P2034) error mapping
  const checkErr = mapErrorToAppError({
    code: "P2010",
    meta: { driverAdapterError: { cause: { code: "23514" } } },
  });
  assert.ok(checkErr instanceof ConflictError);
  assert.equal(checkErr.statusCode, 409);

  const txConflict = mapErrorToAppError({ code: "P2034" });
  assert.ok(txConflict instanceof ConflictError);
  assert.equal(txConflict.statusCode, 409);
});
