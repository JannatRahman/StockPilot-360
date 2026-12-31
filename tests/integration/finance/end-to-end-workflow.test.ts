import { describe, expect, it, vi } from "vitest";
import { dispatchFulfillmentWithFifoCogs } from "@/server/modules/finance/inventory-costing.service";
import { financeActor, noWritePrismaProbe } from "./unavailable-test-helpers";

describe("finance workflow deployment gate", () => {
  it("dispatches a reserved order using FIFO cost layers and records COGS", async () => {
    const actor = financeActor(["SALES_FULFILLMENT_WRITE"]);
    const reservation = { id: "reservation-a", organizationId: actor.organizationId, status: "ACTIVE", productId: "product-a", warehouseId: "warehouse-a", quantity: "1.0000" };
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
        const sql = strings.join("");
        if (sql.includes('FROM "InventoryBalance"')) return [{ quantity: "2.0000", reservedQuantity: "1.0000" }];
        if (sql.includes('FROM "InventoryCostLayer"')) return [{ id: "layer-a", receivedAt: new Date("2026-01-01T00:00:00Z"), remainingQty: "2.0000", originalUnitCost: "7.500000", effectiveUnitCost: "7.500000", currencyCode: "BDT" }];
        return [];
      }),
      $executeRaw: vi.fn(async () => 1),
      fulfillment: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "fulfillment-a", ...data })) },
      salesOrder: { findUnique: vi.fn().mockResolvedValue({ id: "order-a", organizationId: actor.organizationId, orderNumber: "SO-1", warehouseId: "warehouse-a", status: "CONFIRMED", items: [{ id: "item-a", productId: "product-a", quantity: "1.0000", reservation }] }), update: vi.fn() },
      accountingPeriod: { findFirst: vi.fn().mockResolvedValue(null) },
      fulfillmentItem: { findMany: vi.fn().mockResolvedValue([]), create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "fulfillment-item-a", ...data })), update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "fulfillment-item-a", ...data })) },
      stockMovement: { create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "movement-a", ...data })) },
      inventoryCostLayer: { update: vi.fn() },
      fifoConsumption: { create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "consumption-a", ...data })) },
      inventoryCostEvent: { create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "event-a", ...data })) },
      inventoryBalance: { update: vi.fn() },
      reservation: { update: vi.fn() },
      auditLog: { create: vi.fn() },
    };
    const prisma = { $transaction: vi.fn((callback: (value: typeof tx) => unknown) => callback(tx)) };
    const result = await dispatchFulfillmentWithFifoCogs(prisma as never, actor, {
      salesOrderId: "order-a",
      fulfillmentNo: "FUL-1",
      dispatchDate: "2026-12-31",
      items: [{ salesOrderItemId: "item-a", quantity: "1.0000" }],
    });
    expect(result).toMatchObject({ idempotentReplay: false, totalCogsBase: "7.5000" });
    expect(result.consumptions).toHaveLength(1);
    expect(tx.inventoryCostEvent.create).toHaveBeenCalledOnce();
    expect(tx.stockMovement.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ organizationId: actor.organizationId, direction: "OUT", quantity: "-1.0000" }) }));
  });

  it("preserves the fulfillment permission check", async () => {
    const probe = noWritePrismaProbe();
    await expect(dispatchFulfillmentWithFifoCogs(probe.prisma, financeActor([]), {
      salesOrderId: "sales-a",
      fulfillmentNo: "FUL-1",
      dispatchDate: "2026-12-31",
      items: [{ salesOrderItemId: "sales-item-a", quantity: "1.0000" }],
    })).rejects.toMatchObject({ status: 403 });
    expect(probe.writes()).toBe(0);
  });
});
