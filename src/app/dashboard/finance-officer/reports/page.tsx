"use client";

import React, { useMemo, useState } from "react";
import { BarChart3, Download } from "lucide-react";
import { KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { useFinance } from "../_components/FinanceContext";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";
import {
  MOCK_FINANCE_PRODUCTS,
  MOCK_FINANCE_PURCHASES,
  MOCK_FINANCE_SUPPLIERS,
  MOCK_FINANCE_WAREHOUSES,
} from "../_data/mock-finance";
import { exportFinanceCsv, formatTaka, formatTakaCompact } from "../_lib/currency";
import {
  buildInventoryValuationRows,
  buildPurchaseCostComparisons,
  buildSalesFinancialRows,
  buildSupplierPayableRows,
  computeGrossMarginPercent,
} from "../_lib/financial-calculations";

type ReportTab =
  | "summary"
  | "valuation"
  | "purchases"
  | "cogs"
  | "profit"
  | "payables";

const LIVE_REPORT_PAGE_SIZE = 7;

interface LiveApAgingRow {
  supplierCode: string;
  supplierName: string;
  currencyCode: string;
  buckets: {
    CURRENT: string;
    DAYS_1_30: string;
    DAYS_31_60: string;
    DAYS_61_90: string;
    DAYS_90_PLUS: string;
  };
  totalOutstanding: string;
  openInvoiceCount: number;
}

interface LiveValuationResponse {
  asOfDate: string;
  mode: "AS_OF_LEDGER" | "LIVE_OPEN_LAYERS";
  items: Array<{
    warehouseName: string;
    warehouseCode: string;
    productName: string;
    productSku: string;
    currencyCode: string;
    quantityOnHand: string;
    totalValuation: string;
    weightedAvgUnitCost: string;
    openLayerCount: number;
  }>;
  total: number;
  currencySummaries: Array<{ currencyCode: string; totalQuantity: string; totalValuation: string; poolCount: number }>;
}

interface LiveCogsResponse {
  items: Array<{
    dispatchDate: string;
    fulfillmentNo: string | null;
    salesOrderNumber: string | null;
    warehouseCode: string;
    productSku: string;
    productName: string;
    currencyCode: string;
    quantityConsumed: string;
    unitCost: string;
    totalCost: string;
  }>;
  total: number;
  currencySummaries: Array<{ currencyCode: string; totalQuantitySold: string; totalCogs: string; consumptionLines: number }>;
}

interface LiveSummaryResponse {
  asOfDate: string;
  organization: { id: string; name: string | null; baseCurrencyCode: string | null; defaultLandedCostMethod: string };
  accountsPayableByCurrency: Array<{ currencyCode: string; outstandingTotal: string; overdueTotal: string; invoiceCount: number }>;
  inventoryValuationByCurrency: Array<{ currencyCode: string; totalQuantity: string; totalValuation: string; poolCount: number }>;
  cogsByCurrency: Array<{ currencyCode: string; totalQuantitySold: string; totalCogs: string; consumptionLines: number }>;
  realizedFxSummaryBase: { netRealizedFxBase: string };
  unrealizedFxSummaryBase: { netUnrealizedFxBase: string };
  landedCostSummaryBase: { totalBaseAmount: string };
}

interface LiveSupplierBalance {
  supplierCode: string;
  supplierName: string;
  currencyCode: string;
  invoicedTotal: string;
  settledTotal: string;
  outstandingTotal: string;
  overdueTotal: string;
  netPayableTotal: string;
  invoiceCount: number;
  openInvoiceCount: number;
  overdueInvoiceCount: number;
}

interface LiveSupplierInvoice {
  id: string;
  invoiceNumber: string;
  supplierCode: string;
  supplierName: string;
  currencyCode: string;
  status: string;
  invoiceDate: string;
  dueDate: string;
  totalAmount: string;
  settledAmount: string;
  outstandingAmount: string;
}

interface LiveSupplierPayment {
  id: string;
  paymentNumber: string;
  supplierCode: string;
  supplierName: string;
  currencyCode: string;
  status: string;
  paymentMethod: string;
  paymentReference: string | null;
  paymentDate: string;
  amount: string;
  allocatedAmount: string;
  unallocatedAmount: string;
}

interface LiveFifoEvent {
  id: string;
  businessDate: string;
  eventType: string;
  warehouseCode: string;
  productSku: string;
  currencyCode: string | null;
  quantityDelta: string;
  unitCost: string;
  valueDelta: string;
}

interface LiveFxItem {
  invoiceNumber: string;
  supplierName: string;
  paymentNumber?: string;
  paymentDate?: string;
  currencyCode?: string;
  invoiceCurrencyCode?: string;
  paymentCurrencyCode?: string;
  outstandingAmount?: string;
  invoiceFxRate?: string | null;
  closingFxRate?: string | null;
  closingRateDate?: string | null;
  realizedFxGainLossBase?: string;
  unrealizedFxGainLossBase?: string | null;
  rateMissing?: boolean;
}

interface LiveLandedCost {
  id: string;
  documentNumber: string;
  costType: string;
  allocationMethod: string;
  status: string;
  currencyCode: string;
  totalAmount: string;
  baseTotalAmount: string;
  allocationCount: number;
  documentDate: string;
}

interface LiveCurrencySummary {
  currencyCode: string;
  isBaseCurrency: boolean;
  invoicedTotal: string;
  settledTotal: string;
  outstandingApTotal: string;
  overdueApTotal: string;
  unallocatedCreditTotal: string;
  netPayableTotal: string;
  inventoryValuationTotal: string;
  landedCostTotal: string;
}

interface PagedReport<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

function LiveReportSection({
  title,
  label,
  total,
  loading,
  error,
  organizationName,
  onRefresh,
  emptyMessage,
  children,
}: {
  title: string;
  label: string;
  total: number;
  loading: boolean;
  error: string | null;
  organizationName?: string;
  onRefresh: () => void;
  emptyMessage: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{title}</h2>
        <span className="text-xs text-slate-500 dark:text-[#BDB5AA]">{total} total</span>
      </div>
      <LiveDataStatusStrip
        label={label}
        loading={loading}
        error={error}
        empty={!loading && !error && total === 0}
        organizationName={organizationName}
        onRefresh={onRefresh}
        emptyMessage={emptyMessage}
      />
      {!loading && !error && total > 0 ? children : null}
    </section>
  );
}

export default function FinancialReportsPage() {
  const organization = useOrganization();
  const liveBase = organization.organizationId
    ? `organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=${LIVE_REPORT_PAGE_SIZE}`
    : null;
  const liveApAging = useLiveApiQuery<{ rows: LiveApAgingRow[]; total: number }>(
    liveBase ? `/api/v1/finance/reports/ap-aging?${liveBase}` : null,
  );
  const liveValuation = useLiveApiQuery<LiveValuationResponse>(
    liveBase ? `/api/v1/finance/reports/inventory-valuation?${liveBase}` : null,
  );
  const liveCogs = useLiveApiQuery<LiveCogsResponse>(
    liveBase ? `/api/v1/finance/reports/cogs?${liveBase}` : null,
  );
  const liveSummary = useLiveApiQuery<LiveSummaryResponse>(
    organization.organizationId
      ? `/api/v1/finance/reports/summary?organizationId=${encodeURIComponent(organization.organizationId)}`
      : null,
  );
  const liveSupplierBalances = useLiveApiQuery<{
    balances: LiveSupplierBalance[];
    total: number;
  }>(liveBase ? `/api/v1/finance/reports/supplier-balances?${liveBase}` : null);
  const liveInvoices = useLiveApiQuery<PagedReport<LiveSupplierInvoice>>(
    null,
  );
  const livePayments = useLiveApiQuery<PagedReport<LiveSupplierPayment>>(
    null,
  );
  const liveFifo = useLiveApiQuery<
    PagedReport<LiveFifoEvent> & {
      summary: { totalPositiveQty: string; totalNegativeQty: string; netValueDelta: string };
    }
  >(liveBase ? `/api/v1/finance/reports/fifo-cost-history?${liveBase}` : null);
  const liveRealizedFx = useLiveApiQuery<
    PagedReport<LiveFxItem> & { summary: { totalGainBase: string; totalLossBase: string; netRealizedFxBase: string } }
  >(liveBase ? `/api/v1/finance/reports/realized-fx?${liveBase}` : null);
  const liveUnrealizedFx = useLiveApiQuery<
    PagedReport<LiveFxItem> & {
      summary: { totalGainBase: string; totalLossBase: string; netUnrealizedFxBase: string };
      missingRateCurrencies: string[];
    }
  >(liveBase ? `/api/v1/finance/reports/unrealized-fx?${liveBase}` : null);
  const liveLandedCosts = useLiveApiQuery<
    PagedReport<LiveLandedCost> & { summary: { totalBaseAmount: string; totalAllocatedBase: string } }
  >(liveBase ? `/api/v1/finance/reports/landed-costs?${liveBase}` : null);
  const liveCurrencySummary = useLiveApiQuery<{
    baseCurrencyCode: string | null;
    currencySegregated: true;
    summaries: LiveCurrencySummary[];
  }>(liveBase ? `/api/v1/finance/reports/currency-summary?${liveBase}` : null);
  const refreshLiveReports = () => {
    organization.refetch();
    liveApAging.refetch();
    liveValuation.refetch();
    liveCogs.refetch();
    liveSummary.refetch();
    liveSupplierBalances.refetch();
    liveInvoices.refetch();
    livePayments.refetch();
    liveFifo.refetch();
    liveRealizedFx.refetch();
    liveUnrealizedFx.refetch();
    liveLandedCosts.refetch();
    liveCurrencySummary.refetch();
  };
  const { valuationMethod, setValuationMethod, notify } = useFinance();
  const [tab, setTab] = useState<ReportTab>("summary");
  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [productFilter, setProductFilter] = useState("all");

  const valuationRows = useMemo(
    () =>
      buildInventoryValuationRows().filter(
        (r) =>
          (warehouseFilter === "all" || r.warehouseId === warehouseFilter) &&
          (productFilter === "all" || r.productId === productFilter)
      ),
    [warehouseFilter, productFilter]
  );

  const purchaseRows = useMemo(
    () =>
      MOCK_FINANCE_PURCHASES.filter(
        (p) =>
          (warehouseFilter === "all" || p.warehouseId === warehouseFilter) &&
          (supplierFilter === "all" || p.supplierId === supplierFilter) &&
          (productFilter === "all" || p.productId === productFilter)
      ),
    [warehouseFilter, supplierFilter, productFilter]
  );

  const salesRows = useMemo(
    () =>
      buildSalesFinancialRows(valuationMethod).filter(
        (s) =>
          (warehouseFilter === "all" || s.warehouseId === warehouseFilter) &&
          (productFilter === "all" || s.productId === productFilter)
      ),
    [valuationMethod, warehouseFilter, productFilter]
  );

  const payableRows = useMemo(
    () =>
      buildSupplierPayableRows().filter(
        (p) => supplierFilter === "all" || p.supplierId === supplierFilter
      ),
    [supplierFilter]
  );

  const costComparisons = useMemo(() => buildPurchaseCostComparisons(), []);

  const totalValuationMinor = valuationRows.reduce(
    (s, r) =>
      s + (valuationMethod === "FIFO" ? r.fifoTotalValueMinor : r.wacTotalValueMinor),
    0
  );
  const totalPurchaseSpendMinor = purchaseRows.reduce(
    (s, p) => s + p.quantity * p.unitCostMinor,
    0
  );
  const totalRevenueMinor = salesRows.reduce((s, r) => s + r.revenueMinor, 0);
  const totalCogsMinor = salesRows.reduce((s, r) => s + r.cogsMinor, 0);
  const grossProfitMinor = totalRevenueMinor - totalCogsMinor;
  const grossMarginPct = computeGrossMarginPercent(totalRevenueMinor, grossProfitMinor);
  const outstandingPayablesMinor = payableRows.reduce(
    (s, p) => s + p.outstandingMinor,
    0
  );

  const handleExportCsv = () => {
    if (tab === "valuation") {
      exportFinanceCsv(
        "finance-inventory-valuation.csv",
        ["SKU", "Product", "Warehouse", "On-Hand", "FIFO Value (BDT)", "WAC Value (BDT)"],
        valuationRows.map((r) => [
          r.sku,
          r.productName,
          r.warehouseName,
          r.onHandQty,
          (r.fifoTotalValueMinor / 100).toFixed(2),
          (r.wacTotalValueMinor / 100).toFixed(2),
        ])
      );
    } else if (tab === "purchases") {
      exportFinanceCsv(
        "finance-purchase-costs.csv",
        ["PO #", "Product", "Warehouse", "Qty", "Unit Cost (BDT)", "Total (BDT)", "Date"],
        purchaseRows.map((p) => [
          p.poNumber,
          p.productId,
          p.warehouseId,
          p.quantity,
          (p.unitCostMinor / 100).toFixed(2),
          ((p.quantity * p.unitCostMinor) / 100).toFixed(2),
          p.purchaseDate,
        ])
      );
    } else if (tab === "payables") {
      exportFinanceCsv(
        "finance-supplier-payables.csv",
        ["Invoice #", "Supplier", "PO #", "Amount (BDT)", "Paid (BDT)", "Outstanding (BDT)", "Status"],
        payableRows.map((r) => [
          r.invoiceNumber,
          r.supplierName,
          r.poNumber,
          (r.amountMinor / 100).toFixed(2),
          (r.paidMinor / 100).toFixed(2),
          (r.outstandingMinor / 100).toFixed(2),
          r.status,
        ])
      );
    } else {
      exportFinanceCsv(
        "finance-cogs-profitability.csv",
        ["Order #", "Product", "Customer", "Qty", "Revenue (BDT)", "COGS (BDT)", "Gross Profit (BDT)", "Method"],
        salesRows.map((r) => [
          r.orderNumber,
          r.productName,
          r.customerName,
          r.quantity,
          (r.revenueMinor / 100).toFixed(2),
          (r.cogsMinor / 100).toFixed(2),
          (r.grossProfitMinor / 100).toFixed(2),
          r.method,
        ])
      );
    }
    notify("Financial CSV report exported from current filtered mock dataset.");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Reports"
        description="Live inventory valuation, COGS, AP aging, and finance summary reports. Legacy profitability and purchase views are demo data."
        badge="Verified live reports + demo legacy views"
        actions={
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#3C2A21] px-3.5 py-2 text-xs font-semibold text-[#E5E5CB] hover:bg-[#1A120B] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Demo CSV
          </button>
        }
      />

      <div className="space-y-4">
        <h2 className="text-base font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
          Live Finance Reports
        </h2>
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          Supplier invoice and payment report services are unavailable. The legacy profitability, purchase and export views below remain demo data and are not persisted financial reports.
        </p>
        <div className="grid gap-4 xl:grid-cols-2">
          <LiveReportSection
            title="Live Finance Summary"
            label="finance summary"
            total={liveSummary.data ? 1 : 0}
            loading={organization.loading || liveSummary.loading}
            error={organization.error || liveSummary.error}
            organizationName={organization.organization?.name}
            onRefresh={refreshLiveReports}
            emptyMessage="No finance summary was returned for this organization."
          >
            <div className="mt-3 grid gap-2 sm:grid-cols-2 text-xs">
              <p>As of {liveSummary.data?.asOfDate}</p>
              <p>Base currency: {liveSummary.data?.organization.baseCurrencyCode ?? "Unavailable"}</p>
              <p>Live valuation currencies: {liveSummary.data?.inventoryValuationByCurrency.length ?? 0}</p>
              <p>Live COGS currencies: {liveSummary.data?.cogsByCurrency.length ?? 0}</p>
              <p>Realized FX (base): {liveSummary.data?.realizedFxSummaryBase.netRealizedFxBase}</p>
              <p>Unrealized FX (base): {liveSummary.data?.unrealizedFxSummaryBase.netUnrealizedFxBase}</p>
            </div>
          </LiveReportSection>

          <LiveReportSection
            title="Live Inventory Valuation"
            label="inventory valuation pools"
            total={liveValuation.data?.total ?? 0}
            loading={organization.loading || liveValuation.loading}
            error={organization.error || liveValuation.error}
            organizationName={organization.organization?.name}
            onRefresh={refreshLiveReports}
            emptyMessage="No live inventory cost pools were returned for this organization."
          >
            <div className="mt-3 space-y-2">
              {liveValuation.data?.currencySummaries.map((row) => (
                <p key={row.currencyCode} className="text-xs">{row.currencyCode}: {row.totalValuation} valuation · {row.totalQuantity} units · {row.poolCount} pools</p>
              ))}
            </div>
          </LiveReportSection>

          <LiveReportSection
            title="Live COGS"
            label="COGS consumption records"
            total={liveCogs.data?.total ?? 0}
            loading={organization.loading || liveCogs.loading}
            error={organization.error || liveCogs.error}
            organizationName={organization.organization?.name}
            onRefresh={refreshLiveReports}
            emptyMessage="No FIFO COGS consumption records were returned for this organization."
          >
            <div className="mt-3 space-y-2">
              {liveCogs.data?.currencySummaries.map((row) => (
                <p key={row.currencyCode} className="text-xs">{row.currencyCode}: {row.totalCogs} COGS · {row.totalQuantitySold} units · {row.consumptionLines} lines</p>
              ))}
            </div>
          </LiveReportSection>

          <LiveReportSection
            title="Live AP Aging"
            label="AP aging rows"
            total={liveApAging.data?.total ?? 0}
            loading={organization.loading || liveApAging.loading}
            error={organization.error || liveApAging.error}
            organizationName={organization.organization?.name}
            onRefresh={refreshLiveReports}
            emptyMessage="No open AP aging rows were returned for this organization."
          >
            <div className="mt-3 space-y-2">
              {liveApAging.data?.rows.map((row) => (
                <article key={`${row.supplierCode}-${row.currencyCode}`} className="rounded-xl border border-[#D5CEA3]/70 p-3 text-xs dark:border-[#4A382C]">
                  <p className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{row.supplierName} ({row.supplierCode}) · {row.currencyCode}</p>
                  <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">Outstanding {row.totalOutstanding} · Open invoices {row.openInvoiceCount}</p>
                  <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">Current {row.buckets.CURRENT} · 1–30 {row.buckets.DAYS_1_30} · 31–60 {row.buckets.DAYS_31_60} · 61–90 {row.buckets.DAYS_61_90} · 90+ {row.buckets.DAYS_90_PLUS}</p>
                </article>
              ))}
            </div>
          </LiveReportSection>

          <LiveReportSection
            title="Live Supplier Balances"
            label="Supplier balance rows"
            total={liveSupplierBalances.data?.total ?? 0}
            loading={organization.loading || liveSupplierBalances.loading}
            error={organization.error || liveSupplierBalances.error}
            organizationName={organization.organization?.name}
            onRefresh={refreshLiveReports}
            emptyMessage="No supplier balance rows were returned for this organization."
          >
            <div className="mt-3 space-y-2">
              {liveSupplierBalances.data?.balances.map((row) => (
                <article key={`${row.supplierCode}-${row.currencyCode}`} className="rounded-xl border border-[#D5CEA3]/70 p-3 text-xs dark:border-[#4A382C]">
                  <p className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{row.supplierName} ({row.supplierCode}) · {row.currencyCode}</p>
                  <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">Invoiced {row.invoicedTotal} · Settled {row.settledTotal} · Outstanding {row.outstandingTotal} · Overdue {row.overdueTotal} · Net payable {row.netPayableTotal}</p>
                  <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">Invoices {row.invoiceCount} · Open {row.openInvoiceCount} · Overdue {row.overdueInvoiceCount}</p>
                </article>
              ))}
            </div>
          </LiveReportSection>

          <LiveReportSection
            title="Supplier Invoices · Unavailable"
            label="Supplier invoices"
            total={liveInvoices.data?.total ?? 0}
            loading={organization.loading || liveInvoices.loading}
            error={organization.error || liveInvoices.error}
            organizationName={organization.organization?.name}
            onRefresh={refreshLiveReports}
            emptyMessage="Supplier invoice reporting is unavailable in the current backend."
          >
            <div className="mt-3 space-y-2">
              {liveInvoices.data?.items.map((row) => (
                <article key={row.id} className="rounded-xl border border-[#D5CEA3]/70 p-3 text-xs dark:border-[#4A382C]">
                  <p className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{row.invoiceNumber} · {row.status} · {row.currencyCode}</p>
                  <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">{row.supplierName} ({row.supplierCode}) · Invoice {row.invoiceDate} · Due {row.dueDate}</p>
                  <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">Total {row.totalAmount} · Settled {row.settledAmount} · Outstanding {row.outstandingAmount}</p>
                </article>
              ))}
            </div>
          </LiveReportSection>

          <LiveReportSection
            title="Supplier Payments · Unavailable"
            label="Supplier payments"
            total={livePayments.data?.total ?? 0}
            loading={organization.loading || livePayments.loading}
            error={organization.error || livePayments.error}
            organizationName={organization.organization?.name}
            onRefresh={refreshLiveReports}
            emptyMessage="Supplier payment reporting is unavailable in the current backend."
          >
            <div className="mt-3 space-y-2">
              {livePayments.data?.items.map((row) => (
                <article key={row.id} className="rounded-xl border border-[#D5CEA3]/70 p-3 text-xs dark:border-[#4A382C]">
                  <p className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{row.paymentNumber} · {row.status} · {row.currencyCode}</p>
                  <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">{row.supplierName} ({row.supplierCode}) · {row.paymentDate} · {row.paymentMethod}{row.paymentReference ? ` · ${row.paymentReference}` : ""}</p>
                  <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">Amount {row.amount} · Allocated {row.allocatedAmount} · Unallocated {row.unallocatedAmount}</p>
                </article>
              ))}
            </div>
          </LiveReportSection>

          <LiveReportSection
            title="Live FIFO Cost History"
            label="FIFO cost events"
            total={liveFifo.data?.total ?? 0}
            loading={organization.loading || liveFifo.loading}
            error={organization.error || liveFifo.error}
            organizationName={organization.organization?.name}
            onRefresh={refreshLiveReports}
            emptyMessage="No persistent FIFO cost events were returned for this organization."
          >
            <p className="mt-3 text-xs text-slate-600 dark:text-[#BDB5AA]">Backend summary: positive quantity {liveFifo.data?.summary.totalPositiveQty} · negative quantity {liveFifo.data?.summary.totalNegativeQty} · net value delta {liveFifo.data?.summary.netValueDelta}</p>
            <div className="mt-2 space-y-2">
              {liveFifo.data?.items.map((row) => (
                <article key={row.id} className="rounded-xl border border-[#D5CEA3]/70 p-3 text-xs dark:border-[#4A382C]">
                  <p className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{row.productSku} · {row.eventType} · {row.businessDate}</p>
                  <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">Warehouse {row.warehouseCode} · Quantity {row.quantityDelta} · Unit cost {row.unitCost} · Value delta {row.valueDelta} {row.currencyCode ?? ""}</p>
                </article>
              ))}
            </div>
          </LiveReportSection>

          <LiveReportSection
            title="Live Realized FX"
            label="Realized FX records"
            total={liveRealizedFx.data?.total ?? 0}
            loading={organization.loading || liveRealizedFx.loading}
            error={organization.error || liveRealizedFx.error}
            organizationName={organization.organization?.name}
            onRefresh={refreshLiveReports}
            emptyMessage="No realized FX allocation records were returned for this organization."
          >
            <p className="mt-3 text-xs text-slate-600 dark:text-[#BDB5AA]">Backend summary · Gain {liveRealizedFx.data?.summary.totalGainBase} · Loss {liveRealizedFx.data?.summary.totalLossBase} · Net {liveRealizedFx.data?.summary.netRealizedFxBase}</p>
            <div className="mt-2 space-y-2">
              {liveRealizedFx.data?.items.map((row) => (
                <article key={`${row.paymentNumber}-${row.invoiceNumber}`} className="rounded-xl border border-[#D5CEA3]/70 p-3 text-xs dark:border-[#4A382C]">
                  <p className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{row.paymentNumber} · {row.invoiceNumber} · {row.supplierName}</p>
                  <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">Payment date {row.paymentDate} · FX gain/loss {row.realizedFxGainLossBase}</p>
                </article>
              ))}
            </div>
          </LiveReportSection>

          <LiveReportSection
            title="Live Unrealized FX"
            label="Unrealized FX records"
            total={liveUnrealizedFx.data?.total ?? 0}
            loading={organization.loading || liveUnrealizedFx.loading}
            error={organization.error || liveUnrealizedFx.error}
            organizationName={organization.organization?.name}
            onRefresh={refreshLiveReports}
            emptyMessage="No open foreign-currency invoice balances were returned for this organization."
          >
            <p className="mt-3 text-xs text-slate-600 dark:text-[#BDB5AA]">Backend summary · Gain {liveUnrealizedFx.data?.summary.totalGainBase} · Loss {liveUnrealizedFx.data?.summary.totalLossBase} · Net {liveUnrealizedFx.data?.summary.netUnrealizedFxBase}</p>
            {liveUnrealizedFx.data?.missingRateCurrencies.length ? <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">Missing rates: {liveUnrealizedFx.data.missingRateCurrencies.join(", ")}</p> : null}
            <div className="mt-2 space-y-2">
              {liveUnrealizedFx.data?.items.map((row) => (
                <article key={row.invoiceNumber} className="rounded-xl border border-[#D5CEA3]/70 p-3 text-xs dark:border-[#4A382C]">
                  <p className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{row.invoiceNumber} · {row.supplierName} · {row.currencyCode}</p>
                  <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">Outstanding {row.outstandingAmount} · Invoice rate {row.invoiceFxRate} · Closing rate {row.closingFxRate} ({row.closingRateDate ?? "no date"}) · FX gain/loss {row.unrealizedFxGainLossBase ?? "unavailable"}{row.rateMissing ? " · rate missing" : ""}</p>
                </article>
              ))}
            </div>
          </LiveReportSection>

          <LiveReportSection
            title="Live Landed Costs"
            label="Landed cost documents"
            total={liveLandedCosts.data?.total ?? 0}
            loading={organization.loading || liveLandedCosts.loading}
            error={organization.error || liveLandedCosts.error}
            organizationName={organization.organization?.name}
            onRefresh={refreshLiveReports}
            emptyMessage="No landed cost documents were returned for this organization."
          >
            <p className="mt-3 text-xs text-slate-600 dark:text-[#BDB5AA]">Backend summary · Base amount {liveLandedCosts.data?.summary.totalBaseAmount} · Allocated base amount {liveLandedCosts.data?.summary.totalAllocatedBase}</p>
            <div className="mt-2 space-y-2">
              {liveLandedCosts.data?.items.map((row) => (
                <article key={row.id} className="rounded-xl border border-[#D5CEA3]/70 p-3 text-xs dark:border-[#4A382C]">
                  <p className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{row.documentNumber} · {row.status} · {row.costType}</p>
                  <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">{row.documentDate} · {row.currencyCode} {row.totalAmount} · Base {row.baseTotalAmount} · {row.allocationMethod} · Allocations {row.allocationCount}</p>
                </article>
              ))}
            </div>
          </LiveReportSection>

          <LiveReportSection
            title="Live Currency Summary"
            label="Currency summary rows"
            total={liveCurrencySummary.data?.summaries.length ?? 0}
            loading={organization.loading || liveCurrencySummary.loading}
            error={organization.error || liveCurrencySummary.error}
            organizationName={organization.organization?.name}
            onRefresh={refreshLiveReports}
            emptyMessage="No currency summary rows were returned for this organization."
          >
            <div className="mt-3 space-y-2">
              {liveCurrencySummary.data?.summaries.map((row) => (
                <article key={row.currencyCode} className="rounded-xl border border-[#D5CEA3]/70 p-3 text-xs dark:border-[#4A382C]">
                  <p className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{row.currencyCode}{row.isBaseCurrency ? " · Base currency" : ""}</p>
                  <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">Invoiced {row.invoicedTotal} · Settled {row.settledTotal} · Outstanding AP {row.outstandingApTotal} · Overdue AP {row.overdueApTotal}</p>
                  <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">Unallocated credit {row.unallocatedCreditTotal} · Net payable {row.netPayableTotal} · Inventory valuation {row.inventoryValuationTotal} · Landed costs {row.landedCostTotal}</p>
                </article>
              ))}
            </div>
          </LiveReportSection>
        </div>
      </div>

      {/* Global Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <select
          value={warehouseFilter}
          onChange={(e) => setWarehouseFilter(e.target.value)}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="all">All Warehouses</option>
          {MOCK_FINANCE_WAREHOUSES.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <select
          value={supplierFilter}
          onChange={(e) => setSupplierFilter(e.target.value)}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="all">All Suppliers</option>
          {MOCK_FINANCE_SUPPLIERS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          value={productFilter}
          onChange={(e) => setProductFilter(e.target.value)}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="all">All Products</option>
          {MOCK_FINANCE_PRODUCTS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          value={valuationMethod}
          onChange={(e) => setValuationMethod(e.target.value as "FIFO" | "WAC")}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-semibold text-[#1A120B]"
        >
          <option value="FIFO">Valuation: FIFO</option>
          <option value="WAC">Valuation: WAC</option>
        </select>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#D5CEA3]/75 bg-white p-3 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        {[
          { id: "summary", label: "Financial Summary" },
          { id: "valuation", label: "Inventory Valuation" },
          { id: "purchases", label: "Purchase Cost" },
          { id: "cogs", label: "COGS Report" },
          { id: "profit", label: "Gross Profit" },
          { id: "payables", label: "Supplier Payables" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as ReportTab)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === item.id
                ? "bg-[#3C2A21] text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
                : "bg-[#FAF8F2] text-[#6E5D53] hover:bg-[#EFEBD6]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "summary" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <KpiCard
            title="Inventory Valuation"
            value={formatTakaCompact(totalValuationMinor)}
            icon={BarChart3}
            subtitle={`${valuationMethod} basis`}
          />
          <KpiCard
            title="Purchase Spending"
            value={formatTakaCompact(totalPurchaseSpendMinor)}
            icon={BarChart3}
            subtitle={`${purchaseRows.length} transactions`}
          />
          <KpiCard
            title="Sales Revenue"
            value={formatTakaCompact(totalRevenueMinor)}
            icon={BarChart3}
            subtitle={`${salesRows.length} orders`}
          />
          <KpiCard
            title="COGS"
            value={formatTakaCompact(totalCogsMinor)}
            icon={BarChart3}
            subtitle={`${valuationMethod} costing`}
          />
          <KpiCard
            title="Gross Profit"
            value={formatTakaCompact(grossProfitMinor)}
            icon={BarChart3}
            delta={`${grossMarginPct}% margin`}
            trend="up"
          />
          <KpiCard
            title="Outstanding Payables"
            value={formatTakaCompact(outstandingPayablesMinor)}
            icon={BarChart3}
            subtitle="Open supplier balances"
          />
        </div>
      )}

      {tab === "valuation" && (
        <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold text-right">On-Hand</th>
                  <th className="px-4 py-3 font-semibold text-right">FIFO Value</th>
                  <th className="px-4 py-3 font-semibold text-right">WAC Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40">
                {valuationRows.map((r) => (
                  <tr key={r.key}>
                    <td className="px-4 py-3 font-semibold">{r.productName}</td>
                    <td className="px-4 py-3 text-[#6E5D53]">{r.warehouseName}</td>
                    <td className="px-4 py-3 text-right">{r.onHandQty}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatTaka(r.fifoTotalValueMinor)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatTaka(r.wacTotalValueMinor)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "purchases" && (
        <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold text-right">Prev Unit Cost</th>
                  <th className="px-4 py-3 font-semibold text-right">Current Unit Cost</th>
                  <th className="px-4 py-3 font-semibold text-right">Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40">
                {costComparisons.map((c) => (
                  <tr key={c.productId}>
                    <td className="px-4 py-3 font-semibold">{c.productName}</td>
                    <td className="px-4 py-3 text-right">{formatTaka(c.previousUnitCostMinor)}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatTaka(c.currentUnitCostMinor)}
                    </td>
                    <td className="px-4 py-3 text-right">{c.percentChange}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(tab === "cogs" || tab === "profit") && (
        <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Order</th>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold text-right">Revenue</th>
                  <th className="px-4 py-3 font-semibold text-right">COGS ({valuationMethod})</th>
                  <th className="px-4 py-3 font-semibold text-right">Gross Profit</th>
                  <th className="px-4 py-3 font-semibold text-right">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40">
                {salesRows.map((r) => (
                  <tr key={r.saleId}>
                    <td className="px-4 py-3 font-semibold">{r.orderNumber}</td>
                    <td className="px-4 py-3">{r.productName}</td>
                    <td className="px-4 py-3 text-right">{formatTaka(r.revenueMinor)}</td>
                    <td className="px-4 py-3 text-right">{formatTaka(r.cogsMinor)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {formatTaka(r.grossProfitMinor)}
                    </td>
                    <td className="px-4 py-3 text-right">{r.grossMarginPercent}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "payables" && (
        <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Invoice #</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold text-right">Amount</th>
                  <th className="px-4 py-3 font-semibold text-right">Paid</th>
                  <th className="px-4 py-3 font-semibold text-right">Outstanding</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40">
                {payableRows.map((r) => (
                  <tr key={r.invoiceId}>
                    <td className="px-4 py-3 font-semibold">{r.invoiceNumber}</td>
                    <td className="px-4 py-3">{r.supplierName}</td>
                    <td className="px-4 py-3 text-right">{formatTaka(r.amountMinor)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">
                      {formatTaka(r.paidMinor)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatTaka(r.outstandingMinor)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
