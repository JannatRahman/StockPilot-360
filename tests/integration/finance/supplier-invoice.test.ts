import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import {
  cancelSupplierInvoice,
  createAndApplyInvoiceAdjustment,
  createSupplierInvoice,
  decideSupplierInvoiceApproval,
  getSupplierInvoiceById,
  postSupplierInvoice,
  submitSupplierInvoice,
} from "@/server/modules/finance/supplier-invoice.service";
import {
  createSupplier,
  listSuppliers,
} from "@/server/modules/finance/supplier.service";
import { seedCurrencies } from "../../../prisma/seeds/currencies.seed";
import {
  FINANCE_PERMISSION_KEYS,
  seedPermissions,
} from "../../../prisma/seeds/permissions.seed";

function loadTestDbUrl(): string {
  const raw = fs.readFileSync("D:/StockPilot-360/.env", "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*TEST_DATABASE_URL\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let val = m[1].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    const parsed = new URL(val);
    if (parsed.pathname !== "/stockpilot_360_test") {
      throw new Error(`SAFETY ABORT: Expected stockpilot_360_test, got ${parsed.pathname}`);
    }
    return val;
  }
  throw new Error("TEST_DATABASE_URL not configured");
}

function makeActor(overrides: Partial<VerifiedFinanceActor> & { userId: string; organizationId: string }): VerifiedFinanceActor {
  return {
    email: `${overrides.userId}@example.com`,
    name: overrides.userId,
    membershipId: `mem-${overrides.userId}`,
    roleKeys: ["OWNER"],
    permissions: new Set(FINANCE_PERMISSION_KEYS),
    isReadOnly: false,
    ...overrides,
  };
}

describe("Phase 5F-3 Supplier Invoice Backend (real PostgreSQL on stockpilot_360_test)", () => {
  let prisma: PrismaClient;
  const runId = `f3-${Date.now()}`;
  const orgA = `org-a-${runId}`;
  const orgB = `org-b-${runId}`;

  let creatorA: VerifiedFinanceActor;
  let approver1A: VerifiedFinanceActor;
  let approver2A: VerifiedFinanceActor;
  let stdApproverNoExceptionA: VerifiedFinanceActor;
  let auditorA: VerifiedFinanceActor;
  let ownerB: VerifiedFinanceActor;

  let supplierId: string;
  let whId: string;
  let prodId: string;
  let po1Id: string;
  let po2Id: string;
  let poItem1Id: string;
  let poItem2Id: string;
  let grnItem1Id: string;
  let grnItem2Id: string;

  beforeAll(async () => {
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: loadTestDbUrl() }),
    });
    await seedCurrencies(prisma);
    await seedPermissions(prisma);

    await prisma.organization.createMany({
      data: [
        { id: orgA, name: "Org A 5F3", slug: `org-a-${runId}`, baseCurrencyCode: "BDT", timezone: "Asia/Dhaka", invoiceQtyTolerancePct: "0", invoicePriceTolerancePct: "2" },
        { id: orgB, name: "Org B 5F3", slug: `org-b-${runId}`, baseCurrencyCode: "BDT", timezone: "Asia/Dhaka" },
      ],
    });

    creatorA = makeActor({ userId: `creator-${runId}`, organizationId: orgA, roleKeys: ["FINANCE_OFFICER"] });
    approver1A = makeActor({ userId: `app1-${runId}`, organizationId: orgA, roleKeys: ["FINANCE_OFFICER"] });
    approver2A = makeActor({ userId: `app2-${runId}`, organizationId: orgA, roleKeys: ["OWNER"] });
    stdApproverNoExceptionA = makeActor({
      userId: `stdapp-${runId}`,
      organizationId: orgA,
      roleKeys: ["FINANCE_OFFICER"],
      permissions: new Set(["SUPPLIER_INVOICE_APPROVE", "SUPPLIER_INVOICE_READ"]),
    });
    auditorA = makeActor({
      userId: `aud-${runId}`,
      organizationId: orgA,
      roleKeys: ["AUDITOR"],
      permissions: new Set(["SUPPLIER_INVOICE_READ", "AP_READ", "FINANCE_REPORT_READ"]),
      isReadOnly: true,
    });
    ownerB = makeActor({ userId: `ownerb-${runId}`, organizationId: orgB });

    // Approval threshold: >= 50,000 BDT requires 2 distinct approvers
    await prisma.invoiceApprovalThreshold.create({
      data: {
        organizationId: orgA,
        name: "High Value 2-Step",
        minBaseAmount: "50000.0000",
        requiredApprovers: 2,
        isActive: true,
      },
    });

    // Accounting periods: Dec 2026 OPEN, Nov 2026 CLOSED
    await prisma.accountingPeriod.createMany({
      data: [
        { organizationId: orgA, code: "2026-11", startDate: new Date("2026-11-01"), endDate: new Date("2026-11-30"), status: "CLOSED" },
        { organizationId: orgA, code: "2026-12", startDate: new Date("2026-12-01"), endDate: new Date("2026-12-31"), status: "OPEN" },
      ],
    });

    // Exchange rate: USD -> BDT on 2026-12-10 = 120.50 (tests 7-day carry-forward on 2026-12-14!)
    await prisma.exchangeRate.create({
      data: {
        organizationId: orgA,
        fromCurrencyCode: "USD",
        toCurrencyCode: "BDT",
        rateDate: new Date("2026-12-10"),
        rate: "120.50000000",
        source: "PROVIDER",
        providerName: "test-feed",
      },
    });

    const wh = await prisma.warehouse.create({
      data: { organizationId: orgA, code: `WH-${runId}`, name: "Dhaka Test WH" },
    });
    whId = wh.id;
    const prod = await prisma.product.create({
      data: { organizationId: orgA, sku: `SKU-${runId}`, name: "Packaging Film" },
    });
    prodId = prod.id;

    const sup = await createSupplier(prisma, creatorA, {
      code: `SUP-${runId}`,
      name: "Padma Poly Test",
      defaultCurrency: "USD",
    });
    supplierId = sup.id;

    // Two POs + Two GRNs for multi-PO/multi-GRN matching
    const po1 = await prisma.purchaseOrder.create({
      data: {
        organizationId: orgA,
        poNumber: `PO1-${runId}`,
        supplierId,
        warehouseId: whId,
        currencyCode: "USD",
        orderDate: new Date("2026-12-01"),
        status: "APPROVED",
        createdByUserId: creatorA.userId,
      },
    });
    po1Id = po1.id;
    const po2 = await prisma.purchaseOrder.create({
      data: {
        organizationId: orgA,
        poNumber: `PO2-${runId}`,
        supplierId,
        warehouseId: whId,
        currencyCode: "USD",
        orderDate: new Date("2026-12-02"),
        status: "APPROVED",
        createdByUserId: creatorA.userId,
      },
    });
    po2Id = po2.id;

    const poi1 = await prisma.purchaseOrderItem.create({
      data: { organizationId: orgA, purchaseOrderId: po1Id, productId: prodId, orderedQty: "100", receivedQty: "100", unitPrice: "10.00" },
    });
    poItem1Id = poi1.id;
    const poi2 = await prisma.purchaseOrderItem.create({
      data: { organizationId: orgA, purchaseOrderId: po2Id, productId: prodId, orderedQty: "50", receivedQty: "50", unitPrice: "10.00" },
    });
    poItem2Id = poi2.id;

    const grn1 = await prisma.goodsReceivedNote.create({
      data: {
        organizationId: orgA,
        grnNumber: `GRN1-${runId}`,
        supplierId,
        warehouseId: whId,
        purchaseOrderId: po1Id,
        receivedDate: new Date("2026-12-05"),
        status: "POSTED",
        receivedByUserId: creatorA.userId,
      },
    });
    const grn2 = await prisma.goodsReceivedNote.create({
      data: {
        organizationId: orgA,
        grnNumber: `GRN2-${runId}`,
        supplierId,
        warehouseId: whId,
        purchaseOrderId: po2Id,
        receivedDate: new Date("2026-12-06"),
        status: "POSTED",
        receivedByUserId: creatorA.userId,
      },
    });

    const gi1 = await prisma.goodsReceivedNoteItem.create({
      data: { organizationId: orgA, grnId: grn1.id, productId: prodId, poItemId: poItem1Id, receivedQty: "100", estimatedUnitCost: "10.00", currencyCode: "USD" },
    });
    grnItem1Id = gi1.id;
    const gi2 = await prisma.goodsReceivedNoteItem.create({
      data: { organizationId: orgA, grnId: grn2.id, productId: prodId, poItemId: poItem2Id, receivedQty: "50", estimatedUnitCost: "10.00", currencyCode: "USD" },
    });
    grnItem2Id = gi2.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("enforces supplier duplicate prevention and strict tenant isolation", async () => {
    await expect(
      createSupplier(prisma, creatorA, {
        code: `sup-${runId}`,
        name: "Duplicate Supplier",
      }),
    ).rejects.toMatchObject({ status: 409, code: "DUPLICATE_SUPPLIER_CODE" });

    const orgBSuppliers = await listSuppliers(prisma, ownerB);
    expect(orgBSuppliers.total).toBe(0);
  });

  it("matches multi-PO/multi-GRN invoice, enforces 2-step SoD, carry-forward FX, exact-once AP, posting, and adjustments", async () => {
    // Total = (100*10 + 50*10) = 1500 USD -> ~180,750 BDT (>= 50,000 => 2 distinct approvers!)
    const draft = await createSupplierInvoice(prisma, creatorA, {
      supplierId,
      invoiceNumber: `INV-${runId}-01`,
      currencyCode: "USD",
      taxMode: "TAX_EXCLUSIVE",
      invoiceDate: "2026-12-14", // Carries forward 2026-12-10 rate (4 days!)
      dueDate: "2027-01-14",
      purchaseOrderIds: [po1Id, po2Id],
      items: [
        {
          productId: prodId,
          poItemId: poItem1Id,
          description: "Lot 1 Film",
          quantity: "100",
          unitPrice: "10.00",
          receiptAllocations: [{ grnItemId: grnItem1Id, allocatedQty: "100" }],
        },
        {
          productId: prodId,
          poItemId: poItem2Id,
          description: "Lot 2 Film",
          quantity: "50",
          unitPrice: "10.00",
          receiptAllocations: [{ grnItemId: grnItem2Id, allocatedQty: "50" }],
        },
      ],
    });
    expect(draft.totalAmount.toString()).toBe("1500");
    expect(draft.requiredApproversCount).toBe(2);
    expect(draft.isNonPo).toBe(false);
    expect(draft.purchaseOrders.length).toBe(2);

    // Duplicate invoice number with different spacing/casing -> 409
    await expect(
      createSupplierInvoice(prisma, creatorA, {
        supplierId,
        invoiceNumber: `  inv ${runId}/01  `,
        currencyCode: "USD",
        invoiceDate: "2026-12-14",
        dueDate: "2027-01-14",
        items: [{ description: "Dup", quantity: "1", unitPrice: "10" }],
      }),
    ).rejects.toMatchObject({ status: 409, code: "DUPLICATE_INVOICE_NUMBER" });

    // Cross-tenant read blocked
    await expect(
      getSupplierInvoiceById(prisma, ownerB, draft.id),
    ).rejects.toMatchObject({ status: 404 });

    // Auditor read allowed, mutation blocked
    await expect(getSupplierInvoiceById(prisma, auditorA, draft.id)).resolves.toBeTruthy();
    await expect(submitSupplierInvoice(prisma, auditorA, draft.id)).rejects.toMatchObject({
      status: 403,
      code: "READ_ONLY_ROLE_FORBIDDEN",
    });

    // Submit -> round 1
    await submitSupplierInvoice(prisma, creatorA, draft.id);

    // Creator self-approval blocked (SoD)
    await expect(
      decideSupplierInvoiceApproval(prisma, creatorA, draft.id, { decision: "APPROVED" }),
    ).rejects.toMatchObject({ status: 403, code: "SOD_VIOLATION" });

    // Round 1 rejection returns to DRAFT and bumps submissionRound to 2
    const rej = await decideSupplierInvoiceApproval(prisma, approver1A, draft.id, {
      decision: "REJECTED",
      comment: "Verify lot count",
    });
    expect(rej.invoice.status).toBe("DRAFT");
    expect(rej.invoice.submissionRound).toBe(2);

    // Resubmit -> round 2
    await submitSupplierInvoice(prisma, creatorA, draft.id);

    // Approver 1 approves round 2 (still needs 2nd distinct approver!)
    const step1 = await decideSupplierInvoiceApproval(prisma, approver1A, draft.id, {
      decision: "APPROVED",
    });
    expect(step1.apRecognized).toBe(false);

    // Approver 2 approves -> FX snapshot (carried forward!) + exact-once AP recognition + locks base currency
    const step2 = await decideSupplierInvoiceApproval(prisma, approver2A, draft.id, {
      decision: "APPROVED",
    });
    expect(step2.apRecognized).toBe(true);
    expect(step2.invoice.status).toBe("APPROVED");
    expect(step2.invoice.fxRate?.toString()).toBe("120.5");
    expect(step2.invoice.fxRateCarriedForward).toBe(true);
    expect(step2.invoice.baseTotalAmount.toString()).toBe("180750");

    const updatedOrg = await prisma.organization.findUniqueOrThrow({ where: { id: orgA } });
    expect(updatedOrg.baseCurrencyLockedAt).not.toBeNull();

    // Verify GRN invoicedQty incremented
    const g1 = await prisma.goodsReceivedNoteItem.findUniqueOrThrow({ where: { id: grnItem1Id } });
    expect(g1.invoicedQty.toString()).toBe("100");

    // Post twice (idempotent) -> AP ledger count for INVOICE_APPROVAL must stay EXACTLY 1!
    const p1 = await postSupplierInvoice(prisma, approver2A, draft.id, "2026-12-15");
    const p2 = await postSupplierInvoice(prisma, approver2A, draft.id, "2026-12-15");
    expect(p1.alreadyPosted).toBe(false);
    expect(p2.alreadyPosted).toBe(true);

    const apCount = await prisma.apLedgerEntry.count({
      where: {
        organizationId: orgA,
        sourceType: "SUPPLIER_INVOICE",
        sourceId: draft.id,
        entryType: "INVOICE_APPROVAL",
      },
    });
    expect(apCount).toBe(1);

    // Cannot cancel POSTED invoice
    await expect(
      cancelSupplierInvoice(prisma, approver2A, draft.id),
    ).rejects.toMatchObject({ status: 422, code: "IMMUTABLE_INVOICE" });

    // DEBIT_NOTE (+100) -> outstanding 1600
    const dn = await createAndApplyInvoiceAdjustment(prisma, approver1A, draft.id, {
      adjustmentNumber: `DN-${runId}`,
      type: "DEBIT_NOTE",
      amount: "100.0000",
      reason: "Additional freight surcharge",
      adjustmentDate: "2026-12-18",
    });
    expect(dn.invoice?.outstandingAmount.toString()).toBe("1600");

    // Over-credit rejected under default REJECT_OVER_CREDIT
    await expect(
      createAndApplyInvoiceAdjustment(prisma, approver1A, draft.id, {
        adjustmentNumber: `CN-OVER-${runId}`,
        type: "CREDIT_NOTE",
        amount: "2000.0000",
        reason: "Full return",
        adjustmentDate: "2026-12-19",
      }),
    ).rejects.toMatchObject({ status: 422, code: "OVER_CREDIT_NOT_ALLOWED" });

    // Over-credit capped cleanly under CAP_AND_CREATE_CREDIT (outstanding=0, excess=400)
    const cn = await createAndApplyInvoiceAdjustment(prisma, approver1A, draft.id, {
      adjustmentNumber: `CN-CAP-${runId}`,
      type: "CREDIT_NOTE",
      amount: "2000.0000",
      reason: "Full return with surplus credit",
      adjustmentDate: "2026-12-19",
      overCreditPolicy: "CAP_AND_CREATE_CREDIT",
    });
    expect(cn.invoice?.outstandingAmount.toString()).toBe("0");
    expect(cn.impact?.excessSupplierCredit).toBe("400.0000");
  });

  it("blocks non-PO and >2% price variance without exception approval, closed periods, and missing FX", async () => {
    // Non-PO invoice
    const nonPo = await createSupplierInvoice(prisma, creatorA, {
      supplierId,
      invoiceNumber: `NONPO-${runId}`,
      isNonPo: true,
      currencyCode: "BDT",
      invoiceDate: "2026-12-15",
      dueDate: "2027-01-15",
      items: [{ description: "Consulting Fee", quantity: "1", unitPrice: "5000" }],
    });
    expect(nonPo.requiresExceptionApproval).toBe(true);
    await submitSupplierInvoice(prisma, creatorA, nonPo.id);

    await expect(
      decideSupplierInvoiceApproval(prisma, stdApproverNoExceptionA, nonPo.id, {
        decision: "APPROVED",
      }),
    ).rejects.toMatchObject({ status: 403, code: "PERMISSION_DENIED" });

    // Price variance (>2%) flagged
    const varInv = await createSupplierInvoice(prisma, creatorA, {
      supplierId,
      invoiceNumber: `VAR-${runId}`,
      currencyCode: "USD",
      invoiceDate: "2026-12-15",
      dueDate: "2027-01-15",
      purchaseOrderIds: [po1Id],
      items: [{ poItemId: poItem1Id, description: "Variance test", quantity: "1", unitPrice: "11.00" }],
    });
    expect(varInv.requiresExceptionApproval).toBe(true);

    // Closed accounting period rejected (2026-11)
    const closedInv = await createSupplierInvoice(prisma, creatorA, {
      supplierId,
      invoiceNumber: `CLOSED-${runId}`,
      currencyCode: "BDT",
      invoiceDate: "2026-12-15",
      dueDate: "2027-01-15",
      items: [{ description: "Closed period check", quantity: "1", unitPrice: "100" }],
    });
    await submitSupplierInvoice(prisma, creatorA, closedInv.id);
    await expect(
      createSupplierInvoice(prisma, creatorA, {
        supplierId,
        invoiceNumber: `BACK-${runId}`,
        currencyCode: "BDT",
        invoiceDate: "2026-11-15",
        dueDate: "2026-12-15",
        items: [{ description: "Backdated", quantity: "1", unitPrice: "100" }],
      }),
    ).rejects.toMatchObject({ status: 422, code: "ACCOUNTING_PERIOD_CLOSED" });

    // Missing FX rate beyond 7-day carry-forward rejected with 422 FX_RATE_MISSING
    const noFxInv = await createSupplierInvoice(prisma, creatorA, {
      supplierId,
      invoiceNumber: `NOFX-${runId}`,
      currencyCode: "EUR",
      invoiceDate: "2026-12-25",
      dueDate: "2027-01-25",
      items: [{ description: "No EUR FX rate", quantity: "1", unitPrice: "100" }],
    });
    await submitSupplierInvoice(prisma, creatorA, noFxInv.id);
    await expect(
      decideSupplierInvoiceApproval(prisma, approver2A, noFxInv.id, {
        decision: "APPROVED",
      }),
    ).rejects.toMatchObject({ status: 422, code: "FX_RATE_MISSING" });
  });
});
