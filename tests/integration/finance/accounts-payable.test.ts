import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import {
  getApAgingReport,
  getApReconciliationReport,
  getApSupplierBalances,
  listApInvoices,
} from "@/server/modules/finance/accounts-payable.service";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import {
  createAndApplyInvoiceAdjustment,
  createSupplierInvoice,
  decideSupplierInvoiceApproval,
  postSupplierInvoice,
  submitSupplierInvoice,
} from "@/server/modules/finance/supplier-invoice.service";
import {
  allocateSupplierPayment,
  createSupplierPaymentDraft,
  postSupplierPayment,
  reverseSupplierPayment,
} from "@/server/modules/finance/supplier-payment.service";
import { createSupplier } from "@/server/modules/finance/supplier.service";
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
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    const parsed = new URL(val);
    if (parsed.pathname !== "/stockpilot_360_test") {
      throw new Error(
        `SAFETY ABORT: Expected stockpilot_360_test, got ${parsed.pathname}`,
      );
    }
    return val;
  }
  throw new Error("TEST_DATABASE_URL not configured");
}

function makeActor(
  overrides: Partial<VerifiedFinanceActor> & {
    userId: string;
    organizationId: string;
  },
): VerifiedFinanceActor {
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

describe("Phase 5F-5 Accounts Payable Backend (real PostgreSQL on stockpilot_360_test)", () => {
  let prisma: PrismaClient;
  const runId = `f5-${Date.now()}`;
  const orgA = `org-a-${runId}`;
  const orgB = `org-b-${runId}`;

  let creatorA: VerifiedFinanceActor;
  let approverA: VerifiedFinanceActor;
  let auditorWithApReadA: VerifiedFinanceActor;
  let userNoApReadA: VerifiedFinanceActor;
  let ownerB: VerifiedFinanceActor;

  let sup1Id: string;
  let sup2Id: string;

  async function issueApprovedInvoice(params: {
    supplierId: string;
    invoiceNumber: string;
    currencyCode: "USD" | "BDT";
    amount: string;
    invoiceDate: string;
    dueDate: string;
  }): Promise<string> {
    const inv = await createSupplierInvoice(prisma, creatorA, {
      supplierId: params.supplierId,
      invoiceNumber: params.invoiceNumber,
      currencyCode: params.currencyCode,
      invoiceDate: params.invoiceDate,
      dueDate: params.dueDate,
      isNonPo: true,
      taxMode: "TAX_EXCLUSIVE",
      items: [
        {
          description: `Item ${params.invoiceNumber}`,
          quantity: "1",
          unitPrice: params.amount,
        },
      ],
    });
    await submitSupplierInvoice(prisma, creatorA, inv.id);
    await decideSupplierInvoiceApproval(prisma, approverA, inv.id, {
      decision: "APPROVED",
    });
    await postSupplierInvoice(prisma, approverA, inv.id, params.invoiceDate);
    return inv.id;
  }

  beforeAll(async () => {
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: loadTestDbUrl() }),
    });
    await seedCurrencies(prisma);
    await seedPermissions(prisma);

    await prisma.organization.createMany({
      data: [
        {
          id: orgA,
          name: "Org A 5F5",
          slug: `org-a-${runId}`,
          baseCurrencyCode: "BDT",
          timezone: "Asia/Dhaka",
        },
        {
          id: orgB,
          name: "Org B 5F5",
          slug: `org-b-${runId}`,
          baseCurrencyCode: "BDT",
          timezone: "Asia/Dhaka",
        },
      ],
    });

    creatorA = makeActor({
      userId: `creator-${runId}`,
      organizationId: orgA,
      roleKeys: ["FINANCE_OFFICER"],
    });
    approverA = makeActor({
      userId: `approver-${runId}`,
      organizationId: orgA,
      roleKeys: ["OWNER"],
    });
    auditorWithApReadA = makeActor({
      userId: `aud-${runId}`,
      organizationId: orgA,
      roleKeys: ["AUDITOR"],
      permissions: new Set(["AP_READ"]),
      isReadOnly: true,
    });
    userNoApReadA = makeActor({
      userId: `noap-${runId}`,
      organizationId: orgA,
      roleKeys: ["FINANCE_OFFICER"],
      permissions: new Set(["SUPPLIER_INVOICE_READ"]),
    });
    ownerB = makeActor({
      userId: `ownerb-${runId}`,
      organizationId: orgB,
    });

    // Open accounting periods spanning Sep-Dec 2026
    await prisma.accountingPeriod.createMany({
      data: [
        { organizationId: orgA, code: "2026-09", startDate: new Date("2026-09-01"), endDate: new Date("2026-09-30"), status: "OPEN" },
        { organizationId: orgA, code: "2026-10", startDate: new Date("2026-10-01"), endDate: new Date("2026-10-31"), status: "OPEN" },
        { organizationId: orgA, code: "2026-11", startDate: new Date("2026-11-01"), endDate: new Date("2026-11-30"), status: "OPEN" },
        { organizationId: orgA, code: "2026-12", startDate: new Date("2026-12-01"), endDate: new Date("2026-12-31"), status: "OPEN" },
      ],
    });

    // Exchange rates for USD -> BDT
    await prisma.exchangeRate.createMany({
      data: [
        { organizationId: orgA, fromCurrencyCode: "USD", toCurrencyCode: "BDT", rateDate: new Date("2026-09-01"), rate: "120.00000000", source: "PROVIDER", providerName: "test-feed" },
        { organizationId: orgA, fromCurrencyCode: "USD", toCurrencyCode: "BDT", rateDate: new Date("2026-10-01"), rate: "120.00000000", source: "PROVIDER", providerName: "test-feed" },
        { organizationId: orgA, fromCurrencyCode: "USD", toCurrencyCode: "BDT", rateDate: new Date("2026-11-01"), rate: "120.00000000", source: "PROVIDER", providerName: "test-feed" },
        { organizationId: orgA, fromCurrencyCode: "USD", toCurrencyCode: "BDT", rateDate: new Date("2026-12-01"), rate: "120.00000000", source: "PROVIDER", providerName: "test-feed" },
        { organizationId: orgA, fromCurrencyCode: "USD", toCurrencyCode: "BDT", rateDate: new Date("2026-12-15"), rate: "118.00000000", source: "PROVIDER", providerName: "test-feed" },
      ],
    });

    sup1Id = (
      await createSupplier(prisma, creatorA, {
        code: `SUP1-${runId}`,
        name: "Alpha Imports",
        defaultCurrency: "USD",
      })
    ).id;
    sup2Id = (
      await createSupplier(prisma, creatorA, {
        code: `SUP2-${runId}`,
        name: "Beta Local",
        defaultCurrency: "BDT",
      })
    ).id;

    // Aging bucket coverage relative to asOfDate = 2026-12-26:
    // - Current (due 2027-01-10): USD $1,000 -> +DEBIT $100 -> partial pay $400 (FX gain +800) => $700 left
    const invCurrentId = await issueApprovedInvoice({
      supplierId: sup1Id,
      invoiceNumber: `AP-CUR-${runId}`,
      currencyCode: "USD",
      amount: "1000.0000",
      invoiceDate: "2026-12-01",
      dueDate: "2027-01-10",
    });
    // - 1-30 days overdue (due 2026-12-10 => 16 days overdue): USD $500 -> paid by reversed payment on 12-15, reversed 12-22!
    const inv1To30Id = await issueApprovedInvoice({
      supplierId: sup1Id,
      invoiceNumber: `AP-16D-${runId}`,
      currencyCode: "USD",
      amount: "500.0000",
      invoiceDate: "2026-11-01",
      dueDate: "2026-12-10",
    });
    // - 31-60 days overdue (due 2026-11-10 => 46 days overdue): BDT 10,000
    await issueApprovedInvoice({
      supplierId: sup2Id,
      invoiceNumber: `AP-46D-${runId}`,
      currencyCode: "BDT",
      amount: "10000.0000",
      invoiceDate: "2026-10-01",
      dueDate: "2026-11-10",
    });
    // - 61-90 days overdue (due 2026-10-10 => 77 days overdue): BDT 20,000
    await issueApprovedInvoice({
      supplierId: sup2Id,
      invoiceNumber: `AP-77D-${runId}`,
      currencyCode: "BDT",
      amount: "20000.0000",
      invoiceDate: "2026-09-01",
      dueDate: "2026-10-10",
    });
    // - 90+ days overdue (due 2026-09-10 => 107 days overdue): BDT 5,000 -> capped CREDIT_NOTE 6,000 => PAID (excess 1,000!)
    const inv90PlusPaidId = await issueApprovedInvoice({
      supplierId: sup2Id,
      invoiceNumber: `AP-107D-${runId}`,
      currencyCode: "BDT",
      amount: "5000.0000",
      invoiceDate: "2026-09-01",
      dueDate: "2026-09-10",
    });
    // - 90+ days overdue open (due 2026-09-15 => 102 days overdue): BDT 7,000
    await issueApprovedInvoice({
      supplierId: sup2Id,
      invoiceNumber: `AP-102D-${runId}`,
      currencyCode: "BDT",
      amount: "7000.0000",
      invoiceDate: "2026-09-01",
      dueDate: "2026-09-15",
    });

    // Debit note on invCurrentId: +$100 USD on 2026-12-05
    await createAndApplyInvoiceAdjustment(prisma, creatorA, invCurrentId, {
      adjustmentNumber: `DN-AP-${runId}`,
      type: "DEBIT_NOTE",
      amount: "100.0000",
      reason: "Freight surcharge",
      adjustmentDate: "2026-12-05",
    });

    // Over-credit note on inv90PlusPaidId with CAP_AND_CREATE_CREDIT: requested 6,000, applied 5,000, excess 1,000
    await createAndApplyInvoiceAdjustment(prisma, creatorA, inv90PlusPaidId, {
      adjustmentNumber: `CN-AP-${runId}`,
      type: "CREDIT_NOTE",
      amount: "6000.0000",
      reason: "Full return + bonus credit",
      adjustmentDate: "2026-12-08",
      overCreditPolicy: "CAP_AND_CREATE_CREDIT",
    });

    // Active USD payment: $600 -> allocate $400 to invCurrentId, keep $200 unallocated credit
    const payActive = await createSupplierPaymentDraft(prisma, creatorA, {
      supplierId: sup1Id,
      paymentNumber: `PAY-AP-ACT-${runId}`,
      currencyCode: "USD",
      amount: "600.0000",
      paymentMethod: "BANK_TRANSFER",
      paymentReference: "TT-AP-ACT",
      paymentDate: "2026-12-15",
    });
    await postSupplierPayment(prisma, creatorA, payActive.id);
    await allocateSupplierPayment(prisma, creatorA, payActive.id, [
      { invoiceId: invCurrentId, paymentCurrencyAmount: "400.0000" },
    ]);

    // Unallocated BDT payment for sup2: 3,000 BDT (proves currency segregation!)
    const payBdt = await createSupplierPaymentDraft(prisma, creatorA, {
      supplierId: sup2Id,
      paymentNumber: `PAY-AP-BDT-${runId}`,
      currencyCode: "BDT",
      amount: "3000.0000",
      paymentMethod: "CASH",
      paymentReference: "CSH-AP-01",
      paymentDate: "2026-12-15",
    });
    await postSupplierPayment(prisma, creatorA, payBdt.id);

    // Reversed USD payment for time-travel test: paid 2026-12-15 ($500 to inv1To30Id), reversed 2026-12-22
    const payRev = await createSupplierPaymentDraft(prisma, creatorA, {
      supplierId: sup1Id,
      paymentNumber: `PAY-AP-REV-${runId}`,
      currencyCode: "USD",
      amount: "500.0000",
      paymentMethod: "CHEQUE",
      paymentReference: "CHQ-AP-REV",
      paymentDate: "2026-12-15",
    });
    await postSupplierPayment(prisma, creatorA, payRev.id);
    await allocateSupplierPayment(prisma, creatorA, payRev.id, [
      { invoiceId: inv1To30Id, paymentCurrencyAmount: "500.0000" },
    ]);
    await reverseSupplierPayment(prisma, creatorA, payRev.id, {
      reason: "Cheque bounced",
      reversalDate: "2026-12-22",
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("computes supplier-wise & currency-wise AP balances, aging buckets, invoice filters, and exact reconciliation", async () => {
    const asOf = "2026-12-26";

    // Read-only AUDITOR with AP_READ succeeds
    const bal = await getApSupplierBalances(prisma, auditorWithApReadA, {
      asOfDate: asOf,
    });
    expect(bal.asOfDate).toBe(asOf);
    expect(bal.balances).toHaveLength(2);

    const usdRow = bal.balances.find((r) => r.currencyCode === "USD")!;
    expect(usdRow.invoicedTotal).toBe("1500.0000");
    expect(usdRow.debitAdjustmentTotal).toBe("100.0000");
    expect(usdRow.settledTotal).toBe("400.0000");
    expect(usdRow.outstandingTotal).toBe("1200.0000"); // 700 + 500
    expect(usdRow.overdueTotal).toBe("500.0000");
    expect(usdRow.unallocatedCreditTotal).toBe("200.0000");
    expect(usdRow.netPayableTotal).toBe("1000.0000");

    const bdtRow = bal.balances.find((r) => r.currencyCode === "BDT")!;
    expect(bdtRow.invoicedTotal).toBe("42000.0000"); // 10k + 20k + 5k + 7k
    expect(bdtRow.creditAdjustmentTotal).toBe("5000.0000"); // capped from 6k
    expect(bdtRow.excessCreditNoteTotal).toBe("1000.0000");
    expect(bdtRow.outstandingTotal).toBe("37000.0000"); // 10k + 20k + 0 + 7k
    expect(bdtRow.overdueTotal).toBe("37000.0000");
    expect(bdtRow.unallocatedCreditTotal).toBe("3000.0000");
    expect(bdtRow.netPayableTotal).toBe("34000.0000");

    // Pagination on supplier balances keeps currencySummaries over full filtered set
    const balPage = await getApSupplierBalances(prisma, auditorWithApReadA, {
      asOfDate: asOf,
      page: 1,
      pageSize: 1,
    });
    expect(balPage.total).toBe(2);
    expect(balPage.balances).toHaveLength(1);
    expect(balPage.currencySummaries).toHaveLength(2);

    // Currency summaries stay segregated (never summed across USD + BDT)
    expect(bal.currencySummaries.map((c) => c.currencyCode)).toEqual([
      "BDT",
      "USD",
    ]);

    // Aging buckets verified across ALL 5 buckets
    const aging = await getApAgingReport(prisma, auditorWithApReadA, {
      asOfDate: asOf,
    });
    const usdAging = aging.currencySummaries.find(
      (c) => c.currencyCode === "USD",
    )!;
    expect(usdAging.buckets).toEqual({
      CURRENT: "700.0000",
      DAYS_1_30: "500.0000",
      DAYS_31_60: "0.0000",
      DAYS_61_90: "0.0000",
      DAYS_90_PLUS: "0.0000",
    });
    expect(usdAging.totalOutstanding).toBe("1200.0000");

    const bdtAging = aging.currencySummaries.find(
      (c) => c.currencyCode === "BDT",
    )!;
    expect(bdtAging.buckets).toEqual({
      CURRENT: "0.0000",
      DAYS_1_30: "0.0000",
      DAYS_31_60: "10000.0000",
      DAYS_61_90: "20000.0000",
      DAYS_90_PLUS: "7000.0000",
    });
    expect(bdtAging.totalOutstanding).toBe("37000.0000");

    // Invoice list filtering & pagination
    const partial = await listApInvoices(prisma, creatorA, {
      asOfDate: asOf,
      paymentStatus: "PARTIALLY_PAID",
    });
    expect(partial.total).toBe(1);
    expect(partial.items[0].invoiceNumber).toBe(`AP-CUR-${runId}`);
    expect(partial.items[0].outstandingAmount).toBe("700.0000");

    const paid = await listApInvoices(prisma, creatorA, {
      asOfDate: asOf,
      paymentStatus: "PAID",
    });
    expect(paid.total).toBe(1);
    expect(paid.items[0].excessCreditAmount).toBe("1000.0000");

    const overduePage = await listApInvoices(prisma, creatorA, {
      asOfDate: asOf,
      overdueOnly: true,
      page: 1,
      pageSize: 2,
    });
    expect(overduePage.total).toBe(4);
    expect(overduePage.items).toHaveLength(2);

    // Reconciliation inside RepeatableRead: exact 0.0000 discrepancy on tx, base FX bridge, and payments!
    const recon = await getApReconciliationReport(prisma, auditorWithApReadA, {
      asOfDate: asOf,
    });
    expect(recon.allReconciled).toBe(true);
    expect(recon.rows).toHaveLength(2);

    const reconUsd = recon.rows.find((r) => r.currencyCode === "USD")!;
    expect(reconUsd.discrepancyAmount).toBe("0.0000");
    expect(reconUsd.baseDiscrepancyAmount).toBe("0.0000");
    expect(reconUsd.paymentAllocationCheckDiscrepancy).toBe("0.0000");
    expect(reconUsd.realizedFxGainLossBase).toBe("800.0000");
    expect(reconUsd.reversedPaymentsTotal).toBe("500.0000");
    expect(reconUsd.isReconciled).toBe(true);

    const reconBdt = recon.rows.find((r) => r.currencyCode === "BDT")!;
    expect(reconBdt.discrepancyAmount).toBe("0.0000");
    expect(reconBdt.baseDiscrepancyAmount).toBe("0.0000");
    expect(reconBdt.excessCreditNotes).toBe("1000.0000");
    expect(reconBdt.isReconciled).toBe(true);
  });

  it("supports exact as-of-date time travel, RBAC checks, tenant isolation, and input validation", async () => {
    // As of 2026-12-16: AFTER payRev (12-15), BEFORE reversal (12-22) -> USD inv1To30 is PAID!
    const balMid = await getApSupplierBalances(prisma, creatorA, {
      asOfDate: "2026-12-16",
      currencyCode: "USD",
    });
    expect(balMid.balances[0].settledTotal).toBe("900.0000"); // 400 + 500
    expect(balMid.balances[0].outstandingTotal).toBe("700.0000"); // only invCurrent open

    const reconMid = await getApReconciliationReport(prisma, creatorA, {
      asOfDate: "2026-12-16",
      currencyCode: "USD",
    });
    expect(reconMid.allReconciled).toBe(true);
    expect(reconMid.rows[0].discrepancyAmount).toBe("0.0000");
    expect(reconMid.rows[0].baseDiscrepancyAmount).toBe("0.0000");

    // Permission check: missing AP_READ -> 403
    await expect(
      getApSupplierBalances(prisma, userNoApReadA),
    ).rejects.toMatchObject({ status: 403, code: "PERMISSION_DENIED" });

    // Strict tenant isolation: ownerB sees 0 rows across all endpoints
    const orgBBal = await getApSupplierBalances(prisma, ownerB);
    const orgBRecon = await getApReconciliationReport(prisma, ownerB);
    expect(orgBBal.balances).toHaveLength(0);
    expect(orgBRecon.rows).toHaveLength(0);
    expect(orgBRecon.allReconciled).toBe(true);

    // Invalid calendar date rejected cleanly
    await expect(
      getApSupplierBalances(prisma, creatorA, { asOfDate: "2026-02-30" }),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_AS_OF_DATE" });
  });
});
