/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";

vi.mock("@/server/shared/database/prisma", () => ({ getPrisma: vi.fn() }));
vi.mock("@/server/modules/core/auth-session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/modules/core/auth-session")>()),
  requireVerifiedOrgMember: vi.fn(),
}));
import { getPrisma } from "@/server/shared/database/prisma";
import { requireVerifiedOrgMember } from "@/server/modules/core/auth-session";
import { GET, PATCH, POST } from "@/app/api/v1/purchase-requisitions/route";

const defaultActor: VerifiedFinanceActor = {
  userId: "user-a", email: "a@example.com", name: "Buyer A", organizationId: "org-a", membershipId: "membership-a",
  roleKeys: ["OWNER"], permissions: new Set(["PURCHASE_REQUISITION_WRITE", "PURCHASE_REQUISITION_APPROVE", "SUPPLIER_QUOTATION_WRITE", "PURCHASE_ORDER_WRITE"]), isReadOnly: false,
};
function request(method: string, body: unknown, url = "http://local/api/v1/purchase-requisitions") {
  return new Request(url, { method, headers: { "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
const approvedReq = () => ({ id: "req-a", organizationId: "org-a", requisitionNumber: "PR-000001", title: "Parts", status: "APPROVED", warehouseId: "warehouse-a", requiredDate: new Date("2027-03-10T00:00:00Z"), notes: "Urgent", purchaseOrderId: null, items: [
  { id: "ri-a", productId: "product-a", quantity: "2", estimatedUnitPrice: "4" },
  { id: "ri-b", productId: "product-b", quantity: "3", estimatedUnitPrice: "5" },
], quotations: [] });

function setup(options: { actor?: VerifiedFinanceActor; requisition?: any; supplier?: Record<string, unknown> | null; quote?: Record<string, unknown> | null } = {}) {
  let requisition: any = options.requisition === undefined ? approvedReq() : options.requisition;
  const histories: any[] = [];
  const audits: any[] = [];
  const poCreates: any[] = [];
  const locks: string[] = [];
  const quote = options.quote ?? { id: "quote-a", organizationId: "org-a", requisitionId: "req-a", supplierId: "supplier-a", currencyCode: "USD", validUntil: null, items: [
    { requisitionItemId: "ri-a", quantity: "2", unitPrice: "11" }, { requisitionItemId: "ri-b", quantity: "3", unitPrice: "7" },
  ] };
  const tx = {
    $queryRaw: vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => { locks.push(`${strings.join("?")}:${values.join(",")}`); return [{ id: "req-a" }]; }),
    organization: { findUnique: vi.fn(async () => ({ baseCurrencyCode: "USD" })) },
    currency: { findUnique: vi.fn(async () => ({ code: "USD", isActive: true })) },
    supplier: { findUnique: vi.fn(async () => options.supplier === undefined ? { id: "supplier-a", status: "ACTIVE", defaultCurrency: "USD" } : options.supplier) },
    purchaseRequisition: {
      count: vi.fn(async () => 0),
      findUnique: vi.fn(async () => requisition),
      create: vi.fn(async ({ data }: any) => ({ id: "req-created", ...data })),
      update: vi.fn(async ({ data }: any) => { requisition = { ...requisition, ...data }; return requisition; }),
    },
    supplierQuotation: { create: vi.fn(async ({ data }: any) => ({ id: "quote-created", ...data })), findUnique: vi.fn(async () => quote) },
    purchaseOrder: { create: vi.fn(async ({ data }: any) => { poCreates.push(data); return { id: "po-created", ...data }; }) },
    purchaseRequisitionHistory: { create: vi.fn(async ({ data }: any) => { histories.push(data); return data; }) },
    auditLog: { create: vi.fn(async ({ data }: any) => { audits.push(data); return data; }) },
  };
  // This queue models the transaction serialization provided by PostgreSQL's requisition row lock.
  let queue = Promise.resolve();
  const prisma = {
    purchaseRequisition: { findMany: vi.fn(async () => []) },
    $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => {
      let release!: () => void;
      const previous = queue;
      queue = new Promise<void>((resolve) => { release = resolve; });
      await previous;
      try { return await callback(tx); } finally { release(); }
    }),
  };
  vi.mocked(getPrisma).mockReturnValue(prisma as unknown as PrismaClient);
  vi.mocked(requireVerifiedOrgMember).mockResolvedValue(options.actor ?? defaultActor);
  return { tx, prisma, histories, audits, poCreates, locks, get requisition() { return requisition; } };
}

const quoteBody = (patch: Record<string, unknown> = {}) => ({ action: "QUOTE", organizationId: "org-a", requisitionId: "req-a", supplierId: "supplier-a", quotationNumber: "Q-10", currencyCode: "USD", items: [{ requisitionItemId: "ri-a", quantity: "2", unitPrice: "11" }, { requisitionItemId: "ri-b", quantity: "3", unitPrice: "7" }], ...patch });
const generateBody = { action: "GENERATE_PO", organizationId: "org-a", requisitionId: "req-a", quotationId: "quote-a", poNumber: "PO-10" };

beforeEach(() => vi.clearAllMocks());

describe("purchase requisition workflow route", () => {
  it("approves and persists actor, timestamp, history, and audit", async () => {
    const db = setup({ requisition: { ...approvedReq(), status: "SUBMITTED", decidedAt: null, decidedByUserId: null } });
    const response = await PATCH(request("PATCH", { organizationId: "org-a", requisitionId: "req-a", action: "APPROVE" }));
    expect(response.status).toBe(200);
    expect(db.requisition.status).toBe("APPROVED");
    expect(db.requisition.decidedByUserId).toBe("user-a");
    expect(db.requisition.decidedAt).toBeInstanceOf(Date);
    expect(db.histories[0]).toMatchObject({ action: "APPROVE", fromStatus: "SUBMITTED", toStatus: "APPROVED" });
    expect(db.audits[0].action).toBe("APPROVE_PURCHASE_REQUISITION");
  });

  it("rejects missing reasons and persists a valid rejection reason in history", async () => {
    const missing = setup({ requisition: { ...approvedReq(), status: "SUBMITTED" } });
    expect((await PATCH(request("PATCH", { organizationId: "org-a", requisitionId: "req-a", action: "REJECT" }))).status).toBe(400);
    expect(missing.tx.purchaseRequisition.update).not.toHaveBeenCalled();
    const valid = setup({ requisition: { ...approvedReq(), status: "SUBMITTED" } });
    expect((await PATCH(request("PATCH", { organizationId: "org-a", requisitionId: "req-a", action: "REJECT", reason: "Budget hold" }))).status).toBe(200);
    expect(valid.requisition).toMatchObject({ status: "REJECTED", decisionReason: "Budget hold", decidedByUserId: "user-a" });
    expect(valid.histories[0]).toMatchObject({ reason: "Budget hold", fromStatus: "SUBMITTED", toStatus: "REJECTED" });
  });

  it("blocks cross-organization requisition lookup", async () => {
    const db = setup({ actor: { ...defaultActor, organizationId: "org-b" }, requisition: null });
    const response = await PATCH(request("PATCH", { organizationId: "org-b", requisitionId: "req-a", action: "APPROVE" }));
    expect(response.status).toBe(404);
    expect(db.tx.purchaseRequisition.findUnique).toHaveBeenCalledWith({ where: { organizationId_id: { organizationId: "org-b", id: "req-a" } } });
    expect(db.tx.purchaseOrder.create).not.toHaveBeenCalled();
  });

  it("rejects a supplier not owned by the active organization", async () => {
    setup({ supplier: null });
    const response = await POST(request("POST", quoteBody()));
    expect(response.status).toBe(400);
  });

  it("rejects a quotation owned by another requisition", async () => {
    setup({ quote: { id: "quote-other", organizationId: "org-a", requisitionId: "req-other", supplierId: "supplier-a", currencyCode: "USD", items: [{ requisitionItemId: "ri-a", quantity: "2", unitPrice: "11" }, { requisitionItemId: "ri-b", quantity: "3", unitPrice: "7" }] } });
    expect((await POST(request("POST", { ...generateBody, quotationId: "quote-other" }))).status).toBe(400);
  });

  it("rejects cross-requisition quote items and invalid prices", async () => {
    const db = setup();
    expect((await POST(request("POST", quoteBody({ items: [{ requisitionItemId: "other-tenant-line", quantity: "2", unitPrice: "11" }, { requisitionItemId: "ri-b", quantity: "3", unitPrice: "7" }] })))).status).toBe(400);
    expect((await POST(request("POST", quoteBody({ items: [{ requisitionItemId: "ri-a", quantity: "2", unitPrice: "0" }, { requisitionItemId: "ri-b", quantity: "3", unitPrice: "7" }] })))).status).toBe(400);
    expect((await POST(request("POST", quoteBody({ items: [{ requisitionItemId: "ri-a", quantity: "0", unitPrice: "11" }, { requisitionItemId: "ri-b", quantity: "3", unitPrice: "7" }] })))).status).toBe(400);
    expect((await POST(request("POST", quoteBody({ items: [{ requisitionItemId: "ri-a", quantity: "1", unitPrice: "11" }, { requisitionItemId: "ri-b", quantity: "3", unitPrice: "7" }] })))).status).toBe(400);
    expect(db.tx.supplierQuotation.create).not.toHaveBeenCalled();
  });

  it("persists individual quotation quantities and prices", async () => {
    const db = setup();
    expect((await POST(request("POST", quoteBody()))).status).toBe(201);
    expect(db.tx.supplierQuotation.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ items: { create: [
        { organizationId: "org-a", requisitionItemId: "ri-a", quantity: "2", unitPrice: "11" },
        { organizationId: "org-a", requisitionItemId: "ri-b", quantity: "3", unitPrice: "7" },
      ] } }),
    }));
    expect(db.audits[0].action).toBe("RECORD_SUPPLIER_QUOTATION");
  });

  it("rejects inconsistent quotation currency and bad product associations", async () => {
    setup();
    expect((await POST(request("POST", quoteBody({ currencyCode: "EUR" })))).status).toBe(400);
    const db = setup();
    db.tx.purchaseRequisition.create.mockRejectedValueOnce({ code: "P2003" });
    const invalidProductDraft = { action: "CREATE", organizationId: "org-a", title: "Restock", warehouseId: "bad-warehouse", requiredDate: "2027-03-10", items: [{ productId: "foreign-product", quantity: "1", estimatedUnitPrice: "0" }] };
    expect((await POST(request("POST", invalidProductDraft))).status).toBe(400);
  });

  it("generates a PO with each requisition quantity and corresponding quotation price", async () => {
    const db = setup();
    const response = await POST(request("POST", generateBody));
    expect(response.status).toBe(201);
    expect(db.poCreates[0].items.create).toEqual([
      { productId: "product-a", orderedQty: "2", unitPrice: "11", taxRate: "0" },
      { productId: "product-b", orderedQty: "3", unitPrice: "7", taxRate: "0" },
    ]);
    expect(db.requisition.status).toBe("CONVERTED");
    expect(db.histories[0].action).toBe("GENERATE_PO");
    expect(db.audits[0].resourceType).toBe("PurchaseOrder");
  });

  it("prevents a duplicate PO after the requisition has been converted", async () => {
    const db = setup({ requisition: { ...approvedReq(), status: "CONVERTED", purchaseOrderId: "po-existing" } });
    expect((await POST(request("POST", generateBody))).status).toBe(409);
    expect(db.tx.purchaseOrder.create).not.toHaveBeenCalled();
  });

  it("serializes concurrent PO generation and creates only one order", async () => {
    const db = setup();
    const responses = await Promise.all([POST(request("POST", generateBody)), POST(request("POST", generateBody))]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(db.tx.purchaseOrder.create).toHaveBeenCalledTimes(1);
    expect(db.locks).toHaveLength(2);
  });

  it("denies a role without quotation permission", async () => {
    setup({ actor: { ...defaultActor, permissions: new Set(["PURCHASE_REQUISITION_WRITE"]) } });
    expect((await POST(request("POST", quoteBody()))).status).toBe(403);
  });

  it("keeps reads scoped to the organization resolved from membership", async () => {
    const db = setup({ actor: { ...defaultActor, organizationId: "org-real" } });
    expect((await GET(request("GET", undefined, "http://local/api/v1/purchase-requisitions?organizationId=org-requested"))).status).toBe(200);
    expect(db.prisma.purchaseRequisition.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: "org-real" } }));
  });
});
