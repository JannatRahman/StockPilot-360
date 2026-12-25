"use client";

import { useMemo, useState } from "react";
import { computeProfitability } from "@/components/modules/finance/calculations";
import { IconTrendingUp } from "@/components/modules/finance/icons";
import { PROFITABILITY_ITEMS } from "@/components/modules/finance/mock-data";
import {
  ComparisonBar,
  EmptyState,
  FilterSelect,
  KpiCard,
  PageHeader,
  PanelCard,
  SearchInput,
  StatusBadge,
} from "@/components/modules/finance/ui";
import {
  formatBDT,
  formatBDTAuto,
  formatDateShort,
  formatNumber,
  formatPercent,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { CostingMethod } from "@/types/finance";

type MarginBand = "ALL" | "HIGH" | "MEDIUM" | "LOW";

export function ProfitabilityView() {
  const [method, setMethod] = useState<CostingMethod>("FIFO");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [marginBand, setMarginBand] = useState<MarginBand>("ALL");

  const categories = useMemo(
    () => Array.from(new Set(PROFITABILITY_ITEMS.map((p) => p.category))).sort(),
    [],
  );

  const metricsList = useMemo(() => {
    const query = search.trim().toLowerCase();
    return PROFITABILITY_ITEMS.map((item) => computeProfitability(item, method))
      .filter((row) => {
        const matchCategory =
          categoryFilter === "ALL" || row.category === categoryFilter;
        const matchBand =
          marginBand === "ALL" ||
          (marginBand === "HIGH" && row.grossMarginPercent >= 30) ||
          (marginBand === "MEDIUM" &&
            row.grossMarginPercent >= 15 &&
            row.grossMarginPercent < 30) ||
          (marginBand === "LOW" && row.grossMarginPercent < 15);
        const matchQuery =
          query.length === 0 ||
          row.productName.toLowerCase().includes(query) ||
          row.sku.toLowerCase().includes(query) ||
          row.category.toLowerCase().includes(query);
        return matchCategory && matchBand && matchQuery;
      })
      .sort((a, b) => b.grossProfit - a.grossProfit);
  }, [method, search, categoryFilter, marginBand]);

  const summary = useMemo(() => {
    const totalRevenue = metricsList.reduce((s, r) => s + r.revenue, 0);
    const totalCogs = metricsList.reduce((s, r) => s + r.cogs, 0);
    const totalGrossProfit = totalRevenue - totalCogs;
    const grossMarginPercent =
      totalRevenue > 0 ? (totalGrossProfit / totalRevenue) * 100 : 0;
    const totalUnits = metricsList.reduce((s, r) => s + r.unitsSold, 0);
    const avgPurchaseCost = totalUnits > 0 ? totalCogs / totalUnits : 0;
    const avgSellingPrice = totalUnits > 0 ? totalRevenue / totalUnits : 0;
    return {
      totalRevenue,
      totalCogs,
      totalGrossProfit,
      grossMarginPercent,
      totalUnits,
      avgPurchaseCost,
      avgSellingPrice,
    };
  }, [metricsList]);

  const maxUnitPrice = Math.max(
    ...metricsList.map((r) => Math.max(r.sellingPrice, r.unitPurchaseCost)),
    1,
  );

  const marginBadge = (pct: number) => {
    if (pct >= 30) return <StatusBadge variant="success">{formatPercent(pct)}</StatusBadge>;
    if (pct >= 15) return <StatusBadge variant="warning">{formatPercent(pct)}</StatusBadge>;
    return <StatusBadge variant="danger">{formatPercent(pct)}</StatusBadge>;
  };

  const resetFilters = () => {
    setSearch("");
    setCategoryFilter("ALL");
    setMarginBand("ALL");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Margin Intelligence"
        title="Profitability Analysis"
        description="Analyze purchase cost vs selling price, total revenue, COGS, gross profit, and gross margin % across product lines."
        actions={
          <div
            role="group"
            aria-label="Costing method toggle"
            className="inline-flex rounded-xl border border-[#e5eae5] bg-white p-1 dark:border-[#24352e] dark:bg-[#141f1b]"
          >
            {(["FIFO", "WAC"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={cn(
                  "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition",
                  method === m
                    ? "bg-[#174d3b] text-white dark:bg-[#2f8c6a]"
                    : "text-[#5a6962] hover:text-[#17231f] dark:text-[#9db0a7] dark:hover:text-[#e8f0ec]",
                )}
              >
                {m} Basis
              </button>
            ))}
          </div>
        }
      />

      {/* Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Revenue"
          value={formatBDT(summary.totalRevenue)}
          sublabel={`${formatNumber(summary.totalUnits)} units sold`}
          tone="neutral"
        />
        <KpiCard
          label={`Total COGS (${method})`}
          value={formatBDT(summary.totalCogs)}
          sublabel={`Avg cost ${formatBDTAuto(summary.avgPurchaseCost)} / unit`}
          tone="warning"
        />
        <KpiCard
          label="Gross Profit"
          value={formatBDT(summary.totalGrossProfit)}
          sublabel={`Avg sell ${formatBDTAuto(summary.avgSellingPrice)} / unit`}
          tone="positive"
          icon={<IconTrendingUp className="size-4" />}
        />
        <KpiCard
          label="Gross Margin %"
          value={formatPercent(summary.grossMarginPercent)}
          sublabel={`Using ${method} unit purchase cost`}
          tone={
            summary.grossMarginPercent >= 30
              ? "positive"
              : summary.grossMarginPercent >= 15
                ? "warning"
                : "danger"
          }
        />
      </section>

      {/* Filter Bar */}
      <PanelCard>
        <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search SKU or product..."
            ariaLabel="Search profitability products"
            className="w-full lg:max-w-sm"
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <FilterSelect
              ariaLabel="Filter by category"
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={[
                { value: "ALL", label: "All Categories" },
                ...categories.map((c) => ({ value: c, label: c })),
              ]}
            />
            <FilterSelect
              ariaLabel="Filter by margin band"
              value={marginBand}
              onChange={(v) => setMarginBand(v as MarginBand)}
              options={[
                { value: "ALL", label: "All Margins" },
                { value: "HIGH", label: "Healthy (≥ 30%)" },
                { value: "MEDIUM", label: "Moderate (15–29.9%)" },
                { value: "LOW", label: "Watchlist (< 15%)" },
              ]}
            />
          </div>
        </div>
      </PanelCard>

      {/* Visual Cost vs Price Comparison */}
      {metricsList.length > 0 ? (
        <PanelCard
          title="Unit Purchase Cost vs Selling Price"
          subtitle={`Top SKUs scaled by unit value using ${method} purchase cost`}
        >
          <div className="grid gap-5 p-5 md:grid-cols-2">
            {metricsList.slice(0, 6).map((row) => (
              <ComparisonBar
                key={row.id}
                label={row.productName}
                sublabel={`${row.sku} · Spread: +${formatBDTAuto(row.unitSpread)}/unit · Margin ${formatPercent(row.grossMarginPercent)}`}
                primaryLabel="Sell"
                primaryValue={row.sellingPrice}
                primaryText={formatBDTAuto(row.sellingPrice)}
                secondaryLabel={`Cost (${method})`}
                secondaryValue={row.unitPurchaseCost}
                secondaryText={formatBDTAuto(row.unitPurchaseCost)}
                maxValue={maxUnitPrice}
              />
            ))}
          </div>
        </PanelCard>
      ) : null}

      {/* Profitability Table */}
      <PanelCard
        title="Product Profitability Breakdown"
        subtitle={`All figures recalculated live on ${method} cost basis`}
      >
        {metricsList.length === 0 ? (
          <EmptyState
            title="No products match your criteria"
            description="Reset the search or margin band filter to see product profitability metrics."
            action={
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-xl border border-[#174d3b] px-4 py-2 text-xs font-semibold text-[#174d3b] hover:bg-[#edf5ef] dark:border-[#5cb88a] dark:text-[#5cb88a]"
              >
                Reset filters
              </button>
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[920px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                    <th className="px-5 py-3">Product</th>
                    <th className="px-4 py-3 text-right">Units</th>
                    <th className="px-4 py-3 text-right">Purchase Cost</th>
                    <th className="px-4 py-3 text-right">Selling Price</th>
                    <th className="px-4 py-3 text-right">Revenue</th>
                    <th className="px-4 py-3 text-right">COGS ({method})</th>
                    <th className="px-4 py-3 text-right">Gross Profit</th>
                    <th className="px-4 py-3 text-right">Margin %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                  {metricsList.map((row) => (
                    <tr
                      key={row.id}
                      className="transition hover:bg-[#f7f8f5]/80 dark:hover:bg-[#192621]/60"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                          {row.productName}
                        </p>
                        <p className="mt-0.5 text-xs text-[#697870] dark:text-[#91a59b]">
                          {row.sku} · {row.category} · Last sale{" "}
                          {formatDateShort(row.lastSoldDate)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#5a6962] dark:text-[#9db0a7]">
                        {formatNumber(row.unitsSold)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#42554a] dark:text-[#b2c2ba]">
                        {formatBDTAuto(row.unitPurchaseCost)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-medium text-[#17231f] dark:text-[#e8f0ec]">
                        {formatBDTAuto(row.sellingPrice)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-medium text-[#17231f] dark:text-[#e8f0ec]">
                        {formatBDT(row.revenue)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#5a6962] dark:text-[#9db0a7]">
                        {formatBDT(row.cogs)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-[#174d3b] dark:text-[#5cb88a]">
                        {formatBDT(row.grossProfit)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {marginBadge(row.grossMarginPercent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[#e5eae5] bg-[#fbfcfa] text-sm font-semibold dark:border-[#24352e] dark:bg-[#192621]">
                    <td className="px-5 py-3">Total ({metricsList.length} SKUs)</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatNumber(summary.totalUnits)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-[#697870] tabular-nums dark:text-[#91a59b]">
                      Avg {formatBDTAuto(summary.avgPurchaseCost)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-[#697870] tabular-nums dark:text-[#91a59b]">
                      Avg {formatBDTAuto(summary.avgSellingPrice)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatBDT(summary.totalRevenue)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatBDT(summary.totalCogs)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#174d3b] dark:text-[#5cb88a]">
                      {formatBDT(summary.totalGrossProfit)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatPercent(summary.grossMarginPercent)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26] md:hidden">
              {metricsList.map((row) => (
                <article key={row.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                        {row.productName}
                      </p>
                      <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                        {row.sku} · {formatNumber(row.unitsSold)} units
                      </p>
                    </div>
                    {marginBadge(row.grossMarginPercent)}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl bg-[#f7f8f5] p-2.5 dark:bg-[#192621]">
                      <span className="block text-[#697870] dark:text-[#91a59b]">
                        Cost vs Sell
                      </span>
                      <span className="mt-0.5 block font-semibold tabular-nums text-[#17231f] dark:text-[#e8f0ec]">
                        {formatBDTAuto(row.unitPurchaseCost)} → {formatBDTAuto(row.sellingPrice)}
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#edf5ef] p-2.5 dark:bg-[#173329]">
                      <span className="block text-[#436455] dark:text-[#9db0a7]">
                        Gross Profit
                      </span>
                      <span className="mt-0.5 block font-semibold tabular-nums text-[#174d3b] dark:text-[#72cfa0]">
                        {formatBDT(row.grossProfit)}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-[#697870] tabular-nums dark:text-[#91a59b]">
                    Revenue: {formatBDT(row.revenue)} · COGS: {formatBDT(row.cogs)}
                  </p>
                </article>
              ))}
            </div>
          </>
        )}
      </PanelCard>
    </div>
  );
}
