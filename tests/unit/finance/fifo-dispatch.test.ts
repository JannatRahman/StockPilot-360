import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import { dispatchFulfillmentWithFifoCogs } from "@/server/modules/finance/inventory-costing.service";

const actor: VerifiedFinanceActor = {
  userId: "user-a", email: "a@example.invalid", name: "A", organizationId: "org-a",
  membershipId: "membership-a", roleKeys: ["OWNER"], permissions: new Set(["SALES_FULFILLMENT_WRITE"]), isReadOnly: false,
};

function client(tx: Record<string, unknown>) {
  return { $transaction: (callback: (value: unknown) => unknown) => callback(tx) } as unknown as PrismaClient;
}

const input = { salesOrderId: "order-a", fulfillmentNo: "ful-a", dispatchDate: "2026-12-01", idempotencyKey: "request-a", items: [{ salesOrderItemId: "item-a", quantity: "1.0000" }] };

describe("FIFO fulfillment dispatch guards", () => {
  it("returns an idempotent replay without consuming cost or stock twice", async () => {
    const existing = { id: "fulfillment-a", salesOrderId: "order-a", items: [{ totalCogsBase: "12.5000" }] };
    const fulfillmentFind = vi.fn().mockResolvedValueOnce(existing);
    const tx = { $queryRaw: vi.fn().mockResolvedValue([]), fulfillment: { findUnique: fulfillmentFind } };
    const result = await dispatchFulfillmentWithFifoCogs(client(tx), actor, input);
    expect(result.idempotentReplay).toBe(true);
    expect(result.totalCogsBase).toBe("12.5000");
    expect(fulfillmentFind).toHaveBeenCalledTimes(1);
  });

  it("does not find or dispatch an order outside the actor's organization", async () => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      fulfillment: { findUnique: vi.fn().mockResolvedValue(null) },
      salesOrder: { findUnique: vi.fn().mockResolvedValue(null) },
    };
    await expect(dispatchFulfillmentWithFifoCogs(client(tx), actor, input)).rejects.toMatchObject({ status: 404, code: "SALES_ORDER_NOT_FOUND" });
    expect(tx.salesOrder.findUnique).toHaveBeenCalledWith({ where: { organizationId_id: { organizationId: "org-a", id: "order-a" } }, include: { items: { orderBy: { id: "asc" }, include: { reservation: true } } } });
  });

  it("rejects mutation for an actor without the fulfillment permission", async () => {
    const prisma = client({});
    await expect(dispatchFulfillmentWithFifoCogs(prisma, { ...actor, permissions: new Set() }, input)).rejects.toMatchObject({ status: 403 });
  });

  it("persists FIFO COGS and stock deduction together for a dispatch", async () => {
    const reservation = { id: "reservation-a", organizationId: "org-a", status: "ACTIVE", productId: "product-a", warehouseId: "warehouse-a", quantity: "2.0000" };
    const orderItem = { id: "item-a", productId: "product-a", quantity: "2.0000", reservation };
    const persistedItems: Array<{ salesOrderItemId: string; quantity: string }> = [];
    const stockMovementCreate = vi.fn(async (args) => ({ id: "movement-a", ...args.data }));
    const layerUpdate = vi.fn(async () => ({}));
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
        const query = strings.join("");
        if (query.includes('FROM "InventoryBalance"')) return [{ quantity: "5.0000", reservedQuantity: "2.0000" }];
        if (query.includes('FROM "InventoryCostLayer"')) return [{ id: "layer-old", receivedAt: new Date("2026-01-01T00:00:00Z"), remainingQty: "1.0000", originalUnitCost: "10.000000", effectiveUnitCost: "10.000000", currencyCode: "BDT" }, { id: "layer-new", receivedAt: new Date("2026-02-01T00:00:00Z"), remainingQty: "2.0000", originalUnitCost: "20.000000", effectiveUnitCost: "20.000000", currencyCode: "BDT" }];
        return [];
      }),
      $executeRaw: vi.fn(async () => 1),
      fulfillment: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(async (args) => ({ id: "fulfillment-a", ...args.data })),
      },
      salesOrder: {
        findUnique: vi.fn().mockResolvedValue({ id: "order-a", organizationId: "org-a", orderNumber: "SO-1", warehouseId: "warehouse-a", status: "CONFIRMED", items: [orderItem] }),
        update: vi.fn(async () => ({})),
      },
      accountingPeriod: { findFirst: vi.fn().mockResolvedValue(null) },
      fulfillmentItem: {
        findMany: vi.fn(async () => persistedItems),
        create: vi.fn(async (args) => ({ id: "fulfillment-item-a", ...args.data })),
        update: vi.fn(async (args) => { persistedItems.push({ salesOrderItemId: "item-a", quantity: "1.5000" }); return { id: "fulfillment-item-a", ...args.data }; }),
      },
      stockMovement: { create: stockMovementCreate },
      inventoryCostLayer: { update: layerUpdate },
      fifoConsumption: { create: vi.fn(async (args) => ({ id: `consumption-${args.data.layerId}`, ...args.data })) },
      inventoryCostEvent: { create: vi.fn(async (args) => ({ id: `event-${args.data.layerId}`, ...args.data })) },
      inventoryBalance: { update: vi.fn(async () => ({})) },
      reservation: { update: vi.fn(async () => ({})) },
      auditLog: { create: vi.fn(async () => ({})) },
    };

    const result = await dispatchFulfillmentWithFifoCogs(client(tx), actor, { ...input, items: [{ salesOrderItemId: "item-a", quantity: "1.5000" }] });
    expect(result.idempotentReplay).toBe(false);
    expect(result.totalCogsBase).toBe("20.0000");
    expect(result.consumptions.map((row) => row.layerId)).toEqual(["layer-old", "layer-new"]);
    expect(result.consumptions.map((row) => row.quantityConsumed.toString())).toEqual(["1.0000", "0.5000"]);
    expect(stockMovementCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ direction: "OUT", quantity: "-1.5000", balanceAfter: "3.5000" }) }));
    expect(layerUpdate).toHaveBeenCalledTimes(2);
    expect(tx.inventoryBalance.update).toHaveBeenCalledWith(expect.objectContaining({ data: { quantity: "3.5000", reservedQuantity: "0.5000" } }));
  });
});
