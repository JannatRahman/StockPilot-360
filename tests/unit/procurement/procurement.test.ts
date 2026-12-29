import assert from "node:assert/strict";
import test from "node:test";
import { Decimal } from "../../../src/generated/prisma-client/internal/prismaNamespace.ts";
import {
  cancelPurchaseOrderWithRunner,
  createPurchaseOrderWithRunner,
  receiveGoodsWithRunner,
  submitPurchaseOrderWithRunner,
  updatePurchaseOrderWithRunner,
  type CreatePurchaseOrderInput,
} from "../../../src/server/modules/procurement/procurement.service.ts";
import type {
  ProcurementRunner,
  ProcurementSupplierEntity,
  ProcurementTx,
  StoredGrnRow,
  StoredPurchaseOrderItemRow,
  StoredPurchaseOrderRow,
} from "../../../src/server/modules/procurement/procurement.persistence.ts";
import type {
  InventoryProductEntity,
  InventoryWarehouseEntity,
  LockedBalanceRow,
  StoredStockMovementRow,
} from "../../../src/server/modules/inventory/inventory.persistence.ts";
import { ConflictError, NotFoundError } from "../../../src/server/shared/errors/app-error.ts";

interface ProcurementTestState {
  sequence: number;
  failAuditAction: string | null;
  suppliers: Map<string, ProcurementSupplierEntity>;
  products: Map<string, InventoryProductEntity>;
  warehouses: Map<string, InventoryWarehouseEntity>;
  purchaseOrders: Map<string, StoredPurchaseOrderRow>;
  goodsReceivedNotes: Map<string, StoredGrnRow>;
  balances: Map<string, LockedBalanceRow>;
  movements: StoredStockMovementRow[];
  auditLogs: Array<{ action: string; entityType: string; entityId: string }>;
}

function createProcurementFixture() {
  const state: ProcurementTestState = {
    sequence: 0,
    failAuditAction: null,
    suppliers: new Map([
      [
        "supplier-1",
        {
          id: "supplier-1",
          organizationId: "org-1",
          code: "SUP-1",
          name: "Supplier One",
          isActive: true,
        },
      ],
      [
        "supplier-other",
        {
          id: "supplier-other",
          organizationId: "org-2",
          code: "SUP-OTHER",
          name: "Other Organization Supplier",
          isActive: true,
        },
      ],
    ]),
    products: new Map([
      [
        "product-1",
        {
          id: "product-1",
          organizationId: "org-1",
          sku: "SKU-1",
          name: "Product One",
          status: "ACTIVE",
        },
      ],
      [
        "product-other",
        {
          id: "product-other",
          organizationId: "org-2",
          sku: "SKU-OTHER",
          name: "Other Organization Product",
          status: "ACTIVE",
        },
      ],
    ]),
    warehouses: new Map([
      [
        "warehouse-1",
        {
          id: "warehouse-1",
          organizationId: "org-1",
          code: "WH-1",
          name: "Main Warehouse",
          isActive: true,
        },
      ],
      [
        "warehouse-2",
        {
          id: "warehouse-2",
          organizationId: "org-1",
          code: "WH-2",
          name: "Secondary Warehouse",
          isActive: true,
        },
      ],
      [
        "warehouse-other",
        {
          id: "warehouse-other",
          organizationId: "org-2",
          code: "WH-OTHER",
          name: "Other Organization Warehouse",
          isActive: true,
        },
      ],
    ]),
    purchaseOrders: new Map(),
    goodsReceivedNotes: new Map(),
    balances: new Map(),
    movements: [],
    auditLogs: [],
  };

  const nextId = (prefix: string) => {
    state.sequence += 1;
    return `${prefix}-${state.sequence}`;
  };

  const findPurchaseOrder = (organizationId: string, id: string) => {
    const row = state.purchaseOrders.get(id);
    return row?.organizationId === organizationId ? row : null;
  };

  const tx: ProcurementTx = {
    auditLog: {
      async create({ data }) {
        if (data.action === state.failAuditAction) {
          throw new Error("Simulated audit write failure.");
        }
        state.auditLogs.push({
          action: data.action,
          entityType: data.entityType,
          entityId: data.entityId,
        });
        return { id: nextId("audit") };
      },
    },
    async findSupplier(organizationId, supplierId) {
      const row = state.suppliers.get(supplierId);
      return row?.organizationId === organizationId ? row : null;
    },
    async findWarehouse(organizationId, warehouseId) {
      const row = state.warehouses.get(warehouseId);
      return row?.organizationId === organizationId ? row : null;
    },
    async findProduct(organizationId, productId) {
      const row = state.products.get(productId);
      return row?.organizationId === organizationId ? row : null;
    },
    async findPurchaseOrderById(organizationId, purchaseOrderId) {
      return findPurchaseOrder(organizationId, purchaseOrderId);
    },
    async lockPurchaseOrderById(organizationId, purchaseOrderId) {
      return findPurchaseOrder(organizationId, purchaseOrderId);
    },
    async findPurchaseOrderByNumber(organizationId, orderNumber) {
      return (
        Array.from(state.purchaseOrders.values()).find(
          (row) =>
            row.organizationId === organizationId &&
            row.orderNumber === orderNumber,
        ) ?? null
      );
    },
    async findPurchaseOrderByIdempotencyKey(organizationId, idempotencyKey) {
      return (
        Array.from(state.purchaseOrders.values()).find(
          (row) =>
            row.organizationId === organizationId &&
            row.idempotencyKey === idempotencyKey,
        ) ?? null
      );
    },
    async createPurchaseOrder(input) {
      const now = new Date();
      const row: StoredPurchaseOrderRow = {
        id: nextId("po"),
        organizationId: input.organizationId,
        supplierId: input.supplierId,
        warehouseId: input.warehouseId,
        orderNumber: input.orderNumber,
        status: "DRAFT",
        expectedAt: input.expectedAt,
        orderedAt: null,
        cancelledAt: null,
        note: input.note,
        createdByUserId: input.createdByUserId,
        idempotencyKey: input.idempotencyKey,
        createdAt: now,
        updatedAt: now,
        items: input.items.map((item) => ({
          id: nextId("po-item"),
          organizationId: input.organizationId,
          purchaseOrderId: "",
          productId: item.productId,
          orderedQuantity: item.orderedQuantity,
          receivedQuantity: new Decimal(0),
          unitCost: item.unitCost,
          createdAt: now,
          updatedAt: now,
        })),
      };
      row.items = row.items.map((item) => ({
        ...item,
        purchaseOrderId: row.id,
      }));
      state.purchaseOrders.set(row.id, row);
      return row;
    },
    async updatePurchaseOrder(
      organizationId,
      purchaseOrderId,
      data,
      replaceItems,
    ) {
      const row = findPurchaseOrder(organizationId, purchaseOrderId);
      if (!row) throw new Error("Purchase order disappeared during update.");
      const now = new Date();
      const updated: StoredPurchaseOrderRow = {
        ...row,
        ...data,
        updatedAt: now,
        items:
          replaceItems === undefined
            ? row.items
            : replaceItems.map((item) => ({
                id: nextId("po-item"),
                organizationId,
                purchaseOrderId,
                productId: item.productId,
                orderedQuantity: item.orderedQuantity,
                receivedQuantity: new Decimal(0),
                unitCost: item.unitCost,
                createdAt: now,
                updatedAt: now,
              })),
      };
      state.purchaseOrders.set(purchaseOrderId, updated);
      return updated;
    },
    async lockPurchaseOrderItems(organizationId, purchaseOrderId) {
      return findPurchaseOrder(organizationId, purchaseOrderId)?.items ?? [];
    },
    async updatePurchaseOrderItemReceived(
      organizationId,
      itemId,
      receivedQuantity,
    ) {
      for (const [purchaseOrderId, row] of state.purchaseOrders) {
        if (row.organizationId !== organizationId) continue;
        const item = row.items.find((entry) => entry.id === itemId);
        if (!item) continue;
        const updatedItem: StoredPurchaseOrderItemRow = {
          ...item,
          receivedQuantity,
          updatedAt: new Date(),
        };
        const updatedRow = {
          ...row,
          updatedAt: new Date(),
          items: row.items.map((entry) =>
            entry.id === itemId ? updatedItem : entry,
          ),
        };
        state.purchaseOrders.set(purchaseOrderId, updatedRow);
        return updatedItem;
      }
      throw new Error("Purchase order item disappeared during receipt.");
    },
    async findGrnByIdempotencyKey(organizationId, idempotencyKey) {
      return (
        Array.from(state.goodsReceivedNotes.values()).find(
          (row) =>
            row.organizationId === organizationId &&
            row.idempotencyKey === idempotencyKey,
        ) ?? null
      );
    },
    async findGrnByNumber(organizationId, grnNumber) {
      return (
        Array.from(state.goodsReceivedNotes.values()).find(
          (row) =>
            row.organizationId === organizationId &&
            row.grnNumber === grnNumber,
        ) ?? null
      );
    },
    async createGrn(input) {
      const now = new Date();
      const row: StoredGrnRow = {
        id: nextId("grn"),
        organizationId: input.organizationId,
        purchaseOrderId: input.purchaseOrderId,
        warehouseId: input.warehouseId,
        grnNumber: input.grnNumber,
        receivedAt: input.receivedAt,
        receivedByUserId: input.receivedByUserId,
        note: input.note,
        idempotencyKey: input.idempotencyKey,
        createdAt: now,
        updatedAt: now,
        items: input.items.map((item) => ({
          id: nextId("grn-item"),
          organizationId: input.organizationId,
          goodsReceivedNoteId: "",
          purchaseOrderItemId: item.purchaseOrderItemId,
          productId: item.productId,
          receivedQuantity: item.receivedQuantity,
          stockMovementId: item.stockMovementId,
          createdAt: now,
        })),
      };
      row.items = row.items.map((item) => ({
        ...item,
        goodsReceivedNoteId: row.id,
      }));
      state.goodsReceivedNotes.set(row.id, row);
      return row;
    },
    async ensureAndLockBalance(organizationId, productId, warehouseId) {
      const key = `${organizationId}:${productId}:${warehouseId}`;
      const current = state.balances.get(key);
      if (current) return current;
      const created: LockedBalanceRow = {
        organizationId,
        productId,
        warehouseId,
        quantity: new Decimal(0),
        reservedQuantity: new Decimal(0),
        updatedAt: new Date(),
      };
      state.balances.set(key, created);
      return created;
    },
    async updateBalanceQuantity(
      organizationId,
      productId,
      warehouseId,
      quantity,
    ) {
      const key = `${organizationId}:${productId}:${warehouseId}`;
      const current = state.balances.get(key);
      if (!current) throw new Error("Balance was not initialized.");
      const updated = { ...current, quantity, updatedAt: new Date() };
      state.balances.set(key, updated);
      return updated;
    },
    async createMovement(input) {
      const movement: StoredStockMovementRow = {
        id: nextId("movement"),
        ...input,
        occurredAt: new Date(),
      };
      state.movements.push(movement);
      return movement;
    },
  };

  const runner: ProcurementRunner = {
    async runTransaction(callback) {
      const purchaseOrders = new Map(
        Array.from(state.purchaseOrders, ([id, row]) => [
          id,
          { ...row, items: row.items.map((item) => ({ ...item })) },
        ]),
      );
      const goodsReceivedNotes = new Map(
        Array.from(state.goodsReceivedNotes, ([id, row]) => [
          id,
          { ...row, items: row.items.map((item) => ({ ...item })) },
        ]),
      );
      const balances = new Map(
        Array.from(state.balances, ([key, balance]) => [
          key,
          { ...balance },
        ]),
      );
      const movements = state.movements.map((movement) => ({ ...movement }));
      const auditLogs = state.auditLogs.map((log) => ({ ...log }));
      const sequence = state.sequence;

      try {
        return await callback(tx);
      } catch (error) {
        state.purchaseOrders = purchaseOrders;
        state.goodsReceivedNotes = goodsReceivedNotes;
        state.balances = balances;
        state.movements = movements;
        state.auditLogs = auditLogs;
        state.sequence = sequence;
        throw error;
      }
    },
    async findPurchaseOrderByIdempotencyKey(organizationId, idempotencyKey) {
      return tx.findPurchaseOrderByIdempotencyKey(
        organizationId,
        idempotencyKey,
      );
    },
    async findGrnByIdempotencyKey(organizationId, idempotencyKey) {
      return tx.findGrnByIdempotencyKey(organizationId, idempotencyKey);
    },
    async findPurchaseOrderById(organizationId, purchaseOrderId) {
      return tx.findPurchaseOrderById(organizationId, purchaseOrderId);
    },
  };

  return { state, runner };
}

function purchaseOrderInput(
  overrides: Partial<CreatePurchaseOrderInput> = {},
): CreatePurchaseOrderInput {
  return {
    supplierId: "supplier-1",
    warehouseId: "warehouse-1",
    orderNumber: "PO-001",
    items: [
      {
        productId: "product-1",
        orderedQuantity: "10",
        unitCost: "2.50",
      },
    ],
    ...overrides,
  };
}

async function createSubmittedPurchaseOrder(runner: ProcurementRunner) {
  const result = await createPurchaseOrderWithRunner(
    runner,
    "org-1",
    "user-1",
    purchaseOrderInput(),
  );
  return submitPurchaseOrderWithRunner(
    runner,
    "org-1",
    "user-1",
    result.purchaseOrder.id,
  );
}

test("purchase orders validate tenant references, support idempotent create, and transition through update and cancellation", async () => {
  const { state, runner } = createProcurementFixture();

  await assert.rejects(
    () =>
      createPurchaseOrderWithRunner(
        runner,
        "org-1",
        "user-1",
        purchaseOrderInput({
          items: [
            {
              productId: "product-other",
              orderedQuantity: "1",
              unitCost: "1",
            },
          ],
        }),
      ),
    NotFoundError,
  );
  await assert.rejects(
    () =>
      createPurchaseOrderWithRunner(
        runner,
        "org-1",
        "user-1",
        purchaseOrderInput({ supplierId: "supplier-other" }),
      ),
    NotFoundError,
  );

  const input = purchaseOrderInput({ idempotencyKey: "po-request-1" });
  const created = await createPurchaseOrderWithRunner(
    runner,
    "org-1",
    "user-1",
    input,
  );
  assert.equal(created.replayed, false);
  assert.equal(created.purchaseOrder.status, "DRAFT");
  assert.equal(created.purchaseOrder.items[0]?.orderedQuantity, "10.0000");

  const replay = await createPurchaseOrderWithRunner(
    runner,
    "org-1",
    "user-1",
    input,
  );
  assert.equal(replay.replayed, true);
  assert.equal(state.purchaseOrders.size, 1);
  assert.equal(
    state.auditLogs.filter(
      (log) => log.action === "procurement.purchase_order.created",
    ).length,
    1,
  );

  const updated = await updatePurchaseOrderWithRunner(
    runner,
    "org-1",
    "user-1",
    created.purchaseOrder.id,
    { note: "Updated before ordering." },
  );
  assert.equal(updated.note, "Updated before ordering.");

  const submitted = await submitPurchaseOrderWithRunner(
    runner,
    "org-1",
    "user-1",
    created.purchaseOrder.id,
  );
  assert.equal(submitted.status, "ORDERED");

  const cancelled = await cancelPurchaseOrderWithRunner(
    runner,
    "org-1",
    "user-1",
    created.purchaseOrder.id,
  );
  assert.equal(cancelled.status, "CANCELLED");
  assert.equal(state.auditLogs.at(-1)?.action, "procurement.purchase_order.cancelled");
});

test("GRN receipt updates inventory and movement balances atomically, supports replay, and completes the PO", async () => {
  const { state, runner } = createProcurementFixture();
  const submittedPo = await createSubmittedPurchaseOrder(runner);
  const poItemId = submittedPo.items[0]!.id;
  const firstReceipt = {
    purchaseOrderId: submittedPo.id,
    warehouseId: "warehouse-1",
    grnNumber: "GRN-001",
    idempotencyKey: "grn-request-1",
    items: [{ purchaseOrderItemId: poItemId, receivedQuantity: "3" }],
  };

  const partial = await receiveGoodsWithRunner(
    runner,
    "org-1",
    "user-1",
    firstReceipt,
  );
  assert.equal(partial.replayed, false);
  assert.equal(partial.purchaseOrder.status, "PARTIALLY_RECEIVED");
  assert.equal(partial.balances[0]?.quantity, "3.0000");
  assert.equal(partial.movements[0]?.type, "INBOUND");
  assert.equal(partial.movements[0]?.direction, "IN");
  assert.equal(partial.movements[0]?.balanceAfter, "3.0000");

  const replay = await receiveGoodsWithRunner(
    runner,
    "org-1",
    "user-1",
    firstReceipt,
  );
  assert.equal(replay.replayed, true);
  assert.equal(state.goodsReceivedNotes.size, 1);
  assert.equal(state.movements.length, 1);

  const finalReceipt = await receiveGoodsWithRunner(
    runner,
    "org-1",
    "user-1",
    {
      purchaseOrderId: submittedPo.id,
      warehouseId: "warehouse-1",
      grnNumber: "GRN-002",
      idempotencyKey: "grn-request-2",
      items: [{ purchaseOrderItemId: poItemId, receivedQuantity: "7" }],
    },
  );
  assert.equal(finalReceipt.purchaseOrder.status, "RECEIVED");
  assert.equal(finalReceipt.balances[0]?.quantity, "10.0000");
  assert.equal(finalReceipt.movements[0]?.balanceAfter, "10.0000");
  assert.equal(state.movements.length, 2);
  assert.equal(
    state.auditLogs.filter((log) => log.action === "procurement.grn.received")
      .length,
    2,
  );
});

test("GRN rejects over-receiving and warehouses outside or different from the PO destination", async () => {
  const { state, runner } = createProcurementFixture();
  const submittedPo = await createSubmittedPurchaseOrder(runner);
  const poItemId = submittedPo.items[0]!.id;

  await assert.rejects(
    () =>
      receiveGoodsWithRunner(runner, "org-1", "user-1", {
        purchaseOrderId: submittedPo.id,
        warehouseId: "warehouse-other",
        grnNumber: "GRN-OTHER-ORG",
        items: [{ purchaseOrderItemId: poItemId, receivedQuantity: "1" }],
      }),
    NotFoundError,
  );
  await assert.rejects(
    () =>
      receiveGoodsWithRunner(runner, "org-1", "user-1", {
        purchaseOrderId: submittedPo.id,
        warehouseId: "warehouse-2",
        grnNumber: "GRN-WRONG-WH",
        items: [{ purchaseOrderItemId: poItemId, receivedQuantity: "1" }],
      }),
    ConflictError,
  );
  await assert.rejects(
    () =>
      receiveGoodsWithRunner(runner, "org-1", "user-1", {
        purchaseOrderId: submittedPo.id,
        warehouseId: "warehouse-1",
        grnNumber: "GRN-OVER",
        items: [{ purchaseOrderItemId: poItemId, receivedQuantity: "10.0001" }],
      }),
    ConflictError,
  );

  const storedPo = state.purchaseOrders.get(submittedPo.id);
  assert.equal(storedPo?.items[0]?.receivedQuantity.toString(), "0");
  assert.equal(storedPo?.status, "ORDERED");
  assert.equal(state.goodsReceivedNotes.size, 0);
  assert.equal(state.movements.length, 0);
  assert.equal(state.balances.size, 0);
});

test("cancelled purchase orders reject receiving", async () => {
  const { state, runner } = createProcurementFixture();
  const submittedPo = await createSubmittedPurchaseOrder(runner);
  const cancelledPo = await cancelPurchaseOrderWithRunner(
    runner,
    "org-1",
    "user-1",
    submittedPo.id,
  );

  await assert.rejects(
    () =>
      receiveGoodsWithRunner(runner, "org-1", "user-1", {
        purchaseOrderId: cancelledPo.id,
        warehouseId: "warehouse-1",
        grnNumber: "GRN-CANCELLED",
        items: [
          {
            purchaseOrderItemId: cancelledPo.items[0]!.id,
            receivedQuantity: "1",
          },
        ],
      }),
    ConflictError,
  );
  assert.equal(state.goodsReceivedNotes.size, 0);
  assert.equal(state.movements.length, 0);
});

test("a late GRN audit failure rolls back receipt and inventory writes", async () => {
  const { state, runner } = createProcurementFixture();
  const submittedPo = await createSubmittedPurchaseOrder(runner);
  const poItemId = submittedPo.items[0]!.id;
  state.failAuditAction = "procurement.grn.received";

  await assert.rejects(
    () =>
      receiveGoodsWithRunner(runner, "org-1", "user-1", {
        purchaseOrderId: submittedPo.id,
        warehouseId: "warehouse-1",
        grnNumber: "GRN-ROLLBACK",
        items: [{ purchaseOrderItemId: poItemId, receivedQuantity: "4" }],
      }),
    /Simulated audit write failure/,
  );

  const storedPo = state.purchaseOrders.get(submittedPo.id);
  assert.equal(storedPo?.status, "ORDERED");
  assert.equal(storedPo?.items[0]?.receivedQuantity.toString(), "0");
  assert.equal(state.goodsReceivedNotes.size, 0);
  assert.equal(state.movements.length, 0);
  assert.equal(state.balances.size, 0);
});
