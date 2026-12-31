import { describe, expect, it, vi } from "vitest";
import { createStockTransfer } from "@/server/modules/finance/inventory-costing.service";
import { financeActor, noWritePrismaProbe } from "./unavailable-test-helpers";

describe("finance precheck deployment gate", () => {
  it("creates an organization-scoped transfer draft without executing costing", async () => {
    const actor = financeActor(["STOCK_TRANSFER_WRITE"]);
    const transfer = { id: "transfer-a", organizationId: actor.organizationId, transferNumber: "TRF-1", sourceWarehouseId: "warehouse-a", destWarehouseId: "warehouse-b", transferDate: new Date("2026-12-31T00:00:00.000Z"), status: "DRAFT", createdByUserId: actor.userId, items: [] };
    const tx = {
      warehouse: { findUnique: vi.fn().mockResolvedValue({ id: "warehouse-a", isActive: true }) },
      product: { findUnique: vi.fn().mockResolvedValue({ id: "product-a", status: "ACTIVE" }) },
      stockTransfer: { create: vi.fn().mockResolvedValue(transfer) },
      stockTransferHistory: { create: vi.fn().mockResolvedValue({ id: "history-a" }) },
      auditLog: { create: vi.fn().mockResolvedValue({ id: "audit-a" }) },
    };
    const prisma = { $transaction: vi.fn((callback: (value: typeof tx) => unknown) => callback(tx)) };
    const result = await createStockTransfer(prisma as never, actor, {
      transferNumber: "TRF-1",
      sourceWarehouseId: "warehouse-a",
      destWarehouseId: "warehouse-b",
      transferDate: "2026-12-31",
      items: [{ productId: "product-a", quantity: "1.0000" }],
    });
    expect(result).toMatchObject({ transfer: { id: "transfer-a", status: "DRAFT" }, idempotentReplay: false });
    expect(tx.stockTransfer.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ organizationId: actor.organizationId, status: "DRAFT" }) }));
    expect(tx.stockTransferHistory.create).toHaveBeenCalledOnce();
    expect(tx.auditLog.create).toHaveBeenCalledOnce();
  });

  it("does not allow a read-only actor to reach the unavailable operation", async () => {
    const probe = noWritePrismaProbe();
    const actor = { ...financeActor(["STOCK_TRANSFER_WRITE"]), isReadOnly: true };
    await expect(createStockTransfer(probe.prisma, actor, {
      transferNumber: "TRF-1",
      sourceWarehouseId: "warehouse-a",
      destWarehouseId: "warehouse-b",
      transferDate: "2026-12-31",
      items: [{ productId: "product-a", quantity: "1.0000" }],
    })).rejects.toMatchObject({ status: 403 });
    expect(probe.writes()).toBe(0);
  });
});
