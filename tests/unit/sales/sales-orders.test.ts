import assert from "node:assert/strict";
import test from "node:test";
import { Decimal } from "../../../src/generated/prisma/internal/prismaNamespace.ts";
import { assertPermissionRequirement } from "../../../src/server/middleware/authorize.ts";
import { DEFAULT_TENANT_ROLE_TEMPLATES } from "../../../src/server/modules/permissions/permissions.service.ts";
import { createSalesRouteHandlers } from "../../../src/server/modules/sales/sales.handlers.ts";
import {
  cancelSalesOrderWithRunner,
  confirmSalesOrderWithRunner,
  createSalesOrderWithRunner,
  fulfillSalesOrderWithRunner,
  getSalesOrderWithRepo,
  listSalesOrdersWithRepo,
  updateSalesOrderWithRunner,
  formatSalesOrderItemDto,
} from "../../../src/server/modules/sales/sales.service.ts";
import type {
  SalesOrderRecord,
  SalesOrderRunner,
  SalesOrderTx,
} from "../../../src/server/modules/sales/sales.persistence.ts";
import type {
  CreateReservationRecordInput,
  ReservationTx,
  StoredReservationRow,
} from "../../../src/server/modules/reservations/reservations.persistence.ts";
import type {
  CreateMovementInput,
  InventoryProductEntity,
  InventoryWarehouseEntity,
  LockedBalanceRow,
  StoredStockMovementRow,
} from "../../../src/server/modules/inventory/inventory.persistence.ts";
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from "../../../src/server/shared/errors/app-error.ts";
import type { TenantContext } from "../../../src/types/auth.ts";
import type { PermissionKey } from "../../../src/types/permission.ts";

interface TestState {
  sequence: number;
  customers: Map<string, { id: string; organizationId: string; isActive: boolean }>;
  products: Map<string, InventoryProductEntity>;
  warehouses: Map<string, InventoryWarehouseEntity>;
  orders: Map<string, SalesOrderRecord>;
  reservations: Map<string, StoredReservationRow>;
  balances: Map<string, LockedBalanceRow>;
  movements: StoredStockMovementRow[];
  audits: Array<{ organizationId: string; action: string; entityId: string }>;
  failAuditAction?: string;
}

function balanceKey(org: string, product: string, warehouse: string) {
  return `${org}:${product}:${warehouse}`;
}

function cloneState(state: TestState): TestState {
  return {
    sequence: state.sequence,
    customers: new Map([...state.customers].map(([key, value]) => [key, { ...value }])),
    products: new Map([...state.products].map(([key, value]) => [key, { ...value }])),
    warehouses: new Map([...state.warehouses].map(([key, value]) => [key, { ...value }])),
    orders: new Map([...state.orders].map(([key, value]) => [key, {
      ...value,
      items: value.items.map((item) => ({ ...item, quantity: new Decimal(item.quantity.toString()), unitPrice: new Decimal(item.unitPrice.toString()) })),
    }])),
    reservations: new Map([...state.reservations].map(([key, value]) => [key, { ...value, quantity: new Decimal(value.quantity.toString()) }])),
    balances: new Map([...state.balances].map(([key, value]) => [key, { ...value, quantity: new Decimal(value.quantity.toString()), reservedQuantity: new Decimal(value.reservedQuantity.toString()) }])),
    movements: state.movements.map((movement) => ({ ...movement, quantity: new Decimal(movement.quantity.toString()), balanceAfter: new Decimal(movement.balanceAfter.toString()) })),
    audits: [...state.audits],
    ...(state.failAuditAction ? { failAuditAction: state.failAuditAction } : {}),
  };
}

function createState(stock = "20.0000"): TestState {
  const state: TestState = {
    sequence: 0,
    customers: new Map([["customer-1", { id: "customer-1", organizationId: "org-1", isActive: true }]]),
    products: new Map([
      ["product-1", { id: "product-1", organizationId: "org-1", sku: "SKU-1", name: "Widget", status: "ACTIVE" }],
      ["product-2", { id: "product-2", organizationId: "org-1", sku: "SKU-2", name: "Gadget", status: "ACTIVE" }],
      ["product-other", { id: "product-other", organizationId: "org-2", sku: "OTHER", name: "Other", status: "ACTIVE" }],
    ]),
    warehouses: new Map([
      ["warehouse-1", { id: "warehouse-1", organizationId: "org-1", code: "W1", name: "Main", isActive: true }],
      ["warehouse-other", { id: "warehouse-other", organizationId: "org-2", code: "WO", name: "Other", isActive: true }],
    ]),
    orders: new Map(),
    reservations: new Map(),
    balances: new Map(),
    movements: [],
    audits: [],
  };
  state.balances.set(balanceKey("org-1", "product-1", "warehouse-1"), {
    organizationId: "org-1", productId: "product-1", warehouseId: "warehouse-1",
    quantity: new Decimal(stock), reservedQuantity: new Decimal("0.0000"), updatedAt: new Date(),
  });
  state.balances.set(balanceKey("org-1", "product-2", "warehouse-1"), {
    organizationId: "org-1", productId: "product-2", warehouseId: "warehouse-1",
    quantity: new Decimal("8.0000"), reservedQuantity: new Decimal("0.0000"), updatedAt: new Date(),
  });
  return state;
}

function createTx(state: TestState): SalesOrderTx {
  const reservationTx: ReservationTx = {
    auditLog: {
      async create({ data }) {
        if (state.failAuditAction === data.action) throw new Error("audit unavailable");
        state.audits.push({ organizationId: data.organizationId, action: data.action, entityId: data.entityId });
        return { id: `audit-${state.audits.length}` };
      },
    },
    async findProduct(organizationId, productId) {
      const product = state.products.get(productId);
      return product?.organizationId === organizationId ? product : null;
    },
    async findWarehouse(organizationId, warehouseId) {
      const warehouse = state.warehouses.get(warehouseId);
      return warehouse?.organizationId === organizationId ? warehouse : null;
    },
    async findReservationById(organizationId, reservationId) {
      const reservation = state.reservations.get(reservationId);
      return reservation?.organizationId === organizationId ? reservation : null;
    },
    async lockReservationById(organizationId, reservationId) {
      return this.findReservationById(organizationId, reservationId);
    },
    async findReservationByCreateIdempotencyKey(organizationId, key) {
      return [...state.reservations.values()].find((row) => row.organizationId === organizationId && row.idempotencyKey === key) ?? null;
    },
    async findReservationByReleaseIdempotencyKey(organizationId, key) {
      return [...state.reservations.values()].find((row) => row.organizationId === organizationId && row.releaseIdempotencyKey === key) ?? null;
    },
    async findReservationByConsumeIdempotencyKey(organizationId, key) {
      return [...state.reservations.values()].find((row) => row.organizationId === organizationId && row.consumeIdempotencyKey === key) ?? null;
    },
    async ensureAndLockBalance(organizationId, productId, warehouseId) {
      const key = balanceKey(organizationId, productId, warehouseId);
      let balance = state.balances.get(key);
      if (!balance) {
        balance = { organizationId, productId, warehouseId, quantity: new Decimal(0), reservedQuantity: new Decimal(0), updatedAt: new Date() };
        state.balances.set(key, balance);
      }
      return balance;
    },
    async lockExistingBalance(organizationId, productId, warehouseId) {
      return state.balances.get(balanceKey(organizationId, productId, warehouseId)) ?? null;
    },
    async findBalance(organizationId, productId, warehouseId) {
      return state.balances.get(balanceKey(organizationId, productId, warehouseId)) ?? null;
    },
    async updateBalance(organizationId, productId, warehouseId, next) {
      const key = balanceKey(organizationId, productId, warehouseId);
      const current = state.balances.get(key);
      if (!current) throw new Error("Missing fake inventory balance.");
      const updated = { ...current, ...next, updatedAt: new Date() };
      state.balances.set(key, updated);
      return updated;
    },
    async createReservationRecord(input: CreateReservationRecordInput) {
      state.sequence += 1;
      const now = new Date();
      const reservation: StoredReservationRow = {
        id: `reservation-${state.sequence}`, organizationId: input.organizationId,
        productId: input.productId, warehouseId: input.warehouseId, quantity: input.quantity,
        status: "ACTIVE", reference: input.reference, note: input.note,
        createdByUserId: input.createdByUserId, releasedByUserId: null, consumedByUserId: null,
        idempotencyKey: input.idempotencyKey, releaseIdempotencyKey: null, consumeIdempotencyKey: null,
        releasedAt: null, consumedAt: null, createdAt: now, updatedAt: now,
      };
      state.reservations.set(reservation.id, reservation);
      return reservation;
    },
    async markReservationReleased(organizationId, reservationId, input) {
      const current = state.reservations.get(reservationId);
      if (!current || current.organizationId !== organizationId) throw new Error("Reservation missing.");
      const updated = { ...current, status: "RELEASED" as const, releasedAt: input.releasedAt, releasedByUserId: input.releasedByUserId, releaseIdempotencyKey: input.releaseIdempotencyKey };
      state.reservations.set(reservationId, updated);
      return updated;
    },
    async markReservationConsumed(organizationId, reservationId, input) {
      const current = state.reservations.get(reservationId);
      if (!current || current.organizationId !== organizationId) throw new Error("Reservation missing.");
      const updated = { ...current, status: "CONSUMED" as const, consumedAt: input.consumedAt, consumedByUserId: input.consumedByUserId, consumeIdempotencyKey: input.consumeIdempotencyKey };
      state.reservations.set(reservationId, updated);
      return updated;
    },
    async createMovement(input: CreateMovementInput) {
      state.sequence += 1;
      const movement: StoredStockMovementRow = {
        id: `movement-${state.sequence}`, ...input, occurredAt: new Date(),
      };
      state.movements.push(movement);
      return movement;
    },
  };

  return {
    reservationTx,
    auditLog: reservationTx.auditLog,
    async findCustomer(organizationId, customerId) {
      const customer = state.customers.get(customerId);
      return customer?.organizationId === organizationId ? { id: customer.id, isActive: customer.isActive } : null;
    },
    async findProduct(organizationId, productId) {
      const product = state.products.get(productId);
      return product?.organizationId === organizationId ? { id: product.id, status: product.status } : null;
    },
    async findWarehouse(organizationId, warehouseId) {
      const warehouse = state.warehouses.get(warehouseId);
      return warehouse?.organizationId === organizationId ? { id: warehouse.id, isActive: warehouse.isActive } : null;
    },
    async findSalesOrder(organizationId, id) {
      const order = state.orders.get(id);
      return order?.organizationId === organizationId ? order : null;
    },
    async lockSalesOrder(organizationId, id) {
      return this.findSalesOrder(organizationId, id);
    },
    async findSalesOrderByNumber(organizationId, orderNumber) {
      return [...state.orders.values()].find((order) => order.organizationId === organizationId && order.orderNumber === orderNumber) ?? null;
    },
    async findSalesOrderByIdempotencyKey(organizationId, key) {
      return [...state.orders.values()].find((order) => order.organizationId === organizationId && order.idempotencyKey === key) ?? null;
    },
    async createSalesOrder(input) {
      state.sequence += 1;
      const now = new Date();
      const id = `sales-order-${state.sequence}`;
      const order: SalesOrderRecord = {
        id, organizationId: input.organizationId, customerId: input.customerId,
        warehouseId: input.warehouseId, orderNumber: input.orderNumber, status: "DRAFT",
        confirmedAt: null, cancelledAt: null, fulfilledAt: null, note: input.note,
        createdByUserId: input.createdByUserId, idempotencyKey: input.idempotencyKey,
        createdAt: now, updatedAt: now,
        items: input.items.map((item) => {
          state.sequence += 1;
          return { id: `sales-item-${state.sequence}`, organizationId: input.organizationId, salesOrderId: id, productId: item.productId, reservationId: null, quantity: item.quantity, unitPrice: item.unitPrice, createdAt: now, updatedAt: now };
        }),
      };
      state.orders.set(id, order);
      return order;
    },
    async updateSalesOrder(organizationId, id, data) {
      const current = state.orders.get(id);
      if (!current || current.organizationId !== organizationId) throw new Error("Sales order missing.");
      const updated = { ...current, ...data, updatedAt: new Date() };
      state.orders.set(id, updated);
      return updated;
    },
    async replaceSalesOrderItems(organizationId, id, items) {
      const current = state.orders.get(id);
      if (!current || current.organizationId !== organizationId) throw new Error("Sales order missing.");
      const now = new Date();
      current.items = items.map((item, index) => ({ id: `${id}-replacement-${index}`, organizationId, salesOrderId: id, productId: item.productId, reservationId: null, quantity: item.quantity, unitPrice: item.unitPrice, createdAt: now, updatedAt: now }));
    },
    async attachReservation(organizationId, id, itemId, reservationId) {
      const order = state.orders.get(id);
      const item = order?.items.find((candidate) => candidate.id === itemId);
      if (!order || order.organizationId !== organizationId || !item) throw new Error("Item missing.");
      item.reservationId = reservationId;
    },
  };
}

function createRunner(initial = createState()): { runner: SalesOrderRunner; getState: () => TestState } {
  let state = initial;
  const runner: SalesOrderRunner = {
    async runTransaction(fn) {
      const working = cloneState(state);
      const result = await fn(createTx(working));
      state = working;
      return result;
    },
    async findSalesOrderByIdempotencyKey(organizationId, key) {
      return [...state.orders.values()].find((order) => order.organizationId === organizationId && order.idempotencyKey === key) ?? null;
    },
  };
  return { runner, getState: () => state };
}

const baseInput = {
  customerId: "customer-1", warehouseId: "warehouse-1", orderNumber: "SO-100",
  idempotencyKey: "create-so-100",
  items: [
    { productId: "product-1", quantity: "3.1250", unitPrice: "4.2500" },
    { productId: "product-2", quantity: "2.0000", unitPrice: "6.0000" },
  ],
};

async function createOrder(runner: SalesOrderRunner, input = baseInput) {
  return createSalesOrderWithRunner(runner, "org-1", "user-1", input);
}

test("sales order creation is tenant-scoped, Decimal-safe, and idempotent", async () => {
  const { runner } = createRunner();
  const created = await createOrder(runner);
  assert.equal(created.replayed, false);
  assert.equal(created.salesOrder.items.length, 2);
  assert.equal(created.salesOrder.items[0].quantity, "3.1250");
  assert.equal(created.salesOrder.items[0].unitPrice, "4.2500");
  const replay = await createOrder(runner);
  assert.equal(replay.replayed, true);
  assert.equal(replay.salesOrder.id, created.salesOrder.id);

  await assert.rejects(
    () => createOrder(runner, { ...baseInput, items: [{ ...baseInput.items[0], quantity: "4.0000" }, baseInput.items[1]] }),
    ConflictError,
  );
  await assert.rejects(
    () => createSalesOrderWithRunner(runner, "org-2", "user-2", { ...baseInput, orderNumber: "SO-OTHER", idempotencyKey: null }),
    NotFoundError,
  );
});

test("draft orders can be updated, confirmed with reservations, and fulfilled atomically", async () => {
  const { runner, getState } = createRunner();
  const created = await createOrder(runner);
  const updated = await updateSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id, {
    note: "priority", items: [
      { productId: "product-1", quantity: "3.1250", unitPrice: "4.2500" },
      { productId: "product-2", quantity: "2.0000", unitPrice: "6.0000" },
    ],
  });
  assert.equal(updated.status, "DRAFT");
  const confirmed = await confirmSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id);
  assert.equal(confirmed.salesOrder.status, "CONFIRMED");
  assert.ok(confirmed.salesOrder.items.every((item) => item.reservationId));
  const confirmedState = getState();
  assert.equal(confirmedState.balances.get(balanceKey("org-1", "product-1", "warehouse-1"))?.reservedQuantity.toFixed(4), "3.1250");

  const fulfilled = await fulfillSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id);
  assert.equal(fulfilled.salesOrder.status, "FULFILLED");
  assert.equal(fulfilled.movements.length, 2);
  assert.equal(fulfilled.movements[0].balanceAfter, "16.8750");
  const state = getState();
  assert.equal(state.balances.get(balanceKey("org-1", "product-1", "warehouse-1"))?.quantity.toFixed(4), "16.8750");
  assert.equal(state.balances.get(balanceKey("org-1", "product-1", "warehouse-1"))?.reservedQuantity.toFixed(4), "0.0000");
  assert.equal(state.movements.length, 2);
  assert.ok(state.movements.every((movement) => movement.type === "OUTBOUND" && movement.direction === "OUT"));
  const replay = await fulfillSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id);
  assert.equal(replay.replayed, true);
  assert.equal(getState().movements.length, 2);
  await assert.rejects(
    () => updateSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id, { note: "blocked" }),
    ConflictError,
  );
  await assert.rejects(
    () => cancelSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id),
    ConflictError,
  );
});

test("insufficient inventory prevents confirmation and rolls back reservations and order state", async () => {
  const { runner, getState } = createRunner(createState("1.0000"));
  const created = await createOrder(runner, { ...baseInput, items: [baseInput.items[0]] });
  await assert.rejects(
    () => confirmSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id),
    ConflictError,
  );
  const state = getState();
  assert.equal(state.orders.get(created.salesOrder.id)?.status, "DRAFT");
  assert.equal(state.reservations.size, 0);
  assert.equal(state.balances.get(balanceKey("org-1", "product-1", "warehouse-1"))?.reservedQuantity.toFixed(4), "0.0000");
});

test("confirmed cancellation releases reservations and fulfilled or cancelled orders cannot be changed", async () => {
  const { runner, getState } = createRunner();
  const created = await createOrder(runner);
  await confirmSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id);
  const cancelled = await cancelSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id);
  assert.equal(cancelled.salesOrder.status, "CANCELLED");
  assert.ok([...getState().reservations.values()].every((reservation) => reservation.status === "RELEASED"));
  assert.equal(getState().balances.get(balanceKey("org-1", "product-1", "warehouse-1"))?.reservedQuantity.toFixed(4), "0.0000");
  assert.equal((await cancelSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id)).replayed, true);
  await assert.rejects(
    () => updateSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id, { note: "no" }),
    ConflictError,
  );
  await assert.rejects(
    () => fulfillSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id),
    ConflictError,
  );
});

test("fulfillment rejects a reservation that does not match the order line", async () => {
  const { runner, getState } = createRunner();
  const created = await createOrder(runner, { ...baseInput, items: [baseInput.items[0]] });
  await confirmSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id);
  const state = getState();
  const order = state.orders.get(created.salesOrder.id)!;
  const item = order.items[0];
  const reservation = state.reservations.get(item.reservationId!)!;
  state.reservations.set(reservation.id, { ...reservation, quantity: new Decimal("2.0000") });
  await assert.rejects(
    () => fulfillSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id),
    ConflictError,
  );
  assert.equal(getState().orders.get(created.salesOrder.id)?.status, "CONFIRMED");
  assert.equal(getState().movements.length, 0);
});

test("fulfillment audit failure rolls back reservation consumption, movement, balance, and order state", async () => {
  const { runner, getState } = createRunner();
  const created = await createOrder(runner, { ...baseInput, items: [baseInput.items[0]] });
  await confirmSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id);
  const confirmedState = getState();
  const before = confirmedState.balances.get(balanceKey("org-1", "product-1", "warehouse-1"))!;
  confirmedState.failAuditAction = "inventory.reservation.consumed";

  await assert.rejects(
    () => fulfillSalesOrderWithRunner(runner, "org-1", "user-1", created.salesOrder.id),
    /audit unavailable/,
  );
  const after = getState();
  assert.equal(after.orders.get(created.salesOrder.id)?.status, "CONFIRMED");
  assert.equal(after.movements.length, 0);
  assert.equal(after.reservations.values().next().value?.status, "ACTIVE");
  assert.equal(after.balances.get(balanceKey("org-1", "product-1", "warehouse-1"))?.quantity.toFixed(4), before.quantity.toFixed(4));
  assert.equal(after.balances.get(balanceKey("org-1", "product-1", "warehouse-1"))?.reservedQuantity.toFixed(4), before.reservedQuantity.toFixed(4));
});

test("audit failure rolls back order creation in the transaction runner", async () => {
  const initial = createState();
  initial.failAuditAction = "sales.order.created";
  const { runner, getState } = createRunner(initial);
  await assert.rejects(() => createOrder(runner), /audit unavailable/);
  assert.equal(getState().orders.size, 0);
  assert.equal(getState().audits.length, 0);
});

test("sales order item DTO exposes persisted picked quantity for fulfillment screens", () => {
  const item = formatSalesOrderItemDto({
    id: "item-1",
    organizationId: "org-1",
    salesOrderId: "order-1",
    productId: "product-1",
    reservationId: null,
    quantity: new Decimal("8"),
    unitPrice: new Decimal("2.50"),
    pickedQty: new Decimal("3"),
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  });
  assert.equal(item.quantity, "8.0000");
  assert.equal(item.pickedQty, "3.0000");
});

test("sales order list and details remain organization-scoped and searchable", async () => {
  const { runner } = createRunner();
  const created = await createOrder(runner);
  const repo = {
    async findMany({ where, skip, take }: { where: Record<string, unknown>; skip: number; take: number }) {
      const items = [created.salesOrder].filter((order) => order.organizationId === where.organizationId && (!where.status || order.status === where.status));
      return items.slice(skip, skip + take);
    },
    async count({ where }: { where: Record<string, unknown> }) {
      return [created.salesOrder].filter((order) => order.organizationId === where.organizationId).length;
    },
    async findFirst({ where }: { where: { id: string; organizationId: string } }) {
      return created.salesOrder.id === where.id && created.salesOrder.organizationId === where.organizationId ? created.salesOrder : null;
    },
  } as unknown as import("../../../src/server/modules/sales/sales.persistence.ts").SalesOrderReadRepository;
  const list = await listSalesOrdersWithRepo(repo, "org-1", { page: 1, pageSize: 10, skip: 0, take: 10, search: "SO-100" });
  assert.equal(list.meta.total, 1);
  assert.equal((await getSalesOrderWithRepo(repo, "org-1", created.salesOrder.id)).id, created.salesOrder.id);
  await assert.rejects(() => getSalesOrderWithRepo(repo, "org-2", created.salesOrder.id), NotFoundError);
});

function buildTenant(organizationId: string, roleKey: string): TenantContext {
  const template = DEFAULT_TENANT_ROLE_TEMPLATES.find((role) => role.key === roleKey);
  if (!template) throw new Error(`Unknown role template: ${roleKey}`);
  return {
    user: { id: "user-1", email: "user@example.com", name: "Test User", emailVerified: true, image: null },
    session: { id: "session-1", token: "token-1", expiresAt: new Date(Date.now() + 60_000), userId: "user-1" },
    organization: { id: organizationId, name: organizationId, slug: organizationId, status: "ACTIVE" },
    membership: { id: "membership-1", organizationId, userId: "user-1", status: "ACTIVE" },
    roles: [{ id: roleKey, key: roleKey, name: template.name }],
    permissions: new Set(template.permissionKeys),
  };
}

test("Sales Order HTTP routes enforce SALES_READ and SALES_WRITE and standardized validation", async () => {
  const { runner } = createRunner();
  let activeTenant: TenantContext | null = buildTenant("org-1", "sales_manager");
  const handlers = createSalesRouteHandlers({
    authorize: async (permission: PermissionKey) => {
      if (!activeTenant) throw new UnauthorizedError("Authentication required.");
      assertPermissionRequirement(activeTenant, permission);
      return activeTenant;
    },
    listSalesOrders: async () => ({ items: [], meta: { page: 1, pageSize: 10, total: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false } }),
    getSalesOrder: async () => { throw new NotFoundError(); },
    createSalesOrder: (tenant, input) => createSalesOrderWithRunner(runner, tenant.organization.id, tenant.user.id, input),
    updateSalesOrder: async () => { throw new NotFoundError(); },
    confirmSalesOrder: async () => { throw new NotFoundError(); },
    cancelSalesOrder: async () => { throw new NotFoundError(); },
    fulfillSalesOrder: async () => { throw new NotFoundError(); },
  });
  const created = await handlers.postSalesOrder(new Request("http://localhost/api/v1/sales-orders", {
    method: "POST", headers: { "content-type": "application/json", "Idempotency-Key": "http-create-1" },
    body: JSON.stringify({ ...baseInput, idempotencyKey: undefined }),
  }));
  assert.equal(created.status, 201);
  const replay = await handlers.postSalesOrder(new Request("http://localhost/api/v1/sales-orders", {
    method: "POST", headers: { "content-type": "application/json", "Idempotency-Key": "http-create-1" },
    body: JSON.stringify({ ...baseInput, idempotencyKey: undefined }),
  }));
  assert.equal(replay.status, 200);
  const invalid = await handlers.postSalesOrder(new Request("http://localhost/api/v1/sales-orders", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...baseInput, items: [{ ...baseInput.items[0], quantity: "-1" }] }),
  }));
  assert.equal(invalid.status, 400);

  activeTenant = buildTenant("org-1", "viewer_auditor");
  assert.equal((await handlers.getSalesOrders(new Request("http://localhost/api/v1/sales-orders"))).status, 200);
  const forbidden = await handlers.postSalesOrder(new Request("http://localhost/api/v1/sales-orders", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(baseInput),
  }));
  assert.equal(forbidden.status, 403);
  activeTenant = null;
  assert.equal((await handlers.getSalesOrders(new Request("http://localhost/api/v1/sales-orders"))).status, 401);
});
