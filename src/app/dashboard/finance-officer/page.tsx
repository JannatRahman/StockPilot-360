"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Boxes,
  Calculator,
  DollarSign,
  FileSpreadsheet,
  PackageSearch,
  Receipt,
  TrendingUp,
} from "lucide-react";
import { KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import {
  MarginLineChart,
  RevenueCogsProfitChart,
  SingleSeriesAreaChart,
} from "./_components/FinanceCharts";
import { FinanceLiveOverview } from "./_components/FinanceLiveOverview";
import { useFinance } from "./_components/FinanceContext";
import {
  FINANCE_REFERENCE_DATE,
  MOCK_FINANCE_PRODUCTS,
  MOCK_FINANCE_PURCHASES,
  MOCK_FINANCE_SUPPLIERS,
  MOCK_FINANCE_WAREHOUSES,
} from "./_data/mock-finance";
import { formatTaka, formatTakaCompact } from "./_lib/currency";
import {
  buildInventoryValuationRows,
  buildPurchaseCostComparisons,
  buildSalesFinancialRows,
  buildSupplierPayableRows,
  computeGrossMarginPercent,
  resolveDateWindow,
  type DateFilterPreset,
} from "./_lib/financial-calculations";

export default function FinanceOfficerDashboardPage() {
  const { valuationMethod } = useFinance();
  const [datePreset, setDatePreset] = useState<DateFilterPreset>("90d");
  const [customStart, setCustomStart] = useState("2026-10-01");
  const [customEnd, setCustomEnd] = useState(FINANCE_REFERENCE_DATE);
  const [warehouseFilter, setWarehouseFilter] = useState("all");

  const windowRange = useMemo(
    () => resolveDateWindow(datePreset, customStart, customEnd),
    [datePreset, customStart, customEnd]
  );

  const valuationRows = useMemo(() => {
    const all = buildInventoryValuationRows();
    return warehouseFilter === "all"
      ? all
      : all.filter((r) => r.warehouseId === warehouseFilter);
  }, [warehouseFilter]);

  const filteredPurchases = useMemo(
    () =>
      MOCK_FINANCE_PURCHASES.filter(
        (p) =>
          p.purchaseDate >= windowRange.start &&
          p.purchaseDate <= windowRange.end &&
          (warehouseFilter === "all" || p.warehouseId === warehouseFilter)
      ),
    [windowRange, warehouseFilter]
  );

  const filteredSales = useMemo(
    () =>
      buildSalesFinancialRows(valuationMethod).filter(
        (s) =>
          s.saleDate >= windowRange.start &&
          s.saleDate <= windowRange.end &&
          (warehouseFilter === "all" || s.warehouseId === warehouseFilter)
      ),
    [valuationMethod, windowRange, warehouseFilter]
  );

  const payableRows = useMemo(() => buildSupplierPayableRows(), []);
  const costComparisons = useMemo(() => buildPurchaseCostComparisons(), []);

  const totalInventoryValuationMinor = valuationRows.reduce(
    (s, r) =>
      s + (valuationMethod === "FIFO" ? r.fifoTotalValueMinor : r.wacTotalValueMinor),
    0
  );
  const totalInventoryUnits = valuationRows.reduce((s, r) => s + r.onHandQty, 0);
  const totalPurchaseCostMinor = filteredPurchases.reduce(
    (s, p) => s + p.quantity * p.unitCostMinor,
    0
  );
  const totalRevenueMinor = filteredSales.reduce((s, r) => s + r.revenueMinor, 0);
  const totalCogsMinor = filteredSales.reduce((s, r) => s + r.cogsMinor, 0);
  const grossProfitMinor = totalRevenueMinor - totalCogsMinor;
  const grossMarginPct = computeGrossMarginPercent(totalRevenueMinor, grossProfitMinor);

  const outstandingPayablesMinor = payableRows.reduce(
    (s, p) => s + p.outstandingMinor,
    0
  );
  const overduePayablesMinor = payableRows
    .filter((p) => p.status === "Overdue")
    .reduce((s, p) => s + p.outstandingMinor, 0);

  const monthlyFinancials = useMemo(() => {
    const months = [
      { key: "2026-10", period: "Oct" },
      { key: "2026-11", period: "Nov" },
      { key: "2026-12", period: "Dec" },
    ];
    return months.map((m) => {
      const mSales = filteredSales.filter((s) => s.saleDate.startsWith(m.key));
      const mPurchases = filteredPurchases.filter((p) =>
        p.purchaseDate.startsWith(m.key)
      );
      const rev = mSales.reduce((s, x) => s + x.revenueMinor, 0);
      const cogs = mSales.reduce((s, x) => s + x.cogsMinor, 0);
      const profit = rev - cogs;
      const purch = mPurchases.reduce((s, x) => s + x.quantity * x.unitCostMinor, 0);
      return {
        period: m.period,
        revenueMinor: rev,
        cogsMinor: cogs,
        profitMinor: profit,
        purchaseMinor: purch,
        marginPercent: computeGrossMarginPercent(rev, profit),
      };
    });
  }, [filteredSales, filteredPurchases]);

  const valuationTrendData = useMemo(
    () => [
      { period: "Oct", valueMinor: Math.round(totalInventoryValuationMinor * 0.72) },
      { period: "Nov", valueMinor: Math.round(totalInventoryValuationMinor * 0.88) },
      { period: "Dec", valueMinor: totalInventoryValuationMinor },
    ],
    [totalInventoryValuationMinor]
  );

  const payablesChartData = useMemo(
    () =>
      MOCK_FINANCE_SUPPLIERS.map((sup) => {
        const supInvoices = payableRows.filter((p) => p.supplierId === sup.id);
        return {
          period: sup.name.split(" ")[0],
          outstandingMinor: supInvoices.reduce((s, p) => s + p.outstandingMinor, 0),
        };
      }),
    [payableRows]
  );

  // Computed financial alerts from mock dataset
  const alerts: { id: string; title: string; detail: string; tone: "danger" | "warning" }[] = [];
  const overdueCount = payableRows.filter((p) => p.status === "Overdue").length;
  if (overdueCount > 0) {
    alerts.push({
      id: "al-overdue",
      title: `${overdueCount} Overdue Supplier Invoice(s)`,
      detail: `Total overdue payable balance: ${formatTaka(overduePayablesMinor)}.`,
      tone: "danger",
    });
  }
  const risingCosts = costComparisons.filter((c) => c.diffMinor > 0);
  if (risingCosts.length > 0) {
    alerts.push({
      id: "al-cost",
      title: `${risingCosts.length} Products with Increasing Purchase Costs`,
      detail: `Highest unit cost increase: ${risingCosts[0].productName} (+${risingCosts[0].percentChange}%).`,
      tone: "warning",
    });
  }
  if (grossMarginPct > 0 && grossMarginPct < 30) {
    alerts.push({
      id: "al-margin",
      title: "Gross Margin Compression Alert",
      detail: `Current gross margin is ${grossMarginPct}% under ${valuationMethod}.`,
      tone: "warning",
    });
  }
  const topWarehouse = MOCK_FINANCE_WAREHOUSES.map((w) => ({
    name: w.name,
    val: valuationRows
      .filter((r) => r.warehouseId === w.id)
      .reduce(
        (s, r) =>
          s + (valuationMethod === "FIFO" ? r.fifoTotalValueMinor : r.wacTotalValueMinor),
        0
      ),
  })).sort((a, b) => b.val - a.val)[0];
  if (topWarehouse && totalInventoryValuationMinor > 0) {
    const share = Math.round((topWarehouse.val / totalInventoryValuationMinor) * 100);
    if (share >= 50) {
      alerts.push({
        id: "al-conc",
        title: `High Valuation Concentration (${share}%)`,
        detail: `${topWarehouse.name} holds ${formatTaka(topWarehouse.val)} of valued stock.`,
        tone: "warning",
      });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Overview"
        description={`Monitor inventory valuation (${valuationMethod}), purchase costs, COGS, gross profit, and supplier payables.`}
        badge="Live API + Demo Charts"
      />

      <FinanceLiveOverview mode="summary" />
      <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
        The finance summary above uses live backend values. The overview charts, transaction lists, and profitability figures below are demo data.
      </p>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "7d", label: "Last 7 days" },
            { id: "30d", label: "Last 30 days" },
            { id: "90d", label: "Last 90 days" },
            { id: "month", label: "This month" },
            { id: "year", label: "This year" },
            { id: "custom", label: "Custom" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setDatePreset(item.id as DateFilterPreset)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                datePreset === item.id
                  ? "bg-[#3C2A21] text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
                  : "bg-[#FAF8F2] text-[#6E5D53] hover:bg-[#EFEBD6] dark:bg-[#2B2019] dark:text-[#BDB5AA]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {datePreset === "custom" && (
            <>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2.5 py-1.5"
              />
              <span className="text-[#6E5D53]">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2.5 py-1.5"
              />
            </>
          )}
          <select
            value={warehouseFilter}
            onChange={(e) => setWarehouseFilter(e.target.value)}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-1.5 font-medium text-[#1A120B] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
          >
            <option value="all">All Warehouses</option>
            {MOCK_FINANCE_WAREHOUSES.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/dashboard/finance-officer/inventory-valuation" className="block">
          <KpiCard
            title="Inventory Valuation"
            value={formatTakaCompact(totalInventoryValuationMinor)}
            icon={PackageSearch}
            subtitle={`${valuationMethod} costing basis`}
          />
        </Link>
        <Link href="/dashboard/finance-officer/purchase-costs" className="block">
          <KpiCard
            title="Total Purchase Costs"
            value={formatTakaCompact(totalPurchaseCostMinor)}
            icon={Receipt}
            subtitle={`${filteredPurchases.length} purchase receipts`}
          />
        </Link>
        <Link href="/dashboard/finance-officer/profitability" className="block">
          <KpiCard
            title="Total Sales Revenue"
            value={formatTakaCompact(totalRevenueMinor)}
            icon={DollarSign}
            subtitle={`${filteredSales.length} sales orders`}
          />
        </Link>
        <Link href="/dashboard/finance-officer/cogs" className="block">
          <KpiCard
            title="Total COGS"
            value={formatTakaCompact(totalCogsMinor)}
            icon={Calculator}
            subtitle={`Derived via ${valuationMethod}`}
          />
        </Link>
        <Link href="/dashboard/finance-officer/profitability" className="block">
          <KpiCard
            title="Gross Profit"
            value={formatTakaCompact(grossProfitMinor)}
            icon={TrendingUp}
            delta={`${grossMarginPct}% margin`}
            trend="up"
          />
        </Link>
        <Link href="/dashboard/finance-officer/supplier-payables" className="block">
          <KpiCard
            title="Outstanding Payables"
            value={formatTakaCompact(outstandingPayablesMinor)}
            icon={FileSpreadsheet}
            subtitle="Open supplier invoices"
          />
        </Link>
        <Link href="/dashboard/finance-officer/supplier-payables" className="block">
          <KpiCard
            title="Overdue Payables"
            value={formatTakaCompact(overduePayablesMinor)}
            icon={AlertTriangle}
            trend={overduePayablesMinor > 0 ? "down" : "neutral"}
            delta={overduePayablesMinor > 0 ? "Past due date" : "Current"}
          />
        </Link>
        <Link href="/dashboard/finance-officer/inventory-valuation" className="block">
          <KpiCard
            title="Total Inventory Units"
            value={String(totalInventoryUnits)}
            icon={Boxes}
            subtitle={`${valuationRows.length} SKU-warehouse lots`}
          />
        </Link>
      </div>

      {/* 5 Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <RevenueCogsProfitChart data={monthlyFinancials} />
        <SingleSeriesAreaChart
          title="Inventory Valuation Trend"
          subtitle={`Monthly stock value (${valuationMethod})`}
          data={valuationTrendData}
          dataKey="valueMinor"
          label="Inventory Value"
        />
        <SingleSeriesAreaChart
          title="Purchase Cost Trend"
          subtitle="Monthly procurement expenditure"
          data={monthlyFinancials}
          dataKey="purchaseMinor"
          label="Purchase Cost"
          color="#8A735D"
        />
        <SingleSeriesAreaChart
          title="Supplier Payables Overview"
          subtitle="Outstanding balance by supplier"
          data={payablesChartData}
          dataKey="outstandingMinor"
          label="Outstanding Payable"
          color="#D97706"
        />
        <div className="lg:col-span-2">
          <MarginLineChart
            title="Profitability Trend (Gross Margin %)"
            subtitle="Monthly gross profit margin calculated from Revenue − COGS"
            data={monthlyFinancials}
          />
        </div>
      </div>

      {/* Concise Tables & Financial Alerts */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Financial Alerts */}
        <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 dark:border-[#4A382C] dark:bg-[#241A14]">
          <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            Computed Financial Alerts
          </h2>
          <div className="mt-3 space-y-2.5 text-xs">
            {alerts.map((al) => (
              <div
                key={al.id}
                className={`rounded-xl border px-3.5 py-2.5 ${
                  al.tone === "danger"
                    ? "border-rose-200 bg-rose-50 text-rose-900"
                    : "border-amber-200 bg-amber-50 text-amber-900"
                }`}
              >
                <p className="font-semibold">{al.title}</p>
                <p className="mt-0.5 text-[11px] opacity-90">{al.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Outstanding Supplier Invoices */}
        <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Outstanding Supplier Invoices
            </h2>
            <Link
              href="/dashboard/finance-officer/supplier-payables"
              className="text-xs font-semibold text-[#3C2A21] hover:underline dark:text-[#D5CEA3]"
            >
              View all
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D5CEA3]/70 text-[#6E5D53]">
                  <th className="pb-2 font-semibold">Invoice</th>
                  <th className="pb-2 font-semibold">Supplier</th>
                  <th className="pb-2 font-semibold text-right">Balance</th>
                  <th className="pb-2 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40">
                {payableRows
                  .filter((p) => p.outstandingMinor > 0)
                  .slice(0, 5)
                  .map((p) => (
                    <tr key={p.invoiceId}>
                      <td className="py-2 font-semibold">{p.invoiceNumber}</td>
                      <td className="py-2 text-[#6E5D53]">{p.supplierName}</td>
                      <td className="py-2 text-right font-semibold">
                        {formatTaka(p.outstandingMinor)}
                      </td>
                      <td className="py-2 text-right">
                        <StatusBadge status={p.status} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Purchase Transactions */}
        <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Recent Purchase Transactions
            </h2>
            <Link
              href="/dashboard/finance-officer/purchase-costs"
              className="text-xs font-semibold text-[#3C2A21] hover:underline dark:text-[#D5CEA3]"
            >
              Cost analysis
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D5CEA3]/70 text-[#6E5D53]">
                  <th className="pb-2 font-semibold">PO #</th>
                  <th className="pb-2 font-semibold">Product</th>
                  <th className="pb-2 font-semibold text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40">
                {filteredPurchases.slice(-5).reverse().map((p) => {
                  const prod = MOCK_FINANCE_PRODUCTS.find((x) => x.id === p.productId);
                  return (
                    <tr key={p.id}>
                      <td className="py-2 font-semibold">{p.poNumber}</td>
                      <td className="py-2 text-[#6E5D53]">{prod?.name ?? p.productId}</td>
                      <td className="py-2 text-right font-semibold">
                        {formatTaka(p.quantity * p.unitCostMinor)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Products with Increasing Purchase Costs */}
        <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Products with Increasing Purchase Costs
            </h2>
            <Link
              href="/dashboard/finance-officer/purchase-costs"
              className="text-xs font-semibold text-[#3C2A21] hover:underline dark:text-[#D5CEA3]"
            >
              Compare history
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D5CEA3]/70 text-[#6E5D53]">
                  <th className="pb-2 font-semibold">Product</th>
                  <th className="pb-2 font-semibold text-right">Prev</th>
                  <th className="pb-2 font-semibold text-right">Current</th>
                  <th className="pb-2 font-semibold text-right">Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40">
                {costComparisons
                  .filter((c) => c.diffMinor > 0)
                  .map((c) => (
                    <tr key={c.productId}>
                      <td className="py-2 font-semibold">{c.productName}</td>
                      <td className="py-2 text-right text-[#6E5D53]">
                        {formatTaka(c.previousUnitCostMinor)}
                      </td>
                      <td className="py-2 text-right font-semibold">
                        {formatTaka(c.currentUnitCostMinor)}
                      </td>
                      <td className="py-2 text-right font-semibold text-rose-700">
                        +{c.percentChange}%
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
