import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { addDecimalStrings } from "@/server/modules/finance/decimal";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import {
  createSupplierInvoice,
  decideSupplierInvoiceApproval,
  postSupplierInvoice,
  submitSupplierInvoice,
} from "@/server/modules/finance/supplier-invoice.service";
import {
  allocateSupplierPayment,
  createSupplierPaymentDraft,
  getSupplierPaymentById,
  getUnallocatedSupplierCredits,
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

describe("Phase 5F-4 Supplier Payment Backend (real PostgreSQL on stockpilot_360_test)", () => {
  let prisma: PrismaClient;
  const runId = `f4-${Date.now()}`;
  const orgA = `org-a-${runId}`;
  const orgB = `org-b-${runId}`;

  let creatorA: VerifiedFinanceActor;
  let approverA: VerifiedFinanceActor;
  let officerNoReverseA: VerifiedFinanceActor;
  let auditorA: VerifiedFinanceActor;
  let ownerB: VerifiedFinanceActor;

  let supplier1Id: string;
  let supplier2Id: string;
  let usdInv1Id: string; // $1000.0000 @ 120.00 BDT
  let usdInv2Id: string; // $500.0000 @ 120.00 BDT
  let usdInv3Sup2Id: string; // belongs to supplier2
  let bdtInvId: string; // 20000 BDT @ 1.00

  async function createApprovedUsdInvoice(
    supplierId: string,
    invoiceNumber: string,
    unitPrice: string,
  ): Promise<string> {
    const inv = await createSupplierInvoice(prisma, creatorA, {
      supplierId,
      invoiceNumber,
      invoiceDate: "2026-12-10",
      dueDate: "2027-01-09",
      currencyCode: "USD",
      isNonPo: true,
      taxMode: "TAX_EXCLUSIVE",
      items: [
        {
          description: `Non-PO service ${invoiceNumber}`,
          quantity: "1",
          unitPrice,
        },
      ],
    });
    await submitSupplierInvoice(prisma, creatorA, inv.id);
    await decideSupplierInvoiceApproval(prisma, approverA, inv.id, {
      decision: "APPROVED",
    });
    await postSupplierInvoice(prisma, approverA, inv.id, "2026-12-10");
    return inv.id;
  }

  async function createApprovedBdtInvoice(
    supplierId: string,
    invoiceNumber: string,
    unitPrice: string,
  ): Promise<string> {
    const inv = await createSupplierInvoice(prisma, creatorA, {
      supplierId,
      invoiceNumber,
      invoiceDate: "2026-12-10",
      dueDate: "2027-01-09",
      currencyCode: "BDT",
      isNonPo: true,
      taxMode: "TAX_EXCLUSIVE",
      items: [
        {
          description: `Local service ${invoiceNumber}`,
          quantity: "1",
          unitPrice,
        },
      ],
    });
    await submitSupplierInvoice(prisma, creatorA, inv.id);
    await decideSupplierInvoiceApproval(prisma, approverA, inv.id, {
      decision: "APPROVED",
    });
    await postSupplierInvoice(prisma, approverA, inv.id, "2026-12-10");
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
          name: "Org A 5F4",
          slug: `org-a-${runId}`,
          baseCurrencyCode: "BDT",
          timezone: "Asia/Dhaka",
        },
        {
          id: orgB,
          name: "Org B 5F4",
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
    officerNoReverseA = makeActor({
      userId: `norev-${runId}`,
      organizationId: orgA,
      roleKeys: ["FINANCE_OFFICER"],
      permissions: new Set([
        "SUPPLIER_PAYMENT_READ",
        "SUPPLIER_PAYMENT_WRITE",
        "SUPPLIER_PAYMENT_POST",
      ]),
    });
    auditorA = makeActor({
      userId: `aud-${runId}`,
      organizationId: orgA,
      roleKeys: ["AUDITOR"],
      permissions: new Set(["SUPPLIER_PAYMENT_READ", "AP_READ"]),
      isReadOnly: true,
    });
    ownerB = makeActor({
      userId: `ownerb-${runId}`,
      organizationId: orgB,
    });

    await prisma.accountingPeriod.createMany({
      data: [
        {
          organizationId: orgA,
          code: "2026-11",
          startDate: new Date("2026-11-01"),
          endDate: new Date("2026-11-30"),
          status: "CLOSED",
        },
        {
          organizationId: orgA,
          code: "2026-12",
          startDate: new Date("2026-12-01"),
          endDate: new Date("2026-12-31"),
          status: "OPEN",
        },
      ],
    });

    // FX rates:
    // - 2026-12-10: USD -> BDT = 120.00 (invoice date)
    // - 2026-12-15: USD -> BDT = 118.00 (payment date -> FX Gain of +2 BDT/USD)
    // - 2026-12-15: EUR -> BDT = 130.00 (cross-currency test)
    // - 2026-12-01: GBP -> BDT = 150.00 (older than 7 days from 2026-12-15 -> FX_RATE_MISSING)
    await prisma.exchangeRate.createMany({
      data: [
        {
          organizationId: orgA,
          fromCurrencyCode: "USD",
          toCurrencyCode: "BDT",
          rateDate: new Date("2026-12-10"),
          rate: "120.00000000",
          source: "PROVIDER",
          providerName: "test-feed",
        },
        {
          organizationId: orgA,
          fromCurrencyCode: "USD",
          toCurrencyCode: "BDT",
          rateDate: new Date("2026-12-15"),
          rate: "118.00000000",
          source: "PROVIDER",
          providerName: "test-feed",
        },
        {
          organizationId: orgA,
          fromCurrencyCode: "EUR",
          toCurrencyCode: "BDT",
          rateDate: new Date("2026-12-15"),
          rate: "130.00000000",
          source: "PROVIDER",
          providerName: "test-feed",
        },
        {
          organizationId: orgA,
          fromCurrencyCode: "GBP",
          toCurrencyCode: "BDT",
          rateDate: new Date("2026-12-01"),
          rate: "150.00000000",
          source: "PROVIDER",
          providerName: "test-feed",
        },
      ],
    });

    const sup1 = await createSupplier(prisma, creatorA, {
      code: `SUP1-${runId}`,
      name: "Apex Exports",
      defaultCurrency: "USD",
    });
    const sup2 = await createSupplier(prisma, creatorA, {
      code: `SUP2-${runId}`,
      name: "Delta Traders",
      defaultCurrency: "USD",
    });
    supplier1Id = sup1.id;
    supplier2Id = sup2.id;

    usdInv1Id = await createApprovedUsdInvoice(
      supplier1Id,
      `INV-USD1-${runId}`,
      "1000.0000",
    );
    usdInv2Id = await createApprovedUsdInvoice(
      supplier1Id,
      `INV-USD2-${runId}`,
      "500.0000",
    );
    usdInv3Sup2Id = await createApprovedUsdInvoice(
      supplier2Id,
      `INV-SUP2-${runId}`,
      "400.0000",
    );
    bdtInvId = await createApprovedBdtInvoice(
      supplier1Id,
      `INV-BDT1-${runId}`,
      "20000.0000",
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("enforces draft guards, separate posting FX snapshot, carry-forward, FX_RATE_MISSING, and idempotent post", async () => {
    // Closed accounting period rejected
    await expect(
      createSupplierPaymentDraft(prisma, creatorA, {
        supplierId: supplier1Id,
        paymentNumber: `PAY-CLOSED-${runId}`,
        currencyCode: "USD",
        amount: "100.0000",
        paymentMethod: "BANK_TRANSFER",
        paymentReference: "REF-CLOSED",
        paymentDate: "2026-11-15",
      }),
    ).rejects.toMatchObject({ status: 422, code: "ACCOUNTING_PERIOD_CLOSED" });

    // Draft idempotency
    const idemDraftKey = `draft-idem-${runId}`;
    const d1 = await createSupplierPaymentDraft(prisma, creatorA, {
      supplierId: supplier1Id,
      paymentNumber: `PAY-IDEM-${runId}`,
      currencyCode: "USD",
      amount: "1800.0000",
      paymentMethod: "BANK_TRANSFER",
      paymentReference: "TT-2026-001",
      paymentDate: "2026-12-15",
      idempotencyKey: idemDraftKey,
    });
    const d2 = await createSupplierPaymentDraft(prisma, creatorA, {
      supplierId: supplier1Id,
      paymentNumber: `PAY-IDEM-DUP-${runId}`,
      currencyCode: "USD",
      amount: "1800.0000",
      paymentMethod: "BANK_TRANSFER",
      paymentReference: "TT-2026-001",
      paymentDate: "2026-12-15",
      idempotencyKey: idemDraftKey,
    });
    expect(d2.id).toBe(d1.id);

    // Cannot allocate a DRAFT payment
    await expect(
      allocateSupplierPayment(prisma, creatorA, d1.id, [
        { invoiceId: usdInv1Id, paymentCurrencyAmount: "100.0000" },
      ]),
    ).rejects.toMatchObject({ status: 422, code: "PAYMENT_NOT_POSTED" });

    // Post payment -> snapshots exact 2026-12-15 rate (118.00)
    const p1 = await postSupplierPayment(prisma, creatorA, d1.id);
    expect(p1.alreadyPosted).toBe(false);
    expect(p1.payment.status).toBe("POSTED");
    expect(p1.payment.fxRate?.toString()).toBe("118");
    expect(p1.payment.fxRateCarriedForward).toBe(false);
    expect(p1.payment.baseAmount?.toString()).toBe("212400"); // 1800 * 118

    // Re-post is idempotent
    const p2 = await postSupplierPayment(prisma, creatorA, d1.id);
    expect(p2.alreadyPosted).toBe(true);
    expect(p2.payment.id).toBe(d1.id);

    // Carry-forward rate flagged (2026-12-18 uses 2026-12-15 USD rate = 118)
    const cfDraft = await createSupplierPaymentDraft(prisma, creatorA, {
      supplierId: supplier1Id,
      paymentNumber: `PAY-CF-${runId}`,
      currencyCode: "USD",
      amount: "50.0000",
      paymentMethod: "CASH",
      paymentReference: "CASH-CF",
      paymentDate: "2026-12-18",
    });
    const cfPosted = await postSupplierPayment(prisma, creatorA, cfDraft.id);
    expect(cfPosted.payment.fxRateCarriedForward).toBe(true);
    expect(cfPosted.payment.fxRateDate?.toISOString().slice(0, 10)).toBe("2026-12-15");

    // Stale FX rate (> 7 days) blocks posting with FX_RATE_MISSING
    const gbpDraft = await createSupplierPaymentDraft(prisma, creatorA, {
      supplierId: supplier1Id,
      paymentNumber: `PAY-GBP-${runId}`,
      currencyCode: "GBP",
      amount: "10.0000",
      paymentMethod: "CHEQUE",
      paymentReference: "CHQ-GBP",
      paymentDate: "2026-12-15",
    });
    await expect(
      postSupplierPayment(prisma, creatorA, gbpDraft.id),
    ).rejects.toMatchObject({ status: 422, code: "FX_RATE_MISSING" });
  });

  it("allocates across multiple invoices, tracks unallocated credit by currency, records FX gain, handles idempotency & concurrency, and reverses cleanly", async () => {
    // 1. Create & post a $1,200 USD payment (for $600 inv1 + $300 inv2, leaving $300 credit)
    const payUsd = await createSupplierPaymentDraft(prisma, creatorA, {
      supplierId: supplier1Id,
      paymentNumber: `PAY-MULTI-${runId}`,
      currencyCode: "USD",
      amount: "1200.0000",
      paymentMethod: "BANK_TRANSFER",
      paymentReference: "TT-MULTI-01",
      paymentDate: "2026-12-15",
    });
    await postSupplierPayment(prisma, creatorA, payUsd.id);

    // Create & post a BDT payment with unallocated credit to prove currency segregation
    const payBdt = await createSupplierPaymentDraft(prisma, creatorA, {
      supplierId: supplier1Id,
      paymentNumber: `PAY-BDT-${runId}`,
      currencyCode: "BDT",
      amount: "5000.0000",
      paymentMethod: "MOBILE_FINANCIAL_SERVICE",
      paymentReference: "BKASH-001",
      paymentDate: "2026-12-15",
    });
    await postSupplierPayment(prisma, creatorA, payBdt.id);

    // Cross-tenant & RBAC checks
    await expect(
      getSupplierPaymentById(prisma, ownerB, payUsd.id),
    ).rejects.toMatchObject({ status: 404, code: "PAYMENT_NOT_FOUND" });
    await expect(
      createSupplierPaymentDraft(prisma, auditorA, {
        supplierId: supplier1Id,
        paymentNumber: `PAY-AUD-${runId}`,
        currencyCode: "BDT",
        amount: "100.0000",
        paymentMethod: "CASH",
        paymentReference: "AUD-NO",
        paymentDate: "2026-12-15",
      }),
    ).rejects.toMatchObject({ status: 403, code: "READ_ONLY_ROLE_FORBIDDEN" });

    // Cross-supplier allocation rejected
    await expect(
      allocateSupplierPayment(prisma, creatorA, payUsd.id, [
        { invoiceId: usdInv3Sup2Id, paymentCurrencyAmount: "100.0000" },
      ]),
    ).rejects.toMatchObject({ status: 422, code: "SUPPLIER_MISMATCH" });

    // Multi-invoice + partial allocation with idempotency key
    const allocKey = `alloc-batch-${runId}`;
    const allocRes1 = await allocateSupplierPayment(
      prisma,
      creatorA,
      payUsd.id,
      [
        { invoiceId: usdInv1Id, paymentCurrencyAmount: "600.0000" },
        { invoiceId: usdInv2Id, paymentCurrencyAmount: "300.0000" },
      ],
      allocKey,
    );
    expect(allocRes1.idempotentReplay).toBe(false);
    expect(allocRes1.allocations).toHaveLength(2);
    expect(allocRes1.payment.allocatedAmount.toString()).toBe("900");
    expect(allocRes1.payment.unallocatedAmount.toString()).toBe("300");

    // Verify realized FX gain: 600 * (120 - 118) = +1200, 300 * (120 - 118) = +600
    const fxGains = allocRes1.allocations.map((a) =>
      a.realizedFxGainLossBase.toString(),
    );
    expect(fxGains).toEqual(["1200", "600"]);

    // Idempotent replay returns same rows without mutating balances
    const allocResReplay = await allocateSupplierPayment(
      prisma,
      creatorA,
      payUsd.id,
      [
        { invoiceId: usdInv1Id, paymentCurrencyAmount: "600.0000" },
        { invoiceId: usdInv2Id, paymentCurrencyAmount: "300.0000" },
      ],
      allocKey,
    );
    expect(allocResReplay.idempotentReplay).toBe(true);
    expect(allocResReplay.payment.unallocatedAmount.toString()).toBe("300");

    // Verify unallocated credits segregated by currency (USD and BDT separate rows!)
    const credits = await getUnallocatedSupplierCredits(
      prisma,
      creatorA,
      supplier1Id,
    );
    const usdCredit = credits.totalsBySupplierAndCurrency.find(
      (c) => c.supplierId === supplier1Id && c.currencyCode === "USD",
    );
    const bdtCredit = credits.totalsBySupplierAndCurrency.find(
      (c) => c.supplierId === supplier1Id && c.currencyCode === "BDT",
    );
    expect(usdCredit).toBeDefined();
    expect(bdtCredit).toBeDefined();
    expect(bdtCredit!.totalUnallocatedCredit).toBe("5000.0000");

    // Over-allocation rejected
    await expect(
      allocateSupplierPayment(prisma, creatorA, payUsd.id, [
        { invoiceId: usdInv1Id, paymentCurrencyAmount: "300.0001" },
      ]),
    ).rejects.toMatchObject({ status: 422, code: "PAYMENT_OVER_ALLOCATION" });

    // Invoice over-settlement rejected (usdInv2 has 200.0000 left)
    await expect(
      allocateSupplierPayment(prisma, creatorA, payUsd.id, [
        { invoiceId: usdInv2Id, paymentCurrencyAmount: "250.0000" },
      ]),
    ).rejects.toMatchObject({ status: 422, code: "INVOICE_OVER_SETTLEMENT" });

    // Concurrent allocation race on the remaining $300 credit:
    // Two concurrent $200 requests -> EXACTLY ONE must succeed, one must fail with 422!
    const [race1, race2] = await Promise.allSettled([
      allocateSupplierPayment(prisma, creatorA, payUsd.id, [
        { invoiceId: usdInv1Id, paymentCurrencyAmount: "200.0000" },
      ]),
      allocateSupplierPayment(prisma, creatorA, payUsd.id, [
        { invoiceId: usdInv1Id, paymentCurrencyAmount: "200.0000" },
      ]),
    ]);
    const fulfilled = [race1, race2].filter((r) => r.status === "fulfilled");
    const rejected = [race1, race2].filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({
      status: 422,
      code: "PAYMENT_OVER_ALLOCATION",
    });

    // Check balances before reversal: payUsd allocated=1100, unallocated=100; inv1 settled=800, out=200; inv2 settled=300, out=200
    const beforePay = await getSupplierPaymentById(prisma, creatorA, payUsd.id);
    expect(beforePay.allocatedAmount.toString()).toBe("1100");
    expect(beforePay.unallocatedAmount.toString()).toBe("100");

    // Missing SUPPLIER_PAYMENT_REVERSE permission rejected with 403
    await expect(
      reverseSupplierPayment(prisma, officerNoReverseA, payUsd.id, {
        reason: "Should fail without permission",
      }),
    ).rejects.toMatchObject({ status: 403 });

    // Full payment reversal succeeds
    const rev = await reverseSupplierPayment(prisma, creatorA, payUsd.id, {
      reason: "Bank wire bounced",
      reversalDate: "2026-12-20",
    });
    expect(rev.payment.status).toBe("REVERSED");
    expect(rev.payment.amount.toString()).toBe("1200"); // original amount preserved
    expect(rev.payment.allocatedAmount.toString()).toBe("0");
    expect(rev.payment.unallocatedAmount.toString()).toBe("1200");
    expect(rev.reversedAllocationCount).toBe(3);

    // Invoices fully restored to original outstanding amounts
    const inv1After = await prisma.supplierInvoice.findUniqueOrThrow({
      where: { organizationId_id: { organizationId: orgA, id: usdInv1Id } },
    });
    const inv2After = await prisma.supplierInvoice.findUniqueOrThrow({
      where: { organizationId_id: { organizationId: orgA, id: usdInv2Id } },
    });
    expect(inv1After.settledAmount.toString()).toBe("0");
    expect(inv1After.outstandingAmount.toString()).toBe("1000");
    expect(inv2After.settledAmount.toString()).toBe("0");
    expect(inv2After.outstandingAmount.toString()).toBe("500");

    // Double reversal blocked
    await expect(
      reverseSupplierPayment(prisma, creatorA, payUsd.id, {
        reason: "Attempt duplicate reversal",
      }),
    ).rejects.toMatchObject({ status: 409, code: "PAYMENT_ALREADY_REVERSED" });

    // Reversed payment must NOT appear in unallocated supplier credits
    const creditsAfterRev = await getUnallocatedSupplierCredits(
      prisma,
      creatorA,
      supplier1Id,
    );
    expect(
      creditsAfterRev.payments.some((p) => p.id === payUsd.id),
    ).toBe(false);

    // AP ledger entries for allocations + reversals of payUsd net to exactly 0
    const allocIds = beforePay.allocations.map((a) => a.id);
    const revSourceIds = allocIds.map((id) => `${rev.reversal.id}:${id}`);
    const ledgerRows = await prisma.apLedgerEntry.findMany({
      where: {
        organizationId: orgA,
        OR: [
          { entryType: "PAYMENT_ALLOCATION", sourceId: { in: allocIds } },
          { entryType: "ALLOCATION_REVERSAL", sourceId: { in: revSourceIds } },
        ],
      },
    });
    expect(ledgerRows).toHaveLength(6); // 3 allocations + 3 reversals
    const netAmount = ledgerRows.reduce(
      (sum, row) => addDecimalStrings(sum, row.amount.toString(), 4),
      "0.0000",
    );
    const netBase = ledgerRows.reduce(
      (sum, row) => addDecimalStrings(sum, row.baseAmount.toString(), 4),
      "0.0000",
    );
    expect(netAmount).toBe("0.0000");
    expect(netBase).toBe("0.0000");

    // Cross-currency check: EUR payment against BDT invoice requires invoiceCurrencyAmount
    const payEur = await createSupplierPaymentDraft(prisma, creatorA, {
      supplierId: supplier1Id,
      paymentNumber: `PAY-EUR-${runId}`,
      currencyCode: "EUR",
      amount: "100.0000",
      paymentMethod: "BANK_TRANSFER",
      paymentReference: "SWIFT-EUR-01",
      paymentDate: "2026-12-15",
    });
    await postSupplierPayment(prisma, creatorA, payEur.id);

    await expect(
      allocateSupplierPayment(prisma, creatorA, payEur.id, [
        { invoiceId: bdtInvId, paymentCurrencyAmount: "50.0000" },
      ]),
    ).rejects.toMatchObject({
      status: 400,
      code: "CROSS_CURRENCY_AMOUNT_REQUIRED",
    });

    const crossAlloc = await allocateSupplierPayment(prisma, creatorA, payEur.id, [
      {
        invoiceId: bdtInvId,
        paymentCurrencyAmount: "50.0000",
        invoiceCurrencyAmount: "6500.0000",
      },
    ]);
    expect(crossAlloc.allocations[0].realizedFxGainLossBase.toString()).toBe("0");
  });
});
