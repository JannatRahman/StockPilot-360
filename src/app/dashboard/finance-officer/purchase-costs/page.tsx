"use client";

import React, { useMemo, useState } from "react";
import { Receipt, Search, TrendingUp } from "lucide-react";
import {
  KpiCard,
  PageHeader,
  StatusBadge,
} from "@/components/dashboards/super-admin/ui";
import {
  HorizontalBarMetricChart,
  SingleSeriesAreaChart,
} from "../_components/FinanceCharts";
import {
  MOCK_FINANCE_PRODUCTS,
  MOCK_FINANCE_PURCHASES,
  MOCK_FINANCE_SUPPLIERS,
  MOCK_FINANCE_WAREHOUSES,
} from "../_data/mock-finance";
import { formatTaka, formatTakaCompact } from "../_lib/currency";
import { buildPurchaseCostComparisons } from "../_lib/financial-calculations";

export default function PurchaseCostsPage() {
  const [search, setSearch] = useState("");
  const [supplierFilter, setSupplierFilter] = useState("all");

  const comparisons = useMemo(() => buildPurchaseCostComparisons(), []);

  const filteredPurchases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MOCK_FINANCE_PURCHASES.filter((p) => {
      if (supplierFilter !== "all" && p.supplierId !== supplierFilter) return false;
      const prod = MOCK_FINANCE_PRODUCTS.find((x) => x.id === p.productId);
      if (
        q &&
        !p.poNumber.toLowerCase().includes(q) &&
        !(prod?.name.toLowerCase().includes(q) ?? false) &&
        !(prod?.sku.toLowerCase().includes(q) ?? false)
      ) {
        return false;
      }
      return true;
    });
  }, [search, supplierFilter]);

  const totalSpendMinor = filteredPurchases.reduce(
    (s, p) => s + p.quantity * p.unitCostMinor,
    0
  );
  const totalUnits = filteredPurchases.reduce((s, p) => s + p.quantity, 0);
  const avgPurchaseCostMinor =
    totalUnits > 0 ? Math.round(totalSpendMinor / totalUnits) : 0;
  const highestUnitCostMinor = filteredPurchases.reduce(
    (max, p) => Math.max(max, p.unitCostMinor),
    0
  );
  const increasingCount = comparisons.filter((c) => c.diffMinor > 0).length;

  const spendOverTime = [
    { period: "Oct", key: "2026-10" },
    { period: "Nov", key: "2026-11" },
    { period: "Dec", key: "2026-12" },
  ].map((m) => ({
    period: m.period,
    spendMinor: filteredPurchases
      .filter((p) => p.purchaseDate.startsWith(m.key))
      .reduce((s, p) => s + p.quantity * p.unitCostMinor, 0),
  }));

  const bySupplier = MOCK_FINANCE_SUPPLIERS.map((s) => ({
    name: s.name,
    spendMinor: filteredPurchases
      .filter((p) => p.supplierId === s.id)
      .reduce((sum, p) => sum + p.quantity * p.unitCostMinor, 0),
  }));

  const byProduct = MOCK_FINANCE_PRODUCTS.map((prod) => ({
    name: prod.name,
    spendMinor: filteredPurchases
      .filter((p) => p.productId === prod.id)
      .reduce((sum, p) => sum + p.quantity * p.unitCostMinor, 0),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchase Cost Analysis"
        description="Read-only analysis of procurement spend, supplier unit costs, and historical price movements."
        badge="Read-Only Analysis"
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          title="Total Purchase Spend"
          value={formatTakaCompact(totalSpendMinor)}
          icon={Receipt}
          subtitle={`${filteredPurchases.length} transactions`}
        />
        <KpiCard
          title="Transactions"
          value={String(filteredPurchases.length)}
          icon={Receipt}
          subtitle={`${totalUnits} total units`}
        />
        <KpiCard
          title="Avg Unit Cost"
          value={formatTaka(avgPurchaseCostMinor)}
          icon={Receipt}
          subtitle="Weighted across units"
        />
        <KpiCard
          title="Highest Unit Cost"
          value={formatTaka(highestUnitCostMinor)}
          icon={TrendingUp}
          subtitle="Peak SKU unit price"
        />
        <KpiCard
          title="Increasing Costs"
          value={String(increasingCount)}
          icon={TrendingUp}
          subtitle="SKUs above prior cost"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="relative min-w-[210px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A735D]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PO #, product, or SKU..."
            className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pr-3 pl-9 text-xs text-[#1A120B] outline-none"
          />
        </div>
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
      </div>

      {/* Historical Product Cost Comparison */}
      <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="border-b border-[#D5CEA3]/70 px-5 py-3.5 dark:border-[#4A382C]">
          <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            Historical Product Cost Comparison
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019]">
              <tr>
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 font-semibold text-right">Previous Unit Cost</th>
                <th className="px-4 py-3 font-semibold text-right">Current Unit Cost</th>
                <th className="px-4 py-3 font-semibold text-right">Difference</th>
                <th className="px-4 py-3 font-semibold text-right">% Change</th>
                <th className="px-4 py-3 font-semibold">Latest Purchase</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/40">
              {comparisons.map((c) => (
                <tr key={c.productId}>
                  <td className="px-4 py-3">
                    <div className="font-semibold">{c.productName}</div>
                    <div className="text-[11px] text-[#6E5D53]">{c.sku}</div>
                  </td>
                  <td className="px-4 py-3 text-right">{formatTaka(c.previousUnitCostMinor)}</td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {formatTaka(c.currentUnitCostMinor)}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-semibold ${
                      c.diffMinor > 0 ? "text-rose-700" : "text-emerald-700"
                    }`}
                  >
                    {c.diffMinor > 0 ? "+" : ""}
                    {formatTaka(c.diffMinor)}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-semibold ${
                      c.percentChange > 0 ? "text-rose-700" : "text-emerald-700"
                    }`}
                  >
                    {c.percentChange > 0 ? "+" : ""}
                    {c.percentChange}%
                  </td>
                  <td className="px-4 py-3 text-[#6E5D53]">{c.latestPurchaseDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Purchase History Table */}
      <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="border-b border-[#D5CEA3]/70 px-5 py-3.5 dark:border-[#4A382C]">
          <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            Purchase Transactions History
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019]">
              <tr>
                <th className="px-4 py-3 font-semibold">Purchase / PO</th>
                <th className="px-4 py-3 font-semibold">Supplier</th>
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 font-semibold">Warehouse</th>
                <th className="px-4 py-3 font-semibold text-right">Qty</th>
                <th className="px-4 py-3 font-semibold text-right">Unit Cost</th>
                <th className="px-4 py-3 font-semibold text-right">Total Cost</th>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/40">
              {filteredPurchases.map((p) => {
                const sup = MOCK_FINANCE_SUPPLIERS.find((x) => x.id === p.supplierId);
                const prod = MOCK_FINANCE_PRODUCTS.find((x) => x.id === p.productId);
                const wh = MOCK_FINANCE_WAREHOUSES.find((x) => x.id === p.warehouseId);
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{p.id.toUpperCase()}</div>
                      <div className="text-[11px] text-[#6E5D53]">{p.poNumber}</div>
                    </td>
                    <td className="px-4 py-3">{sup?.name ?? p.supplierId}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{prod?.name ?? p.productId}</div>
                      <div className="text-[11px] text-[#6E5D53]">{prod?.sku}</div>
                    </td>
                    <td className="px-4 py-3 text-[#6E5D53]">{wh?.code ?? p.warehouseId}</td>
                    <td className="px-4 py-3 text-right">{p.quantity}</td>
                    <td className="px-4 py-3 text-right">{formatTaka(p.unitCostMinor)}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatTaka(p.quantity * p.unitCostMinor)}
                    </td>
                    <td className="px-4 py-3 text-[#6E5D53]">{p.purchaseDate}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <SingleSeriesAreaChart
          title="Purchase Spending Over Time"
          subtitle="Monthly procurement cost"
          data={spendOverTime}
          dataKey="spendMinor"
          label="Purchase Spend"
        />
        <HorizontalBarMetricChart
          title="Purchase Cost by Supplier"
          subtitle="Spend distribution across vendors"
          data={bySupplier}
          dataKey="spendMinor"
          label="Spend"
        />
        <div className="lg:col-span-2">
          <HorizontalBarMetricChart
            title="Purchase Cost by Product"
            subtitle="Cumulative procurement cost per SKU"
            data={byProduct}
            dataKey="spendMinor"
            label="Spend"
            color="#8A735D"
          />
        </div>
      </div>
    </div>
  );
}
