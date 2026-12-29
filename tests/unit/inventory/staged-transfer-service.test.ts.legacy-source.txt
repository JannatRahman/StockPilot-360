import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import { decideStockTransfer, dispatchStockTransfer, receiveStockTransfer, submitStockTransfer } from "@/server/modules/finance/inventory-costing.service";

const actor: VerifiedFinanceActor = { userId: "user-a", email: "a@test", name: "A", organizationId: "org-a", membershipId: "m-a", roleKeys: ["INVENTORY_MANAGER"], permissions: new Set(["STOCK_TRANSFER_WRITE", "STOCK_TRANSFER_APPROVE", "STOCK_TRANSFER_DISPATCH", "STOCK_TRANSFER_RECEIVE"]), isReadOnly: false };
const transfer = (status = "SUBMITTED") => ({ id: "tr-a", organizationId: "org-a", transferNumber: "TR-A", sourceWarehouseId: "wh-a", destWarehouseId: "wh-b", transferDate: new Date("2026-01-01"), status, createdByUserId: "requester", items: [{ id: "ti-a", productId: "p-a", quantity: "5.0000", dispatchedQty: "0.0000", receivedQty: "0.0000", damagedQty: "0.0000", missingQty: "0.0000" }] });
function setup(status = "SUBMITTED", quantity = "10.0000") {
  const record = transfer(status);
  const tx = {
    $queryRaw: vi.fn(async () => [{ quantity }]), $executeRaw: vi.fn(async () => 1),
    stockTransfer: { findUnique: vi.fn(async (input: { where: { organizationId_id: { organizationId: string } } }) => input.where.organizationId_id.organizationId === "org-a" ? record : null), update: vi.fn(async (input: { data: Record<string, unknown> }) => ({ ...record, ...input.data })) },
    stockTransferItem: { update: vi.fn(async () => ({})), findMany: vi.fn(async () => []) },
    stockTransferReceipt: { findUnique: vi.fn(async () => null), create: vi.fn(async () => ({ id: "receipt-a", receivedAt: new Date() })) },
    stockTransferReceiptItem: { create: vi.fn(async () => ({})) },
    stockTransferHistory: { create: vi.fn(async () => ({})) }, auditLog: { create: vi.fn(async () => ({})) },
    inventoryBalance: { update: vi.fn(async () => ({})) }, stockMovement: { create: vi.fn(async () => ({ id: "movement-a" })) },
    accountingPeriod: { findFirst: vi.fn(async () => null) },
    fifoConsumption: { findMany: vi.fn(async () => [{ id: "slice-a", layerId: "layer-a", consumedAt: new Date(), quantityConsumed: "5.0000", unitCost: "4.000000" }]) },
    inventoryCostLayer: { findUnique: vi.fn(async () => ({ currencyCode: "USD" })), create: vi.fn(async () => ({ id: "dest-layer-a" })) },
    inventoryCostEvent: { create: vi.fn(async () => ({ id: "event-a" })) },
  };
  const prisma = { $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)) };
  return { prisma, tx, record };
}

describe("staged stock transfer service", () => {
  it("submits a draft and persists transition audit/history", async () => {
    const { prisma, tx } = setup("DRAFT");
    await submitStockTransfer(prisma as unknown as PrismaClient, actor, "tr-a");
    expect(tx.stockTransfer.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "SUBMITTED", submittedByUserId: "user-a" }) }));
    expect(tx.stockTransferHistory.create).toHaveBeenCalled(); expect(tx.auditLog.create).toHaveBeenCalled();
  });
  it("approves/rejects submitted transfers and blocks missing reason or invalid status", async () => {
    const approved = setup(); await decideStockTransfer(approved.prisma as unknown as PrismaClient, actor, "tr-a", "APPROVE");
    expect(approved.tx.stockTransfer.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "APPROVED" }) }));
    expect(approved.tx.stockTransferHistory.create).toHaveBeenCalled(); expect(approved.tx.auditLog.create).toHaveBeenCalled();
    await expect(decideStockTransfer(approved.prisma as unknown as PrismaClient, actor, "tr-a", "REJECT")).rejects.toThrow("rejection reason");
    const draft = setup("DRAFT"); await expect(decideStockTransfer(draft.prisma as unknown as PrismaClient, actor, "tr-a", "APPROVE")).rejects.toThrow("Only submitted");
  });
  it("enforces no self approval and role permissions", async () => {
    const self = { ...actor, userId: "requester" }; const db = setup();
    await expect(decideStockTransfer(db.prisma as unknown as PrismaClient, self, "tr-a", "APPROVE")).rejects.toThrow("cannot approve their own");
    const noDispatch = { ...actor, permissions: new Set<string>() };
    await expect(decideStockTransfer(db.prisma as unknown as PrismaClient, noDispatch, "tr-a", "APPROVE")).rejects.toThrow("STOCK_TRANSFER_APPROVE");
    await expect(dispatchStockTransfer(db.prisma as unknown as PrismaClient, noDispatch, "tr-a", [{ itemId: "ti-a", quantity: "1" }])).rejects.toThrow("STOCK_TRANSFER_DISPATCH");
    await expect(receiveStockTransfer(db.prisma as unknown as PrismaClient, noDispatch, "tr-a", [{ itemId: "ti-a", receivedQty: "1", damagedQty: "0", missingQty: "0" }])).rejects.toThrow("STOCK_TRANSFER_RECEIVE");
  });
  it("scopes cross-tenant transfer lookup to the actor organization", async () => {
    const db = setup(); const other = { ...actor, organizationId: "org-b" };
    await expect(submitStockTransfer(db.prisma as unknown as PrismaClient, other, "tr-a")).rejects.toThrow("not found");
  });
  it("rejects dispatch when locked source availability is insufficient", async () => {
    const db = setup("APPROVED", "2.0000");
    await expect(dispatchStockTransfer(db.prisma as unknown as PrismaClient, actor, "tr-a", [{ itemId: "ti-a", quantity: "5" }])).rejects.toThrow("Insufficient available stock");
    expect(db.tx.stockMovement.create).not.toHaveBeenCalled();
  });
  it("blocks duplicate dispatch and receipt transitions and rejects excessive receipt quantities", async () => {
    const dispatched = setup("IN_TRANSIT");
    await expect(dispatchStockTransfer(dispatched.prisma as unknown as PrismaClient, actor, "tr-a", [{ itemId: "ti-a", quantity: "1" }])).rejects.toThrow("Only approved");
    const received = setup("RECEIVED");
    await expect(receiveStockTransfer(received.prisma as unknown as PrismaClient, actor, "tr-a", [{ itemId: "ti-a", receivedQty: "1", damagedQty: "0", missingQty: "0" }])).rejects.toThrow("Only dispatched");
    const over = setup("IN_TRANSIT"); over.record.items[0].dispatchedQty = "5.0000";
    await expect(receiveStockTransfer(over.prisma as unknown as PrismaClient, actor, "tr-a", [{ itemId: "ti-a", receivedQty: "4", damagedQty: "1", missingQty: "1" }])).rejects.toThrow("exceed remaining dispatch");
  });
  it("replays a receipt idempotency key without creating another receipt", async () => {
    const db = setup("RECEIVED");
    vi.mocked(db.tx.stockTransferReceipt.findUnique).mockResolvedValue({ id: "receipt-existing", transferId: "tr-a" } as never);
    const result = await receiveStockTransfer(db.prisma as unknown as PrismaClient, actor, "tr-a", [{ itemId: "ti-a", receivedQty: "1", damagedQty: "0", missingQty: "0" }], undefined, "receipt-key");
    expect(result).toMatchObject({ receiptId: "receipt-existing", idempotentReplay: true });
    expect(db.tx.stockTransferReceipt.create).not.toHaveBeenCalled();
  });
});
