import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import {
  createStockTransfer,
  decideStockTransfer,
  dispatchStockTransfer,
  listStockTransfers,
  receiveStockTransfer,
  submitStockTransfer,
} from "@/server/modules/finance/inventory-costing.service";

const actor: VerifiedFinanceActor = {
  userId: "user-a", email: "a@test", name: "A", organizationId: "org-a",
  membershipId: "m-a", roleKeys: ["INVENTORY_MANAGER"],
  permissions: new Set(["STOCK_TRANSFER_READ", "STOCK_TRANSFER_WRITE", "STOCK_TRANSFER_APPROVE", "STOCK_TRANSFER_DISPATCH", "STOCK_TRANSFER_RECEIVE"]),
  isReadOnly: false,
};

function transfer(status = "SUBMITTED", items = [
  { id: "ti-a", productId: "p-a", quantity: "5.0000", dispatchedQty: "0.0000", receivedQty: "0.0000", damagedQty: "0.0000", missingQty: "0.0000" },
]) {
  return {
    id: "tr-a", organizationId: "org-a", transferNumber: "TR-A", sourceWarehouseId: "wh-a",
    destWarehouseId: "wh-b", transferDate: new Date("2026-01-01T00:00:00.000Z"), status,
    createdByUserId: "requester", items,
  };
}

function setup(status = "SUBMITTED", sourceQty = "10.0000", reservedQty = "0.0000") {
  const record = transfer(status);
  let destinationQty = "0.0000";
  const tx = {
    $queryRaw: vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings.join(" ");
      if (sql.includes('"InventoryCostLayer"')) return [{ id: "layer-a", receivedAt: new Date("2025-01-01"), originalQty: "10.0000", remainingQty: "10.0000", originalUnitCost: "4.000000", effectiveUnitCost: "4.000000", currencyCode: "USD", originLayerId: null }];
      const warehouseId = values.find((value) => value === "wh-a" || value === "wh-b");
      return [{ quantity: warehouseId === "wh-b" ? destinationQty : sourceQty }];
    }),
    $executeRaw: vi.fn(async () => 1),
    stockTransfer: {
      findUnique: vi.fn(async (input: { where: { organizationId_id: { organizationId: string } } }) => input.where.organizationId_id.organizationId === "org-a" ? record : null),
      update: vi.fn(async (input: { data: Record<string, unknown> }) => Object.assign(record, input.data)),
      count: vi.fn(async () => 1), findMany: vi.fn(async () => [record]), create: vi.fn(async () => record),
    },
    stockTransferItem: {
      update: vi.fn(async (input: { where: { organizationId_id: { id: string } }; data: Record<string, unknown> }) => {
        const item = record.items.find((entry) => entry.id === input.where.organizationId_id.id);
        if (item) Object.assign(item, input.data);
        return item;
      }),
      findMany: vi.fn(async () => record.items),
    },
    stockTransferReceipt: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async () => ({ id: "receipt-a", transferId: "tr-a", reason: null, receivedAt: new Date() })),
    },
    stockTransferReceiptItem: { create: vi.fn(async (input: { data: Record<string, unknown> }) => input.data) },
    stockTransferHistory: { create: vi.fn(async (input: { data: Record<string, unknown> }) => input.data) },
    auditLog: { create: vi.fn(async (input: { data: Record<string, unknown> }) => input.data) },
    inventoryBalance: {
      findMany: vi.fn(async () => [{ productId: "p-a", reservedQuantity: reservedQty }]),
      update: vi.fn(async (input: { where: { organizationId_productId_warehouseId: { warehouseId: string } }; data: Record<string, unknown> }) => {
        if (input.where.organizationId_productId_warehouseId.warehouseId === "wh-b") destinationQty = String(input.data.quantity);
        return input.data;
      }),
    },
    stockMovement: { create: vi.fn(async () => ({ id: `movement-${Math.random()}` })) },
    accountingPeriod: { findFirst: vi.fn(async () => null) },
    fifoConsumption: { findMany: vi.fn(async () => [{ id: "slice-a", layerId: "layer-a", consumedAt: new Date("2026-01-01"), quantityConsumed: "5.0000", unitCost: "4.000000" }]), create: vi.fn(async () => ({ id: "consumption-a" })) },
    inventoryCostLayer: { findUnique: vi.fn(async () => ({ currencyCode: "USD" })), update: vi.fn(async () => ({})), create: vi.fn(async () => ({ id: "dest-layer-a" })) },
    inventoryCostEvent: { create: vi.fn(async () => ({ id: "event-a" })) },
    warehouse: { findUnique: vi.fn(async () => ({ id: "wh-a", isActive: true })) },
    product: { findUnique: vi.fn(async () => ({ id: "p-a", status: "ACTIVE" })) },
  };
  const prisma = { $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)), ...tx };
  return { prisma, tx, record };
}

describe("staged stock transfer service", () => {
  it("creates multi-item drafts and lists transfers within the actor organization", async () => {
    const db = setup("DRAFT");
    await createStockTransfer(db.prisma as unknown as PrismaClient, actor, {
      transferNumber: "TR-A", sourceWarehouseId: "wh-a", destWarehouseId: "wh-b", transferDate: "2026-01-01",
      items: [{ productId: "p-a", quantity: "2" }, { productId: "p-b", quantity: "3" }],
    });
    expect(db.tx.stockTransfer.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        items: { create: [{ productId: "p-a", quantity: "2.0000" }, { productId: "p-b", quantity: "3.0000" }] },
      }),
    }));
    expect(db.tx.stockTransferHistory.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "CREATE", toStatus: "DRAFT" }) }));
    await listStockTransfers(db.prisma as unknown as PrismaClient, actor, { status: "SUBMITTED", page: 1, pageSize: 25 });
    expect(db.tx.stockTransfer.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: "org-a", status: "SUBMITTED" } }));
    const otherOrg = { ...actor, organizationId: "org-b" };
    await listStockTransfers(db.prisma as unknown as PrismaClient, otherOrg);
    expect(db.tx.stockTransfer.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: { organizationId: "org-b" } }));
  });

  it("submits drafts and records approval/rejection transitions", async () => {
    const submitted = setup("DRAFT");
    await submitStockTransfer(submitted.prisma as unknown as PrismaClient, actor, "tr-a");
    expect(submitted.tx.stockTransfer.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "SUBMITTED", submittedByUserId: "user-a" }) }));
    await decideStockTransfer(submitted.prisma as unknown as PrismaClient, actor, "tr-a", "APPROVE");
    expect(submitted.tx.stockTransfer.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "APPROVED" }) }));
    const reject = setup("SUBMITTED");
    await expect(decideStockTransfer(reject.prisma as unknown as PrismaClient, actor, "tr-a", "REJECT")).rejects.toThrow("rejection reason");
    const rejected = setup("SUBMITTED");
    await expect(decideStockTransfer(rejected.prisma as unknown as PrismaClient, actor, "tr-a", "REJECT", "Incorrect quantity")).resolves.toMatchObject({ status: "REJECTED", decisionReason: "Incorrect quantity" });
  });

  it("rejects self-approval, cross-organization access and invalid transitions", async () => {
    const db = setup("SUBMITTED");
    await expect(decideStockTransfer(db.prisma as unknown as PrismaClient, { ...actor, userId: "requester" }, "tr-a", "APPROVE")).rejects.toThrow("cannot approve their own");
    await expect(submitStockTransfer(db.prisma as unknown as PrismaClient, { ...actor, organizationId: "org-b" }, "tr-a")).rejects.toThrow("not found");
    await expect(dispatchStockTransfer(db.prisma as unknown as PrismaClient, actor, "tr-a", [{ itemId: "ti-a", quantity: "1" }])).rejects.toThrow("Only approved");
  });

  it("deducts source inventory at dispatch and rejects reserved or insufficient stock", async () => {
    const db = setup("APPROVED", "10.0000", "6.0000");
    await expect(dispatchStockTransfer(db.prisma as unknown as PrismaClient, actor, "tr-a", [{ itemId: "ti-a", quantity: "5" }])).rejects.toThrow("Insufficient available stock");
    expect(db.tx.stockMovement.create).not.toHaveBeenCalled();

    const ok = setup("APPROVED", "10.0000", "2.0000");
    const result = await dispatchStockTransfer(ok.prisma as unknown as PrismaClient, actor, "tr-a", [{ itemId: "ti-a", quantity: "5" }]);
    expect(result.status).toBe("IN_TRANSIT");
    expect(ok.tx.inventoryBalance.update).toHaveBeenCalledWith(expect.objectContaining({ data: { quantity: "5.0000" } }));
    expect(ok.tx.stockMovement.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ direction: "OUT", balanceAfter: "5.0000" }) }));
    await expect(dispatchStockTransfer(ok.prisma as unknown as PrismaClient, actor, "tr-a", [{ itemId: "ti-a", quantity: "5" }])).rejects.toThrow("Only approved");
  });

  it("adds only accepted partial receipt quantities and then completes the transfer", async () => {
    const db = setup("IN_TRANSIT");
    db.record.items[0].dispatchedQty = "5.0000";
    const partial = await receiveStockTransfer(db.prisma as unknown as PrismaClient, actor, "tr-a", [{ itemId: "ti-a", receivedQty: "2", damagedQty: "1", missingQty: "0" }], undefined, "receipt-one");
    expect(partial).toMatchObject({ transfer: { status: "PARTIALLY_RECEIVED" } });
    expect(db.tx.inventoryBalance.update).toHaveBeenCalledWith(expect.objectContaining({ data: { quantity: "2.0000" } }));
    await expect(receiveStockTransfer(db.prisma as unknown as PrismaClient, actor, "tr-a", [{ itemId: "ti-a", receivedQty: "2", damagedQty: "0", missingQty: "0" }], undefined, "receipt-two")).resolves.toMatchObject({ transfer: { status: "RECEIVED" } });
    expect(db.tx.stockMovement.create).toHaveBeenCalledTimes(2);
    expect(db.tx.inventoryBalance.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: { quantity: "4.0000" } }));
  });

  it("replays receipt keys without changing stock again and rejects excess quantities", async () => {
    const db = setup("IN_TRANSIT");
    db.record.items[0].dispatchedQty = "5.0000";
    await expect(receiveStockTransfer(db.prisma as unknown as PrismaClient, actor, "tr-a", [{ itemId: "ti-a", receivedQty: "4", damagedQty: "1", missingQty: "1" }], undefined, "receipt-over")).rejects.toThrow("exceed remaining dispatch");
    expect(db.tx.stockMovement.create).not.toHaveBeenCalled();
    db.tx.stockTransferReceipt.findUnique.mockResolvedValue({ id: "receipt-existing", transferId: "tr-a", reason: null, items: [{ transferItemId: "ti-a", receivedQty: "2", damagedQty: "0", missingQty: "0", reason: null }] } as never);
    await expect(receiveStockTransfer(db.prisma as unknown as PrismaClient, actor, "tr-a", [{ itemId: "ti-a", receivedQty: "2", damagedQty: "0", missingQty: "0" }], undefined, "receipt-over")).resolves.toMatchObject({ receiptId: "receipt-existing", idempotentReplay: true });
    expect(db.tx.stockMovement.create).not.toHaveBeenCalled();
    await expect(receiveStockTransfer(db.prisma as unknown as PrismaClient, actor, "tr-a", [{ itemId: "ti-a", receivedQty: "3", damagedQty: "0", missingQty: "0" }], undefined, "receipt-over")).rejects.toThrow("different receipt details");
  });
});
