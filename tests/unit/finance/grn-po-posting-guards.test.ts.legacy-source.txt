import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import { postGrnToCostLayers } from "@/server/modules/finance/inventory-costing.service";

function makeActor(): VerifiedFinanceActor {
  return {
    userId: "owner-1",
    email: "owner@example.com",
    name: "Owner",
    organizationId: "org-a",
    membershipId: "mem-1",
    roleKeys: ["OWNER"],
    permissions: new Set(["INVENTORY_COST_WRITE"]),
    isReadOnly: false,
  };
}

interface GuardFixtureOptions {
  grn?: Record<string, unknown>;
  grnLockRows?: Array<{ id: string }>;
  poLockRows?: Array<{ id: string }>;
  po?: Record<string, unknown> | null;
  poItems?: Array<Record<string, unknown>>;
}

function setupPostingTx(options: GuardFixtureOptions) {
  const grn = {
    id: "grn-1",
    organizationId: "org-a",
    grnNumber: "GRN-1",
    status: "DRAFT",
    supplierId: "sup-1",
    warehouseId: "wh-1",
    purchaseOrderId: "po-1",
    receivedDate: new Date("2026-12-10T00:00:00.000Z"),
    items: [
      {
        id: "gi-1",
        productId: "prod-1",
        poItemId: "poi-1",
        receivedQty: "5.0000",
      },
    ],
    ...options.grn,
  };
  const po =
    options.po === undefined
      ? { id: "po-1", supplierId: "sup-1", warehouseId: "wh-1", status: "APPROVED" }
      : options.po;
  const poItems = options.poItems ?? [
    { id: "poi-1", productId: "prod-1", orderedQty: "10.0000", receivedQty: "0.0000" },
  ];

  const $queryRaw = vi
    .fn()
    .mockResolvedValueOnce(options.grnLockRows ?? [{ id: "grn-1" }])
    .mockResolvedValueOnce(options.poLockRows ?? [{ id: "po-1" }])
    .mockResolvedValue([{ id: "poi-1" }]);

  const tx = {
    $queryRaw,
    goodsReceivedNote: {
      findUnique: vi.fn(async () => grn),
      update: vi.fn(() => {
        throw new Error("GRN status must not be updated when guard validation fails");
      }),
    },
    purchaseOrder: {
      findUnique: vi.fn(async () => po),
      update: vi.fn(() => {
        throw new Error("PO status must not be updated when guard validation fails");
      }),
    },
    purchaseOrderItem: {
      findMany: vi.fn(async () => poItems),
    },
    inventoryCostLayer: {
      findMany: vi.fn(async () => []),
    },
  };

  const prisma = {
    $transaction: vi.fn(async (fn: (inner: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  return prisma as unknown as PrismaClient;
}

describe("postGrnToCostLayers purchase-order guards", () => {
  it("rejects posting against DRAFT, SUBMITTED, CANCELLED, RECEIVED, or unknown PO statuses", async () => {
    for (const status of ["DRAFT", "SUBMITTED", "CANCELLED", "RECEIVED"]) {
      const prisma = setupPostingTx({ po: { id: "po-1", supplierId: "sup-1", warehouseId: "wh-1", status } });
      await expect(postGrnToCostLayers(prisma, makeActor(), "grn-1")).rejects.toMatchObject({
        status: 422,
        code: "PURCHASE_ORDER_NOT_RECEIVABLE",
      });
    }
  });

  it("rejects cross-tenant GRN or PO locks with 404 before any mutation", async () => {
    const missingGrn = setupPostingTx({ grnLockRows: [] });
    await expect(postGrnToCostLayers(missingGrn, makeActor(), "grn-1")).rejects.toMatchObject({
      status: 404,
      code: "GRN_NOT_FOUND",
    });

    const missingPo = setupPostingTx({ poLockRows: [] });
    await expect(postGrnToCostLayers(missingPo, makeActor(), "grn-1")).rejects.toMatchObject({
      status: 404,
      code: "PURCHASE_ORDER_NOT_FOUND",
    });
  });

  it("enforces supplier/warehouse match, PO item link integrity, and outstanding quantity limits", async () => {
    const wrongWarehouse = setupPostingTx({
      po: { id: "po-1", supplierId: "sup-1", warehouseId: "wh-other", status: "APPROVED" },
    });
    await expect(postGrnToCostLayers(wrongWarehouse, makeActor(), "grn-1")).rejects.toMatchObject({
      status: 422,
      code: "GRN_PURCHASE_ORDER_MISMATCH",
    });

    const missingPoItemId = setupPostingTx({
      grn: {
        items: [{ id: "gi-1", productId: "prod-1", poItemId: null, receivedQty: "2.0000" }],
      },
    });
    await expect(postGrnToCostLayers(missingPoItemId, makeActor(), "grn-1")).rejects.toMatchObject({
      status: 422,
      code: "PO_ITEM_REQUIRED",
    });

    const crossPoItem = setupPostingTx({
      poItems: [],
    });
    await expect(postGrnToCostLayers(crossPoItem, makeActor(), "grn-1")).rejects.toMatchObject({
      status: 422,
      code: "PO_ITEM_LINK_MISMATCH",
    });

    const excess = setupPostingTx({
      poItems: [{ id: "poi-1", productId: "prod-1", orderedQty: "10.0000", receivedQty: "8.0000" }],
    });
    await expect(postGrnToCostLayers(excess, makeActor(), "grn-1")).rejects.toMatchObject({
      status: 422,
      code: "PO_RECEIPT_EXCEEDS_OUTSTANDING",
    });

    const nonPoWithPoItem = setupPostingTx({
      grn: { purchaseOrderId: null },
    });
    await expect(postGrnToCostLayers(nonPoWithPoItem, makeActor(), "grn-1")).rejects.toMatchObject({
      status: 422,
      code: "PO_ITEM_WITHOUT_PURCHASE_ORDER",
    });
  });
});
