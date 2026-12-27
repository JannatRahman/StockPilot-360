import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import {
  getApAgingAnalyticsReport,
  getCogsReport,
  getCurrencyFinancialSummaryReport,
  getFifoCostHistoryReport,
  getGeneralFinancialSummaryReport,
  getInventoryValuationReport,
  getLandedCostSummaryReport,
  getRealizedFxReport,
  getSupplierInvoiceReport,
  getSupplierOutstandingBalancesReport,
  getSupplierPaymentReport,
  getUnrealizedFxReport,
} from "@/server/modules/finance/financial-reports.service";
import {
  allocateLandedCostDocument,
  createLandedCostDocument,
  createOpeningInventoryCostLayer,
  dispatchFulfillmentWithFifoCogs,
} from "@/server/modules/finance/inventory-costing.service";
import {
  createSupplierInvoice,
  decideSupplierInvoiceApproval,
  postSupplierInvoice,
  submitSupplierInvoice,
} from "@/server/modules/finance/supplier-invoice.service";
import {
  allocateSupplierPayment,
  createSupplierPaymentDraft,
  postSupplierPayment,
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
      throw new Error(`SAFETY ABORT: Expected stockpilot_360_test, got ${parsed.pathname}`);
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

describe("Phase 5F-7 Financial Reports & Analytics Backend (real PostgreSQL on stockpilot_360_test)", () => {
  let prisma: PrismaClient;
  const runId = `f7-${Date.now()}`;
  const orgA = `org-a-${runId}`;
  const orgB = `org-b-${runId}`;

  let creatorA: VerifiedFinanceActor;
  let approverA: VerifiedFinanceActor;
  let reportOnlyAuditorA: VerifiedFinanceActor;
  let noReportPermA: VerifiedFinanceActor;
  let ownerB: VerifiedFinanceActor;

  beforeAll(async () => {
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: loadTestDbUrl() }),
    });
    await seedCurrencies(prisma);
    await seedPermissions(prisma);

    await prisma.organization.createMany({
      data: [
        { id: orgA, name: "Org A 5F7", slug: `org-a-${runId}`, baseCurrencyCode: "BDT", timezone: "Asia/Dhaka" },
        { id: orgB, name: "Org B 5F7", slug: `org-b-${runId}`, baseCurrencyCode: "BDT", timezone: "Asia/Dhaka" },
      ],
    });

    creatorA = makeActor({ userId: `creator-${runId}`, organizationId: orgA, roleKeys: ["FINANCE_OFFICER"] });
    approverA = makeActor({ userId: `approver-${runId}`, organizationId: orgA, roleKeys: ["OWNER"] });
    reportOnlyAuditorA = makeActor({
      userId: `aud-${runId}`,
      organizationId: orgA,
      roleKeys: ["AUDITOR"],
      permissions: new Set(["FINANCE_REPORT_READ"]),
      isReadOnly: true,
    });
    noReportPermA = makeActor({
      userId: `norep-${runId}`,
      organizationId: orgA,
      roleKeys: ["FINANCE_OFFICER"],
      permissions: new Set(["SUPPLIER_INVOICE_READ"]),
    });
    ownerB = makeActor({ userId: `owner-b-${runId}`, organizationId: orgB });

    await prisma.accountingPeriod.create({
      data: { organizationId: orgA, code: "2026-12", startDate: new Date("2026-12-01"), endDate: new Date("2026-12-31"), status: "OPEN" },
    });

    // USD -> BDT rates: 120 on Dec 1 (invoice), 118 on Dec 10 (payment -> realized gain +2 per USD), 123 on Dec 26 (unrealized loss -3 per USD)
    await prisma.exchangeRate.createMany({
      data: [
        { organizationId: orgA, fromCurrencyCode: "USD", toCurrencyCode: "BDT", rateDate: new Date("2026-12-01"), rate: "120.00000000", source: "PROVIDER" },
        { organizationId: orgA, fromCurrencyCode: "USD", toCurrencyCode: "BDT", rateDate: new Date("2026-12-10"), rate: "118.00000000", source: "PROVIDER" },
        { organizationId: orgA, fromCurrencyCode: "USD", toCurrencyCode: "BDT", rateDate: new Date("2026-12-26"), rate: "123.00000000", source: "PROVIDER" },
      ],
    });

    const sup = await createSupplier(prisma, creatorA, {
      code: `SUP-RPT-${runId}`,
      name: "Global Parts",
      defaultCurrency: "USD",
    });

    // Invoice USD $1,000 booked at 120 -> partial payment $400 at 118 => realized FX gain = 400*(120-118) = +800 BDT
    // Remaining open USD $600 at closing rate 123 => unrealized FX = 600*(120-123) = -1,800 BDT (loss!)
    const inv = await createSupplierInvoice(prisma, creatorA, {
      supplierId: sup.id,
      invoiceNumber: `INV-RPT-${runId}`,
      currencyCode: "USD",
      invoiceDate: "2026-12-01",
      dueDate: "2027-01-10",
      isNonPo: true,
      items: [{ description: "Chipset", quantity: "1", unitPrice: "1000.0000" }],
    });
    await submitSupplierInvoice(prisma, creatorA, inv.id);
    await decideSupplierInvoiceApproval(prisma, approverA, inv.id, { decision: "APPROVED" });
    await postSupplierInvoice(prisma, approverA, inv.id, "2026-12-01");

    const pay = await createSupplierPaymentDraft(prisma, creatorA, {
      supplierId: sup.id,
      paymentNumber: `PAY-RPT-${runId}`,
      currencyCode: "USD",
      amount: "400.0000",
      paymentMethod: "BANK_TRANSFER",
      paymentReference: "TT-RPT-1",
      paymentDate: "2026-12-10",
    });
    await postSupplierPayment(prisma, creatorA, pay.id);
    await allocateSupplierPayment(prisma, creatorA, pay.id, [
      { invoiceId: inv.id, paymentCurrencyAmount: "400.0000" },
    ]);

    // Inventory + Landed Cost + COGS
    const wh = await prisma.warehouse.create({
      data: { organizationId: orgA, code: `WH-RPT-${runId}`, name: "Central WH" },
    });
    const prod = await prisma.product.create({
      data: { organizationId: orgA, sku: `SKU-RPT-${runId}`, name: "Sensor Module" },
    });
    const open = await createOpeningInventoryCostLayer(prisma, approverA, {
      warehouseId: wh.id,
      productId: prod.id,
      quantity: "10.0000",
      unitCost: "100.000000",
      currencyCode: "BDT",
      businessDate: "2026-12-01",
    });
    const lc = await createLandedCostDocument(prisma, approverA, {
      documentNumber: `LC-RPT-${runId}`,
      costType: "CUSTOMS_DUTY",
      allocationMethod: "VALUE",
      currencyCode: "BDT",
      totalAmount: "200.0000",
      documentDate: "2026-12-02",
    });
    await allocateLandedCostDocument(prisma, approverA, lc.document.id, {
      targetLayerIds: [open.layer!.id],
      businessDate: "2026-12-02",
    });
    // Now 10 units @ 120 BDT = 1,200 BDT. Sell 4 units => COGS 480 BDT, remaining valuation = 720 BDT!
    const so = await prisma.salesOrder.create({
      data: {
        organizationId: orgA,
        orderNumber: `SO-RPT-${runId}`,
        customerName: "Retail Co",
        warehouseId: wh.id,
        currencyCode: "BDT",
        orderDate: new Date("2026-12-08"),
        createdByUserId: approverA.userId,
        items: {
          create: [{ productId: prod.id, orderedQty: "4.0000", unitPrice: "250.000000" }],
        },
      },
      include: { items: true },
    });
    await dispatchFulfillmentWithFifoCogs(prisma, approverA, {
      salesOrderId: so.id,
      fulfillmentNo: `FUL-RPT-${runId}`,
      dispatchDate: "2026-12-08",
      items: [{ salesOrderItemId: so.items[0].id, quantity: "4.0000" }],
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("serves all 12 authoritative reports to FINANCE_REPORT_READ auditor with exact decimals", async () => {
    const asOf = "2026-12-26";

    const [
      invRpt,
      payRpt,
      agingRpt,
      balRpt,
      valLive,
      valAsOfMid,
      historyRpt,
      cogsRpt,
      realizedFx,
      unrealizedFx,
      landedRpt,
      currencyRpt,
      summaryRpt,
    ] = await Promise.all([
      getSupplierInvoiceReport(prisma, reportOnlyAuditorA),
      getSupplierPaymentReport(prisma, reportOnlyAuditorA),
      getApAgingAnalyticsReport(prisma, reportOnlyAuditorA, { asOfDate: asOf }),
      getSupplierOutstandingBalancesReport(prisma, reportOnlyAuditorA, { asOfDate: asOf }),
      getInventoryValuationReport(prisma, reportOnlyAuditorA),
      getInventoryValuationReport(prisma, reportOnlyAuditorA, { asOfDate: "2026-12-03" }),
      getFifoCostHistoryReport(prisma, reportOnlyAuditorA),
      getCogsReport(prisma, reportOnlyAuditorA),
      getRealizedFxReport(prisma, reportOnlyAuditorA, { asOfDate: asOf }),
      getUnrealizedFxReport(prisma, reportOnlyAuditorA, { asOfDate: asOf }),
      getLandedCostSummaryReport(prisma, reportOnlyAuditorA),
      getCurrencyFinancialSummaryReport(prisma, reportOnlyAuditorA, { asOfDate: asOf }),
      getGeneralFinancialSummaryReport(prisma, reportOnlyAuditorA, { asOfDate: asOf }),
    ]);

    expect(invRpt.total).toBe(1);
    expect(invRpt.currencySummaries[0].invoicedTotal).toBe("1000.0000");

    expect(payRpt.total).toBe(1);
    expect(payRpt.currencySummaries[0].postedAmountTotal).toBe("400.0000");

    expect(agingRpt.currencySummaries[0].buckets.CURRENT).toBe("600.0000");
    expect(balRpt.currencySummaries[0].outstandingTotal).toBe("600.0000");

    expect(valLive.currencySummaries[0].totalValuation).toBe("720.0000");
    expect(valAsOfMid.currencySummaries[0].totalValuation).toBe("1200.0000"); // before Dec 8 sale

    expect(historyRpt.total).toBe(3); // opening + landed cost + consumption
    expect(cogsRpt.currencySummaries[0].totalCogs).toBe("480.0000");

    expect(realizedFx.summary.totalGainBase).toBe("800.0000");
    expect(realizedFx.summary.netRealizedFxBase).toBe("800.0000");

    expect(unrealizedFx.summary.totalLossBase).toBe("-1800.0000");
    expect(unrealizedFx.summary.netUnrealizedFxBase).toBe("-1800.0000");

    expect(landedRpt.summary.totalBaseAmount).toBe("200.0000");
    expect(landedRpt.summary.totalAllocatedBase).toBe("200.0000");

    expect(currencyRpt.summaries.map((s) => s.currencyCode)).toEqual(["BDT", "USD"]);
    expect(summaryRpt.reportsAvailable).toHaveLength(12);
    expect(summaryRpt.realizedFxSummaryBase.netRealizedFxBase).toBe("800.0000");
    expect(summaryRpt.unrealizedFxSummaryBase.netUnrealizedFxBase).toBe("-1800.0000");
  });

  it("enforces FINANCE_REPORT_READ permission and strict tenant isolation", async () => {
    await expect(
      getGeneralFinancialSummaryReport(prisma, noReportPermA),
    ).rejects.toMatchObject({ status: 403, code: "PERMISSION_DENIED" });

    const orgBSummary = await getGeneralFinancialSummaryReport(prisma, ownerB);
    expect(orgBSummary.accountsPayableByCurrency).toHaveLength(0);
    expect(orgBSummary.inventoryValuationByCurrency).toHaveLength(0);
    expect(orgBSummary.cogsByCurrency).toHaveLength(0);
  });
});
