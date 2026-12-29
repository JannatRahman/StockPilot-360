import assert from "node:assert/strict";
import test from "node:test";
import type { ProductStatus } from "../../../src/generated/prisma-client/enums.ts";
import { Decimal } from "../../../src/generated/prisma-client/internal/prismaNamespace.ts";
import { assertPermissionRequirement } from "../../../src/server/middleware/authorize.ts";
import { toDecimal } from "../../../src/server/modules/inventory/inventory.decimal.ts";
import type {
  CreateMovementInput,
  InventoryProductEntity,
  InventoryWarehouseEntity,
  LockedBalanceRow,
  StoredStockMovementRow,
} from "../../../src/server/modules/inventory/inventory.persistence.ts";
import { DEFAULT_TENANT_ROLE_TEMPLATES } from "../../../src/server/modules/permissions/permissions.service.ts";
import { createReservationsRouteHandlers } from "../../../src/server/modules/reservations/reservations.handlers.ts";
import type {
  CreateReservationRecordInput,
  ReservationRunner,
  ReservationTx,
  StoredReservationRow,
} from "../../../src/server/modules/reservations/reservations.persistence.ts";
import {
  consumeReservationWithRunner,
  createReservationWithRunner,
  getReservationWithRepo,
  listReservationsWithRepo,
  releaseReservationWithRunner,
  type ReservationReadRepository,
} from "../../../src/server/modules/reservations/reservations.service.ts";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../../../src/server/shared/errors/app-error.ts";
import type { TenantContext } from "../../../src/types/auth.ts";
import type { PermissionKey } from "../../../src/types/permission.ts";

interface ReservationTestState {
  seq: number;
  products: Map<string, InventoryProductEntity>;
  warehouses: Map<string, InventoryWarehouseEntity>;
  balances: Map<string, LockedBalanceRow>;
  reservations: Map<string, StoredReservationRow>;
  movements: StoredStockMovementRow[];
  auditLogs: Array<{ organizationId: string; action: string; entityId: string | null }>;
  failOnAuditAction?: string;
}

function balKey(orgId: string, productId: string, warehouseId: string): string {
  return `${orgId}:${productId}:${warehouseId}`;
}

function createState(): ReservationTestState {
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
          status: "ACTIVE" as ProductStatus,
        },
      ],
      [
        "prod-inactive",
        {
          id: "prod-inactive",
          organizationId: "org-1",
          sku: "SKU-OLD",
          name: "Archived Widget",
          status: "ARCHIVED" as ProductStatus,
        },
      ],
      [
        "prod-org2",
        {
          id: "prod-org2",
          organizationId: "org-2",
          sku: "SKU-2",
          name: "Org2 Widget",
          status: "ACTIVE" as ProductStatus,
        },
      ],
    ]),
    warehouses: new Map([
      [
        "wh-1",
        {
          id: "wh-1",
          organizationId: "org-1",
          code: "WH-1",
          name: "Main Warehouse",
          isActive: true,
        },
      ],
      [
        "wh-inactive",
        {
          id: "wh-inactive",
          organizationId: "org-1",
          code: "WH-OLD",
          name: "Inactive Warehouse",
          isActive: false,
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
    balances: new Map([
      [
        balKey("org-1", "prod-1", "wh-1"),
        {
          organizationId: "org-1",
          productId: "prod-1",
          warehouseId: "wh-1",
          quantity: new Decimal("10.0000"),
          reservedQuantity: new Decimal("0.0000"),
          updatedAt: new Date("2026-12-26T00:00:00.000Z"),
        },
      ],
    ]),
    reservations: new Map(),
    movements: [],
    auditLogs: [],
  };
}

function cloneState(state: ReservationTestState): ReservationTestState {
  return {
    seq: state.seq,
    products: new Map(state.products),
    warehouses: new Map(state.warehouses),
    balances: new Map(
      Array.from(state.balances.entries()).map(([k, v]) => [
        k,
        {
          ...v,
          quantity: new Decimal(v.quantity),
          reservedQuantity: new Decimal(v.reservedQuantity),
        },
      ]),
    ),
    reservations: new Map(
      Array.from(state.reservations.entries()).map(([k, v]) => [
        k,
        { ...v, quantity: new Decimal(v.quantity) },
      ]),
    ),
    movements: state.movements.map((m) => ({
      ...m,
      quantity: new Decimal(m.quantity),
      balanceAfter: new Decimal(m.balanceAfter),
    })),
    auditLogs: [...state.auditLogs],
    failOnAuditAction: state.failOnAuditAction,
  };
}

function createInMemoryRunner(
  root: ReservationTestState,
  options?: { simulateConcurrentP2002?: boolean },
): ReservationRunner {
  let txQueue = Promise.resolve();
  let injectedP2002 = false;

  const makeTx = (state: ReservationTestState): ReservationTx => ({
    auditLog: {
      async create({ data }) {
        if (state.failOnAuditAction && data.action === state.failOnAuditAction) {
          throw new Error("Simulated audit log failure");
        }
        state.auditLogs.push({
          organizationId: data.organizationId,
          action: data.action,
          entityId: data.entityId ?? null,
        });
        return { id: `audit-${state.auditLogs.length}` };
      },
    },
    async findProduct(orgId, productId) {
      const p = state.products.get(productId);
      return p && p.organizationId === orgId ? p : null;
    },
    async findWarehouse(orgId, warehouseId) {
      const w = state.warehouses.get(warehouseId);
      return w && w.organizationId === orgId ? w : null;
    },
    async findReservationById(orgId, reservationId) {
      const r = state.reservations.get(reservationId);
      return r && r.organizationId === orgId ? r : null;
    },
    async lockReservationById(orgId, reservationId) {
      const r = state.reservations.get(reservationId);
      return r && r.organizationId === orgId ? r : null;
    },
    async findReservationByCreateIdempotencyKey(orgId, key) {
      for (const r of state.reservations.values()) {
        if (r.organizationId === orgId && r.idempotencyKey === key) {
          return r;
        }
      }
      return null;
    },
    async findReservationByReleaseIdempotencyKey(orgId, key) {
      for (const r of state.reservations.values()) {
        if (r.organizationId === orgId && r.releaseIdempotencyKey === key) {
          return r;
        }
      }
      return null;
    },
    async findReservationByConsumeIdempotencyKey(orgId, key) {
      for (const r of state.reservations.values()) {
        if (r.organizationId === orgId && r.consumeIdempotencyKey === key) {
          return r;
        }
      }
      return null;
    },
    async ensureAndLockBalance(orgId, productId, warehouseId) {
      const key = balKey(orgId, productId, warehouseId);
      let row = state.balances.get(key);
      if (!row) {
        row = {
          organizationId: orgId,
          productId,
          warehouseId,
          quantity: new Decimal(0),
          reservedQuantity: new Decimal(0),
          updatedAt: new Date(),
        };
        state.balances.set(key, row);
      }
      return row;
    },
    async lockExistingBalance(orgId, productId, warehouseId) {
      return state.balances.get(balKey(orgId, productId, warehouseId)) ?? null;
    },
    async findBalance(orgId, productId, warehouseId) {
      return state.balances.get(balKey(orgId, productId, warehouseId)) ?? null;
    },
    async updateBalance(orgId, productId, warehouseId, next) {
      const key = balKey(orgId, productId, warehouseId);
      const current = state.balances.get(key);
      if (!current) {
        throw new Error("Balance not found");
      }
      const updated: LockedBalanceRow = {
        ...current,
        quantity: next.quantity ?? current.quantity,
        reservedQuantity: next.reservedQuantity ?? current.reservedQuantity,
        updatedAt: new Date(),
      };
      state.balances.set(key, updated);
      return updated;
    },
    async createReservationRecord(input: CreateReservationRecordInput) {
      if (
        options?.simulateConcurrentP2002 &&
        input.idempotencyKey &&
        !injectedP2002
      ) {
        injectedP2002 = true;
        // Simulate another concurrent transaction committing first
        root.seq += 1;
        const winner: StoredReservationRow = {
          id: `res-${root.seq}`,
          organizationId: input.organizationId,
          productId: input.productId,
          warehouseId: input.warehouseId,
          quantity: toDecimal(input.quantity),
          status: "ACTIVE",
          reference: input.reference,
          note: input.note,
          createdByUserId: input.createdByUserId,
          releasedByUserId: null,
          consumedByUserId: null,
          idempotencyKey: input.idempotencyKey,
          releaseIdempotencyKey: null,
          consumeIdempotencyKey: null,
          releasedAt: null,
          consumedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        root.reservations.set(winner.id, winner);
        throw {
          code: "P2002",
          meta: { target: ["organizationId", "idempotencyKey"] },
        };
      }

      state.seq += 1;
      const now = new Date();
      const row: StoredReservationRow = {
        id: `res-${state.seq}`,
        organizationId: input.organizationId,
        productId: input.productId,
        warehouseId: input.warehouseId,
        quantity: toDecimal(input.quantity),
        status: "ACTIVE",
        reference: input.reference,
        note: input.note,
        createdByUserId: input.createdByUserId,
        releasedByUserId: null,
        consumedByUserId: null,
        idempotencyKey: input.idempotencyKey,
        releaseIdempotencyKey: null,
        consumeIdempotencyKey: null,
        releasedAt: null,
        consumedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      state.reservations.set(row.id, row);
      return row;
    },
    async markReservationReleased(orgId, reservationId, input) {
      const existing = state.reservations.get(reservationId);
      if (!existing || existing.organizationId !== orgId) {
        throw new Error("Reservation not found");
      }
      const updated: StoredReservationRow = {
        ...existing,
        status: "RELEASED",
        releasedAt: input.releasedAt,
        releasedByUserId: input.releasedByUserId,
        releaseIdempotencyKey: input.releaseIdempotencyKey,
        updatedAt: new Date(),
      };
      state.reservations.set(reservationId, updated);
      return updated;
    },
    async markReservationConsumed(orgId, reservationId, input) {
      const existing = state.reservations.get(reservationId);
      if (!existing || existing.organizationId !== orgId) {
        throw new Error("Reservation not found");
      }
      const updated: StoredReservationRow = {
        ...existing,
        status: "CONSUMED",
        consumedAt: input.consumedAt,
        consumedByUserId: input.consumedByUserId,
        consumeIdempotencyKey: input.consumeIdempotencyKey,
        updatedAt: new Date(),
      };
      state.reservations.set(reservationId, updated);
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
  });

  return {
    async runTransaction<T>(fn: (tx: ReservationTx) => Promise<T>): Promise<T> {
      const next = txQueue.then(async () => {
        const snapshot = cloneState(root);
        const result = await fn(makeTx(snapshot));
        root.seq = snapshot.seq;
        root.balances = snapshot.balances;
        root.reservations = snapshot.reservations;
        root.movements = snapshot.movements;
        root.auditLogs = snapshot.auditLogs;
        return result;
      });
      txQueue = next.then(
        () => undefined,
        () => undefined,
      );
      return next;
    },
    async findReservationByCreateIdempotencyKey(orgId, key) {
      for (const r of root.reservations.values()) {
        if (r.organizationId === orgId && r.idempotencyKey === key) return r;
      }
      return null;
    },
    async findReservationByReleaseIdempotencyKey(orgId, key) {
      for (const r of root.reservations.values()) {
        if (r.organizationId === orgId && r.releaseIdempotencyKey === key) return r;
      }
      return null;
    },
    async findReservationByConsumeIdempotencyKey(orgId, key) {
      for (const r of root.reservations.values()) {
        if (r.organizationId === orgId && r.consumeIdempotencyKey === key) return r;
      }
      return null;
    },
    async findBalance(orgId, productId, warehouseId) {
      return root.balances.get(balKey(orgId, productId, warehouseId)) ?? null;
    },
  };
}

function createInMemoryReadRepo(
  state: ReservationTestState,
): ReservationReadRepository {
  function matches(
    row: StoredReservationRow,
    where: Record<string, unknown>,
  ): boolean {
    if (where.organizationId && row.organizationId !== where.organizationId) {
      return false;
    }
    if (where.id && row.id !== where.id) {
      return false;
    }
    if (where.status && row.status !== where.status) {
      return false;
    }
    if (where.productId && row.productId !== where.productId) {
      return false;
    }
    if (where.warehouseId && row.warehouseId !== where.warehouseId) {
      return false;
    }
    return true;
  }

  return {
    async findMany(args) {
      const items = Array.from(state.reservations.values())
        .filter((r) => matches(r, args.where))
        .slice(args.skip, args.skip + args.take);
      return items;
    },
    async count(args) {
      return Array.from(state.reservations.values()).filter((r) =>
        matches(r, args.where),
      ).length;
    },
    async findFirst(args) {
      const row = state.reservations.get(args.where.id);
      if (!row || row.organizationId !== args.where.organizationId) {
        return null;
      }
      return row;
    },
  };
}

function buildTenant(
  organizationId: string,
  roleKey: string,
  userId = "user-1",
): TenantContext {
  const template = DEFAULT_TENANT_ROLE_TEMPLATES.find((r) => r.key === roleKey);
  if (!template) {
    throw new Error(`Unknown role template: ${roleKey}`);
  }
  return {
    user: {
      id: userId,
      email: `${userId}@example.com`,
      name: "Test User",
      emailVerified: true,
      image: null,
    },
    session: {
      id: "sess-1",
      token: "token-1",
      expiresAt: new Date(Date.now() + 60_000),
      userId,
    },
    organization: {
      id: organizationId,
      name: "Org",
      slug: organizationId,
      status: "ACTIVE",
    },
    membership: {
      id: "mem-1",
      organizationId,
      userId,
      status: "ACTIVE",
    },
    roles: [{ id: template.key, key: template.key, name: template.name }],
    permissions: new Set(template.permissionKeys),
  };
}

test("createReservation reserves available stock, preserves 4-decimal precision, and writes AuditLog", async () => {
  const state = createState();
  const runner = createInMemoryRunner(state);

  const created = await createReservationWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-1",
    quantity: "2.3456",
    reference: "SO-1001",
    note: "Reserve for order",
  });

  assert.equal(created.replayed, false);
  assert.equal(created.reservation.status, "ACTIVE");
  assert.equal(created.reservation.quantity, "2.3456");
  assert.equal(created.reservation.createdByUserId, "user-1");
  assert.equal(created.balance.quantity, "10.0000");
  assert.equal(created.balance.reservedQuantity, "2.3456");
  assert.equal(created.balance.availableQuantity, "7.6544");
  assert.equal(state.auditLogs.length, 1);
  assert.equal(state.auditLogs[0].action, "inventory.reservation.created");
});

test("createReservation rejects insufficient available stock, invalid quantities, and inactive entities", async () => {
  const state = createState();
  const runner = createInMemoryRunner(state);

  await createReservationWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-1",
    quantity: "7.0000",
  });

  await assert.rejects(
    () =>
      createReservationWithRunner(runner, "org-1", "user-1", {
        productId: "prod-1",
        warehouseId: "wh-1",
        quantity: "3.0001",
      }),
    ConflictError,
  );

  for (const badQty of ["0", "-1", "1.12345", "abc"]) {
    await assert.rejects(
      () =>
        createReservationWithRunner(runner, "org-1", "user-1", {
          productId: "prod-1",
          warehouseId: "wh-1",
          quantity: badQty,
        }),
      ValidationError,
    );
  }

  await assert.rejects(
    () =>
      createReservationWithRunner(runner, "org-1", "user-1", {
        productId: "prod-inactive",
        warehouseId: "wh-1",
        quantity: "1",
      }),
    ConflictError,
  );

  await assert.rejects(
    () =>
      createReservationWithRunner(runner, "org-1", "user-1", {
        productId: "prod-1",
        warehouseId: "wh-inactive",
        quantity: "1",
      }),
    ConflictError,
  );
});

test("releaseReservation and consumeReservation update status, balances, StockMovement, and prevent duplicate transitions", async () => {
  const state = createState();
  const runner = createInMemoryRunner(state);

  const r1 = await createReservationWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-1",
    quantity: "4.0000",
    reference: "SO-1",
  });

  const released = await releaseReservationWithRunner(
    runner,
    "org-1",
    "user-2",
    r1.reservation.id,
  );
  assert.equal(released.replayed, false);
  assert.equal(released.reservation.status, "RELEASED");
  assert.equal(released.reservation.releasedByUserId, "user-2");
  assert.ok(released.reservation.releasedAt);
  assert.equal(released.balance.quantity, "10.0000");
  assert.equal(released.balance.reservedQuantity, "0.0000");
  assert.equal(released.balance.availableQuantity, "10.0000");
  assert.equal(state.movements.length, 0);

  // Duplicate release or consume after release fails
  await assert.rejects(
    () => releaseReservationWithRunner(runner, "org-1", "user-2", r1.reservation.id),
    ConflictError,
  );
  await assert.rejects(
    () => consumeReservationWithRunner(runner, "org-1", "user-2", r1.reservation.id),
    ConflictError,
  );

  const r2 = await createReservationWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-1",
    quantity: "3.5000",
    reference: "SO-2",
    note: "Fulfill order",
  });

  const consumed = await consumeReservationWithRunner(
    runner,
    "org-1",
    "user-3",
    r2.reservation.id,
  );
  assert.equal(consumed.replayed, false);
  assert.equal(consumed.reservation.status, "CONSUMED");
  assert.equal(consumed.reservation.consumedByUserId, "user-3");
  assert.ok(consumed.reservation.consumedAt);
  assert.equal(consumed.balance.quantity, "6.5000");
  assert.equal(consumed.balance.reservedQuantity, "0.0000");
  assert.equal(consumed.balance.availableQuantity, "6.5000");
  assert.ok(consumed.movement);
  assert.equal(consumed.movement.type, "OUTBOUND");
  assert.equal(consumed.movement.direction, "OUT");
  assert.equal(consumed.movement.quantity, "3.5000");
  assert.equal(consumed.movement.balanceAfter, "6.5000");
  assert.equal(consumed.movement.reference, "SO-2");
  assert.equal(consumed.movement.createdByUserId, "user-3");

  // Duplicate consume or release after consume fails
  await assert.rejects(
    () => consumeReservationWithRunner(runner, "org-1", "user-3", r2.reservation.id),
    ConflictError,
  );
  await assert.rejects(
    () => releaseReservationWithRunner(runner, "org-1", "user-3", r2.reservation.id),
    ConflictError,
  );
});

test("cross-tenant access is rejected for create, get, release, and consume", async () => {
  const state = createState();
  const runner = createInMemoryRunner(state);
  const repo = createInMemoryReadRepo(state);

  const created = await createReservationWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-1",
    quantity: "2.0000",
  });

  await assert.rejects(
    () =>
      createReservationWithRunner(runner, "org-2", "user-2", {
        productId: "prod-1",
        warehouseId: "wh-org2",
        quantity: "1.0000",
      }),
    NotFoundError,
  );

  await assert.rejects(
    () => getReservationWithRepo(repo, "org-2", created.reservation.id),
    NotFoundError,
  );

  await assert.rejects(
    () =>
      releaseReservationWithRunner(
        runner,
        "org-2",
        "user-2",
        created.reservation.id,
      ),
    NotFoundError,
  );

  await assert.rejects(
    () =>
      consumeReservationWithRunner(
        runner,
        "org-2",
        "user-2",
        created.reservation.id,
      ),
    NotFoundError,
  );
});

test("idempotency replays identical requests, rejects mismatches, and recovers from concurrent P2002 race", async () => {
  const state = createState();
  const runner = createInMemoryRunner(state);

  const first = await createReservationWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-1",
    quantity: "2.0000",
    reference: "SO-99",
    idempotencyKey: "res-create-1",
  });
  const replay = await createReservationWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-1",
    quantity: "2.0000",
    reference: "SO-99",
    idempotencyKey: "res-create-1",
  });

  assert.equal(first.replayed, false);
  assert.equal(replay.replayed, true);
  assert.equal(replay.reservation.id, first.reservation.id);
  assert.equal(replay.balance.reservedQuantity, "2.0000");

  await assert.rejects(
    () =>
      createReservationWithRunner(runner, "org-1", "user-1", {
        productId: "prod-1",
        warehouseId: "wh-1",
        quantity: "3.0000",
        reference: "SO-99",
        idempotencyKey: "res-create-1",
      }),
    ConflictError,
  );

  const second = await createReservationWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-1",
    quantity: "1.0000",
  });

  const rel1 = await releaseReservationWithRunner(
    runner,
    "org-1",
    "user-1",
    first.reservation.id,
    { idempotencyKey: "rel-1" },
  );
  const relReplay = await releaseReservationWithRunner(
    runner,
    "org-1",
    "user-1",
    first.reservation.id,
    { idempotencyKey: "rel-1" },
  );
  assert.equal(rel1.replayed, false);
  assert.equal(relReplay.replayed, true);
  assert.equal(relReplay.reservation.id, first.reservation.id);

  await assert.rejects(
    () =>
      releaseReservationWithRunner(
        runner,
        "org-1",
        "user-1",
        second.reservation.id,
        { idempotencyKey: "rel-1" },
      ),
    ConflictError,
  );

  const cons1 = await consumeReservationWithRunner(
    runner,
    "org-1",
    "user-1",
    second.reservation.id,
    { idempotencyKey: "cons-1" },
  );
  const consReplay = await consumeReservationWithRunner(
    runner,
    "org-1",
    "user-1",
    second.reservation.id,
    { idempotencyKey: "cons-1" },
  );
  assert.equal(cons1.replayed, false);
  assert.equal(consReplay.replayed, true);
  assert.equal(consReplay.reservation.id, second.reservation.id);

  await assert.rejects(
    () =>
      consumeReservationWithRunner(
        runner,
        "org-1",
        "user-1",
        first.reservation.id,
        { idempotencyKey: "cons-1" },
      ),
    ConflictError,
  );

  // Concurrent P2002 race recovery
  const raceRunner = createInMemoryRunner(state, { simulateConcurrentP2002: true });
  const recovered = await createReservationWithRunner(
    raceRunner,
    "org-1",
    "user-1",
    {
      productId: "prod-1",
      warehouseId: "wh-1",
      quantity: "1.0000",
      idempotencyKey: "race-key-1",
    },
  );
  assert.equal(recovered.replayed, true);
  assert.equal(recovered.reservation.idempotencyKey, "race-key-1");
});

test("transaction rollback leaves balance, reservation, and movement untouched on failure", async () => {
  const state = createState();
  state.failOnAuditAction = "inventory.reservation.consumed";
  const runner = createInMemoryRunner(state);

  const created = await createReservationWithRunner(runner, "org-1", "user-1", {
    productId: "prod-1",
    warehouseId: "wh-1",
    quantity: "4.0000",
  });

  await assert.rejects(
    () =>
      consumeReservationWithRunner(
        runner,
        "org-1",
        "user-1",
        created.reservation.id,
      ),
    /Simulated audit log failure/,
  );

  const bal = state.balances.get(balKey("org-1", "prod-1", "wh-1"))!;
  assert.equal(bal.quantity.toFixed(4), "10.0000");
  assert.equal(bal.reservedQuantity.toFixed(4), "4.0000");
  assert.equal(state.reservations.get(created.reservation.id)!.status, "ACTIVE");
  assert.equal(state.movements.length, 0);
});

test("concurrent reservation attempts never oversell available stock", async () => {
  const state = createState();
  const runner = createInMemoryRunner(state);

  const results = await Promise.allSettled([
    createReservationWithRunner(runner, "org-1", "user-1", {
      productId: "prod-1",
      warehouseId: "wh-1",
      quantity: "6.0000",
    }),
    createReservationWithRunner(runner, "org-1", "user-2", {
      productId: "prod-1",
      warehouseId: "wh-1",
      quantity: "6.0000",
    }),
  ]);

  const fulfilled = results.filter((r) => r.status === "fulfilled");
  const rejected = results.filter((r) => r.status === "rejected");
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.ok(rejected[0].reason instanceof ConflictError);
  const bal = state.balances.get(balKey("org-1", "prod-1", "wh-1"))!;
  assert.equal(bal.reservedQuantity.toFixed(4), "6.0000");
});

test("reservation HTTP routes handle lifecycle, auth, permissions, validation, and idempotency", async () => {
  const state = createState();
  const runner = createInMemoryRunner(state);
  const repo = createInMemoryReadRepo(state);

  let activeTenant: TenantContext | null = buildTenant(
    "org-1",
    "inventory_manager",
  );

  const handlers = createReservationsRouteHandlers({
    authorize: async (permission: PermissionKey) => {
      if (!activeTenant) {
        throw new UnauthorizedError("Authentication required.");
      }
      assertPermissionRequirement(activeTenant, permission);
      return activeTenant;
    },
    listReservations: (tenant, query) =>
      listReservationsWithRepo(repo, tenant.organization.id, query),
    getReservation: (tenant, reservationId) =>
      getReservationWithRepo(repo, tenant.organization.id, reservationId),
    createReservation: (tenant, input) =>
      createReservationWithRunner(
        runner,
        tenant.organization.id,
        tenant.user.id,
        input,
      ),
    releaseReservation: (tenant, reservationId, input) =>
      releaseReservationWithRunner(
        runner,
        tenant.organization.id,
        tenant.user.id,
        reservationId,
        input,
      ),
    consumeReservation: (tenant, reservationId, input) =>
      consumeReservationWithRunner(
        runner,
        tenant.organization.id,
        tenant.user.id,
        reservationId,
        input,
      ),
  });

  // Create reservation (201)
  const createRes = await handlers.postReservation(
    new Request("http://localhost/api/v1/reservations", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "http-res-1",
      },
      body: JSON.stringify({
        productId: "prod-1",
        warehouseId: "wh-1",
        quantity: "2.5000",
        reference: "SO-HTTP-1",
      }),
    }),
  );
  assert.equal(createRes.status, 201);
  const createBody = (await createRes.json()) as {
    data: { replayed: boolean; reservation: { id: string; status: string } };
  };
  assert.equal(createBody.data.replayed, false);
  assert.equal(createBody.data.reservation.status, "ACTIVE");
  const reservationId = createBody.data.reservation.id;

  // Replay create (200)
  const replayRes = await handlers.postReservation(
    new Request("http://localhost/api/v1/reservations", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "http-res-1",
      },
      body: JSON.stringify({
        productId: "prod-1",
        warehouseId: "wh-1",
        quantity: "2.5000",
        reference: "SO-HTTP-1",
      }),
    }),
  );
  assert.equal(replayRes.status, 200);

  // List & Get
  const listRes = await handlers.getReservations(
    new Request("http://localhost/api/v1/reservations?status=ACTIVE"),
  );
  assert.equal(listRes.status, 200);
  const listBody = (await listRes.json()) as {
    data: Array<{ id: string }>;
    meta: { total: number };
  };
  assert.equal(listBody.meta.total, 1);

  const getRes = await handlers.getReservationById(
    new Request(`http://localhost/api/v1/reservations/${reservationId}`),
    { params: Promise.resolve({ reservationId }) },
  );
  assert.equal(getRes.status, 200);

  // Consume with empty body and Idempotency-Key header (200)
  const consumeRes = await handlers.postConsumeReservation(
    new Request(`http://localhost/api/v1/reservations/${reservationId}/consume`, {
      method: "POST",
      headers: { "idempotency-key": "http-cons-1" },
    }),
    { params: Promise.resolve({ reservationId }) },
  );
  assert.equal(consumeRes.status, 200);
  const consumeBody = (await consumeRes.json()) as {
    data: { reservation: { status: string }; movement: { balanceAfter: string } };
  };
  assert.equal(consumeBody.data.reservation.status, "CONSUMED");
  assert.equal(consumeBody.data.movement.balanceAfter, "7.5000");

  // Releasing consumed reservation returns 409
  const releaseConsumedRes = await handlers.postReleaseReservation(
    new Request(`http://localhost/api/v1/reservations/${reservationId}/release`, {
      method: "POST",
    }),
    { params: Promise.resolve({ reservationId }) },
  );
  assert.equal(releaseConsumedRes.status, 409);

  // Viewer cannot create (403)
  activeTenant = buildTenant("org-1", "viewer_auditor");
  const forbiddenRes = await handlers.postReservation(
    new Request("http://localhost/api/v1/reservations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        productId: "prod-1",
        warehouseId: "wh-1",
        quantity: "1",
      }),
    }),
  );
  assert.equal(forbiddenRes.status, 403);

  // Unauthenticated returns 401
  activeTenant = null;
  const unauthRes = await handlers.getReservations(
    new Request("http://localhost/api/v1/reservations"),
  );
  assert.equal(unauthRes.status, 401);

  // Invalid payload returns 400
  activeTenant = buildTenant("org-1", "inventory_manager");
  const badRes = await handlers.postReservation(
    new Request("http://localhost/api/v1/reservations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        productId: "prod-1",
        warehouseId: "wh-1",
        quantity: "-1",
      }),
    }),
  );
  assert.equal(badRes.status, 400);
});
