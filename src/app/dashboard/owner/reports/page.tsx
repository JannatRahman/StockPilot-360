"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  DollarSign,
  Package,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
} from "lucide-react";
import { useOwner } from "@/components/dashboards/organization-owner/OwnerContext";
import {
  ChartCard,
  KpiCard,
  PageHeader,
  formatCurrency,
  formatDate,
  formatNumber,
} from "@/components/dashboards/organization-owner/OwnerUi";
import {
  FinancialComparisonChart,
  PurchasePerformanceChart,
  SalesPerformanceChart,
  WarehouseStockChart,
} from "@/components/dashboards/organization-owner/OwnerCharts";
import {
  OWNER_LOW_STOCK_ALERTS,
  OWNER_MONTHLY_PERFORMANCE,
  OWNER_WAREHOUSE_SUMMARIES,
} from "@/data/owner/workspace";

export default function OwnerReportsPage() {
  const { organization, members } = useOwner();
  const [range, setRange] = useState<"3m" | "6m">("6m");
  const [warehouseFilter, setWarehouseFilter] = useState<string>("all");

  const series = useMemo(
    () =>
      range === "3m"
        ? OWNER_MONTHLY_PERFORMANCE.slice(-3)
        : OWNER_MONTHLY_PERFORMANCE,
    [range]
  );

  const filteredWarehouses = useMemo(
    () =>
      warehouseFilter === "all"
        ? OWNER_WAREHOUSE_SUMMARIES
        : OWNER_WAREHOUSE_SUMMARIES.filter((w) => w.id === warehouseFilter),
    [warehouseFilter]
  );

  const totals = useMemo(() => {
    const sales = series.reduce((acc, p) => acc + p.sales, 0);
    const purchases = series.reduce((acc, p) => acc + p.purchases, 0);
    const cogs = series.reduce((acc, p) => acc + p.cogs, 0);
    const grossProfit = series.reduce((acc, p) => acc + p.grossProfit, 0);
    const inventoryValuation = filteredWarehouses.reduce(
      (acc, w) => acc + w.stockValue,
      0
    );
    const totalUnits = filteredWarehouses.reduce(
      (acc, w) => acc + w.totalUnits,
      0
    );
    return { sales, purchases, cogs, grossProfit, inventoryValuation, totalUnits };
  }, [series, filteredWarehouses]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description={`Organization-wide inventory, sales, procurement, and financial insights for ${organization.name}.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter report date range"
              value={range}
              onChange={(e) => setRange(e.target.value as "3m" | "6m")}
              className="rounded-lg border border-[var(--sp-border)] bg-white px-3 py-2 text-xs font-medium text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
            >
              <option value="6m">Last 6 Months</option>
              <option value="3m">Last 3 Months</option>
            </select>
            <select
              aria-label="Filter by warehouse"
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="rounded-lg border border-[var(--sp-border)] bg-white px-3 py-2 text-xs font-medium text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
            >
              <option value="all">All Warehouses</option>
              {OWNER_WAREHOUSE_SUMMARIES.map((wh) => (
                <option key={wh.id} value={wh.id}>
                  {wh.name}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {/* Financial & Inventory Summary */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          title="Inventory Valuation"
          value={formatCurrency(totals.inventoryValuation)}
          icon={DollarSign}
        />
        <KpiCard
          title="Total Stock Units"
          value={formatNumber(totals.totalUnits)}
          icon={Package}
        />
        <KpiCard
          title="Total Sales"
          value={formatCurrency(totals.sales)}
          icon={ShoppingBag}
        />
        <KpiCard
          title="Total Purchases"
          value={formatCurrency(totals.purchases)}
          icon={ShoppingCart}
        />
        <KpiCard
          title="COGS"
          value={formatCurrency(totals.cogs)}
          icon={DollarSign}
        />
        <KpiCard
          title="Gross Profit"
          value={formatCurrency(totals.grossProfit)}
          icon={TrendingUp}
        />
      </section>

      {/* Charts */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Sales Performance"
          subtitle="Organization sales trend (demo dataset)"
        >
          <SalesPerformanceChart data={series} />
        </ChartCard>
        <ChartCard
          title="Purchase Performance"
          subtitle="Organization procurement spend (demo dataset)"
        >
          <PurchasePerformanceChart data={series} />
        </ChartCard>
        <ChartCard
          title="Financial Overview (Sales vs COGS vs Gross Profit)"
          subtitle="Period comparison"
        >
          <FinancialComparisonChart data={series} />
        </ChartCard>
        <ChartCard
          title="Warehouse Stock Distribution"
          subtitle="Stock valuation by facility"
        >
          <WarehouseStockChart data={filteredWarehouses} />
        </ChartCard>
      </section>

      {/* Warehouse Performance + Low Stock + User Activity */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] shadow-xs">
          <div className="border-b border-[var(--sp-border)] px-5 py-4">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Warehouse Performance Summary
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--sp-border)] bg-[var(--sp-surface-muted)] text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Warehouse</th>
                  <th className="px-4 py-3 font-medium">SKUs</th>
                  <th className="px-4 py-3 font-medium">Units</th>
                  <th className="px-4 py-3 font-medium">Valuation</th>
                  <th className="px-5 py-3 font-medium">Utilization</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sp-border)]">
                {filteredWarehouses.map((wh) => (
                  <tr key={wh.id} className="hover:bg-[var(--sp-surface-muted)]">
                    <td className="px-5 py-3 font-semibold text-[var(--foreground)]">
                      {wh.name}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {formatNumber(wh.skuCount)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {formatNumber(wh.totalUnits)}
                    </td>
                    <td className="px-4 py-3 font-medium text-[var(--foreground)]">
                      {formatCurrency(wh.stockValue)}
                    </td>
                    <td className="px-5 py-3 font-medium text-[var(--sp-primary)]">
                      {wh.utilizationPct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Low-Stock Report
            </h2>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <div className="space-y-2.5">
            {OWNER_LOW_STOCK_ALERTS.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-[var(--foreground)]">
                    {item.productName}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {item.sku} • {item.warehouseName}
                  </p>
                </div>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  {item.currentQty} / {item.minQty}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Organization User Activity */}
      <section className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] shadow-xs">
        <div className="border-b border-[var(--sp-border)] px-5 py-4">
          <h2 className="text-sm font-semibold text-[var(--foreground)]">
            Organization Member Activity Summary
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--sp-border)] bg-[var(--sp-surface-muted)] text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Member</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Department</th>
                <th className="px-5 py-3 font-medium">Last Active</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sp-border)]">
              {members.map((m) => (
                <tr key={m.id} className="hover:bg-[var(--sp-surface-muted)]">
                  <td className="px-5 py-3 font-semibold text-[var(--foreground)]">
                    {m.name}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{m.role}</td>
                  <td className="px-4 py-3 text-slate-600">{m.department}</td>
                  <td className="px-5 py-3 text-slate-500">
                    {formatDate(m.lastActiveAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
