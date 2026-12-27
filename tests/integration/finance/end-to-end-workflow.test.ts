import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import {
  getApReconciliationReport,
  getApSupplierBalances,
} from "@/server/modules/finance/accounts-payable.service";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import {
  getCogsReport,
  getGeneralFinancialSummaryReport,
  getInventoryValuationReport,
  getRealizedFxReport,
  getUnrealizedFxReport,
} from "@/server/modules/finance/financial-reports.service";
import {
  allocateLandedCostDocument,
  createLandedCostDocument,
  createStockTransfer,
  dispatchFulfillmentWithFifoCogs,
  postGrnToCostLayers,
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
  overrides: Partial<VerifiedFinanceActor> & { userId: string; organizationId: string },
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

describe("End-to-End ERP Workflow: Invoice -> Payment -> AP -> FIFO -> Inventory -> COGS", () => {
  let prisma: PrismaClient;
  const runId = `e2e-${Date.now()}`;
  const orgId = `org-e2e-${runId}`;
  const otherOrgId = `org-other-${runId}`;
  let creator: VerifiedFinanceActor;
  let approver: VerifiedFinanceActor;
  let auditor: VerifiedFinanceActor;
  let otherOwner: VerifiedFinanceActor;

  beforeAll(async () => {
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: loadTestDbUrl() }),
    });
    await seedCurrencies(prisma);
    await seedPermissions(prisma);

    await prisma.organization.createMany({
      data: [
        { id: orgId, name: "E2E Corp", slug: `e2e-${runId}`, baseCurrencyCode: "BDT", timezone: "Asia/Dhaka" },
        { id: otherOrgId, name: "Isolated Corp", slug: `iso-${runId}`, baseCurrencyCode: "BDT", timezone: "Asia/Dhaka" },
      ],
    });

    creator = makeActor({ userId: `e2e-creator-${runId}`, organizationId: orgId, roleKeys: ["FINANCE_OFFICER"] });
    approver = makeActor({ userId: `e2e-approver-${runId}`, organizationId: orgId, roleKeys: ["OWNER"] });
    auditor = makeActor({
      userId: `e2e-auditor-${runId}`,
      organizationId: orgId,
      roleKeys: ["AUDITOR"],
      permissions: new Set(["FINANCE_REPORT_READ", "AP_READ", "INVENTORY_COST_READ"]),
      isReadOnly: true,
    });
    otherOwner = makeActor({ userId: `e2e-other-${runId}`, organizationId: otherOrgId });

    await prisma.accountingPeriod.create({
      data: { organizationId: orgId, code: "2026-12", startDate: new Date("2026-12-01"), endDate: new Date("2026-12-31"), status: "OPEN" },
    });

    await prisma.exchangeRate.createMany({
      data: [
        { organizationId: orgId, fromCurrencyCode: "USD", toCurrencyCode: "BDT", rateDate: new Date("2026-12-01"), rate: "120.00000000", source: "PROVIDER" },
        { organizationId: orgId, fromCurrencyCode: "USD", toCurrencyCode: "BDT", rateDate: new Date("2026-12-10"), rate: "118.00000000", source: "PROVIDER" },
        { organizationId: orgId, fromCurrencyCode: "USD", toCurrencyCode: "BDT", rateDate: new Date("2026-12-20"), rate: "121.00000000", source: "PROVIDER" },
      ],
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("executes full procurement-to-pay and order-to-COGS lifecycle with zero reconciliation drift", async () => {
    // 1. Setup Supplier, Warehouses & Product
    const supplier = await createSupplier(prisma, creator, {
      code: `SUP-${runId}`,
      name: "Apex Global Supply",
      defaultCurrency: "USD",
    });
    const whMain = await prisma.warehouse.create({
      data: { organizationId: orgId, code: `MAIN-${runId}`, name: "Dhaka Hub" },
    });
    const whBranch = await prisma.warehouse.create({
      data: { organizationId: orgId, code: `BR-${runId}`, name: "Chittagong Branch" },
    });
    const product = await prisma.product.create({
      data: { organizationId: orgId, sku: `MOTOR-${runId}`, name: "Industrial Motor" },
    });

    // 2. Purchase Order (10 units @ 100 USD)
    const po = await prisma.purchaseOrder.create({
      data: {
        organizationId: orgId,
        poNumber: `PO-${runId}`,
        supplierId: supplier.id,
        warehouseId: whMain.id,
        currencyCode: "USD",
        orderDate: new Date("2026-12-01"),
        status: "APPROVED",
        createdByUserId: creator.userId,
        items: {
          create: [{ productId: product.id, orderedQty: "10.0000", unitPrice: "100.000000" }],
        },
      },
      include: { items: true },
    });

    // 3. GRN -> FIFO Cost Layer (10 units @ 100 USD = 1,000 USD)
    const grn = await prisma.goodsReceivedNote.create({
      data: {
        organizationId: orgId,
        grnNumber: `GRN-${runId}`,
        supplierId: supplier.id,
        warehouseId: whMain.id,
        purchaseOrderId: po.id,
        receivedDate: new Date("2026-12-01"),
        receivedAt: new Date("2026-12-01T08:00:00Z"),
        receivedByUserId: creator.userId,
        items: {
          create: [
            {
              productId: product.id,
              poItemId: po.items[0].id,
              receivedQty: "10.0000",
              estimatedUnitCost: "100.000000",
              currencyCode: "USD",
            },
          ],
        },
      },
      include: { items: true },
    });
    const grnPost = await postGrnToCostLayers(prisma, approver, grn.id);
    expect(grnPost.layers).toHaveLength(1);

    // 4. Landed Cost (+100 USD freight => +10 USD/unit => effectiveUnitCost = 110 USD)
    const lc = await createLandedCostDocument(prisma, approver, {
      documentNumber: `LC-${runId}`,
      costType: "FREIGHT",
      allocationMethod: "VALUE",
      currencyCode: "USD",
      totalAmount: "100.0000",
      documentDate: "2026-12-02",
    });
    await allocateLandedCostDocument(prisma, approver, lc.document.id, {
      targetLayerIds: [grnPost.layers[0].id],
      businessDate: "2026-12-02",
    });

    // 5. Supplier Invoice matched to PO + GRN (1,000 USD @ FX 120 -> 120,000 BDT), 2-user SoD
    const inv = await createSupplierInvoice(prisma, creator, {
      supplierId: supplier.id,
      invoiceNumber: `INV-${runId}`,
      currencyCode: "USD",
      invoiceDate: "2026-12-01",
      dueDate: "2026-12-31",
      purchaseOrderIds: [po.id],
      items: [
        {
          productId: product.id,
          poItemId: po.items[0].id,
          description: "Industrial Motor",
          quantity: "10.0000",
          unitPrice: "100.000000",
          receiptAllocations: [{ grnItemId: grn.items[0].id, allocatedQty: "10.0000" }],
        },
      ],
    });
    await submitSupplierInvoice(prisma, creator, inv.id);
    await decideSupplierInvoiceApproval(prisma, approver, inv.id, { decision: "APPROVED" });
    await postSupplierInvoice(prisma, approver, inv.id, "2026-12-01");

    // 6. Supplier Payment (400 USD @ FX 118 -> realized FX gain = 400*(120-118) = +800 BDT)
    const pay = await createSupplierPaymentDraft(prisma, creator, {
      supplierId: supplier.id,
      paymentNumber: `PAY-${runId}`,
      currencyCode: "USD",
      amount: "400.0000",
      paymentMethod: "BANK_TRANSFER",
      paymentReference: "WIRE-E2E-1",
      paymentDate: "2026-12-10",
    });
    await postSupplierPayment(prisma, creator, pay.id);
    await allocateSupplierPayment(prisma, creator, pay.id, [
      { invoiceId: inv.id, paymentCurrencyAmount: "400.0000" },
    ]);

    // 7. Accounts Payable & Exact Reconciliation (600 USD open, 0.0000 discrepancy)
    const apBal = await getApSupplierBalances(prisma, auditor, { asOfDate: "2026-12-20" });
    expect(apBal.currencySummaries[0].outstandingTotal).toBe("600.0000");

    const recon = await getApReconciliationReport(prisma, auditor, { asOfDate: "2026-12-20" });
    expect(recon.allReconciled).toBe(true);
    expect(recon.rows[0].discrepancyAmount).toBe("0.0000");
    expect(recon.rows[0].baseDiscrepancyAmount).toBe("0.0000");

    // 8. Transfer 6 units Main -> Branch (preserves effectiveUnitCost = 110 USD)
    const trf = await createStockTransfer(prisma, approver, {
      transferNumber: `TRF-${runId}`,
      sourceWarehouseId: whMain.id,
      destWarehouseId: whBranch.id,
      transferDate: "2026-12-12",
      executeImmediately: true,
      items: [{ productId: product.id, quantity: "6.0000" }],
    });
    expect(trf.createdDestLayers[0].effectiveUnitCost.toString()).toBe("110");

    // 9. Sales Order & Fulfillment from Branch (4 units -> COGS = 4 * 110 = 440 USD)
    const so = await prisma.salesOrder.create({
      data: {
        organizationId: orgId,
        orderNumber: `SO-${runId}`,
        customerName: "Delta Factory",
        warehouseId: whBranch.id,
        currencyCode: "USD",
        orderDate: new Date("2026-12-15"),
        createdByUserId: approver.userId,
        items: {
          create: [{ productId: product.id, orderedQty: "4.0000", unitPrice: "180.000000" }],
        },
      },
      include: { items: true },
    });
    const ful = await dispatchFulfillmentWithFifoCogs(prisma, approver, {
      salesOrderId: so.id,
      fulfillmentNo: `FUL-${runId}`,
      dispatchDate: "2026-12-15",
      items: [{ salesOrderItemId: so.items[0].id, quantity: "4.0000" }],
    });
    expect(ful.totalCogsBase).toBe("440.0000");

    // 10. Financial Reports Cross-Check (remaining inventory: 4@110 + 2@110 = 660 USD)
    const val = await getInventoryValuationReport(prisma, auditor);
    expect(val.currencySummaries[0].totalValuation).toBe("660.0000");

    const cogs = await getCogsReport(prisma, auditor);
    expect(cogs.currencySummaries[0].totalCogs).toBe("440.0000");

    const realizedFx = await getRealizedFxReport(prisma, auditor, { asOfDate: "2026-12-20" });
    expect(realizedFx.summary.netRealizedFxBase).toBe("800.0000");

    // Remaining 600 USD: invoice FX 120 vs closing FX 121 => unrealized loss = 600*(120-121) = -600 BDT
    const unrealizedFx = await getUnrealizedFxReport(prisma, auditor, { asOfDate: "2026-12-20" });
    expect(unrealizedFx.summary.netUnrealizedFxBase).toBe("-600.0000");

    // 11. Strict Tenant Isolation check
    const isolatedSummary = await getGeneralFinancialSummaryReport(prisma, otherOwner);
    expect(isolatedSummary.accountsPayableByCurrency).toHaveLength(0);
    expect(isolatedSummary.inventoryValuationByCurrency).toHaveLength(0);
    expect(isolatedSummary.cogsByCurrency).toHaveLength(0);
  });
});
