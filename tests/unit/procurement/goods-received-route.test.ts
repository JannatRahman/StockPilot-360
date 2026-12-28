import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";

vi.mock("@/server/shared/database/prisma", () => ({
  getPrisma: vi.fn(),
}));

vi.mock("@/server/modules/core/auth-session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/modules/core/auth-session")>();
  return {
    ...actual,
    requireVerifiedOrgMember: vi.fn(),
  };
});

import { getPrisma } from "@/server/shared/database/prisma";
import { requireVerifiedOrgMember } from "@/server/modules/core/auth-session";
import { POST } from "@/app/api/v1/goods-received-notes/route";

function makeActor(overrides: Partial<VerifiedFinanceActor> = {}): VerifiedFinanceActor {
  return {
    userId: "receiver-1",
    email: "receiver@example.com",
    name: "Receiver",
    organizationId: "org-a",
    membershipId: "mem-1",
    roleKeys: ["OWNER"],
    permissions: new Set(["INVENTORY_COST_WRITE"]),
    isReadOnly: false,
    ...overrides,
  };
}

const poFixture = {
  id: "po-1",
  organizationId: "org-a",
  supplierId: "sup-1",
  warehouseId: "wh-1",
  status: "SENT_TO_SUPPLIER",
  items: [
    { id: "poi-1", productId: "prod-1", orderedQty: "10.0000", receivedQty: "4.0000" },
  ],
};

function setupDb(po: unknown = poFixture) {
  const tx = {
    purchaseOrder: {
      findUnique: vi.fn(async () => po),
    },
    goodsReceivedNote: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: "grn-1",
        status: "DRAFT",
        ...data,
        items: [],
      })),
    },
  };
  const prisma = {
    $transaction: vi.fn(async (fn: (inner: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  vi.mocked(getPrisma).mockReturnValue(prisma as unknown as PrismaClient);
  return tx;
}

function postGrn(body: unknown) {
  return POST(
    new Request("http://localhost/api/v1/goods-received-notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

const baseBody = {
  organizationId: "org-a",
  grnNumber: "GRN-500",
  supplierId: "sup-1",
  warehouseId: "wh-1",
  purchaseOrderId: "po-1",
  receivedDate: "2026-12-28",
  items: [
    {
      productId: "prod-1",
      poItemId: "poi-1",
      receivedQty: "6",
      estimatedUnitCost: "25",
      currencyCode: "USD",
    },
  ],
};

describe("POST /api/v1/goods-received-notes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireVerifiedOrgMember).mockResolvedValue(makeActor());
  });

  it("creates a PO-linked draft GRN for an outstanding SENT_TO_SUPPLIER item", async () => {
    const tx = setupDb();
    const response = await postGrn(baseBody);
    expect(response.status).toBe(201);
    expect(tx.goodsReceivedNote.create).toHaveBeenCalledTimes(1);
  });

  it("rejects zero received quantities with 400 before touching the database", async () => {
    const tx = setupDb();
    const response = await postGrn({
      ...baseBody,
      items: [{ ...baseBody.items[0], receivedQty: "0.0000" }],
    });
    expect(response.status).toBe(400);
    expect(tx.purchaseOrder.findUnique).not.toHaveBeenCalled();
  });

  it("rejects non-receivable PO statuses, supplier/warehouse mismatches, and missing PO item links with 422", async () => {
    const draftTx = setupDb({ ...poFixture, status: "DRAFT" });
    expect(await postGrn(baseBody)).toHaveProperty("status", 422);
    expect(draftTx.goodsReceivedNote.create).not.toHaveBeenCalled();

    setupDb();
    const mismatch = await postGrn({ ...baseBody, warehouseId: "wh-other" });
    expect(mismatch.status).toBe(422);
    expect(await mismatch.json()).toMatchObject({ code: "GRN_PURCHASE_ORDER_MISMATCH" });

    setupDb();
    const missingPoItem = await postGrn({
      ...baseBody,
      items: [{ ...baseBody.items[0], poItemId: null }],
    });
    expect(missingPoItem.status).toBe(422);
    expect(await missingPoItem.json()).toMatchObject({ code: "PO_ITEM_REQUIRED" });

    setupDb();
    const wrongProduct = await postGrn({
      ...baseBody,
      items: [{ ...baseBody.items[0], productId: "prod-other" }],
    });
    expect(wrongProduct.status).toBe(422);
    expect(await wrongProduct.json()).toMatchObject({ code: "PO_ITEM_LINK_MISMATCH" });
  });

  it("rejects receipts exceeding outstanding PO quantity including multi-line duplicates", async () => {
    const tx = setupDb();
    const response = await postGrn({
      ...baseBody,
      items: [
        { ...baseBody.items[0], receivedQty: "4" },
        { ...baseBody.items[0], receivedQty: "3" },
      ],
    });
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ code: "PO_RECEIPT_EXCEEDS_OUTSTANDING" });
    expect(tx.goodsReceivedNote.create).not.toHaveBeenCalled();
  });

  it("allows non-PO receipts but rejects poItemId without a purchaseOrderId, and blocks cross-tenant POs", async () => {
    const nonPoTx = setupDb();
    const nonPo = await postGrn({
      ...baseBody,
      purchaseOrderId: null,
      items: [{ ...baseBody.items[0], poItemId: null }],
    });
    expect(nonPo.status).toBe(201);
    expect(nonPoTx.purchaseOrder.findUnique).not.toHaveBeenCalled();

    setupDb();
    const orphanPoItem = await postGrn({ ...baseBody, purchaseOrderId: null });
    expect(orphanPoItem.status).toBe(422);
    expect(await orphanPoItem.json()).toMatchObject({ code: "PO_ITEM_WITHOUT_PURCHASE_ORDER" });

    setupDb(null);
    const crossTenant = await postGrn(baseBody);
    expect(crossTenant.status).toBe(404);
    expect(await crossTenant.json()).toMatchObject({ code: "PURCHASE_ORDER_NOT_FOUND" });
  });
});
