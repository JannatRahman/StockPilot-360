"use client";

import React, { useMemo, useState } from "react";
import { Calculator, Search } from "lucide-react";
import { KpiCard, PageHeader } from "@/components/dashboards/super-admin/ui";
import {
  HorizontalBarMetricChart,
  SingleSeriesAreaChart,
} from "../_components/FinanceCharts";
import { useFinance } from "../_components/FinanceContext";
import {
  MOCK_FINANCE_PRODUCTS,
  MOCK_FINANCE_WAREHOUSES,
} from "../_data/mock-finance";
import { formatTaka, formatTakaCompact } from "../_lib/currency";
import { buildSalesFinancialRows } from "../_lib/financial-calculations";

export default function CogsPage() {
  const { valuationMethod, setValuationMethod } = useFinance();
  const [search, setSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [productFilter, setProductFilter] = useState("all");

  const allRows = useMemo(
    () => buildSalesFinancialRows(valuationMethod),
    [valuationMethod]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((r) => {
      if (warehouseFilter !== "all" && r.warehouseId !== warehouseFilter) return false;
      if (productFilter !== "all" && r.productId !== productFilter) return false;
      if (
        q &&
        !r.orderNumber.toLowerCase().includes(q) &&
        !r.customerName.toLowerCase().includes(q) &&
        !r.productName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allRows, search, warehouseFilter, productFilter]);

  const totalCogsMinor = filtered.reduce((s, r) => s + r.cogsMinor, 0);
  const avgCogsPerOrder =
    filtered.length > 0 ? Math.round(totalCogsMinor / filtered.length) : 0;

  const cogsTrend = useMemo(
    () =>
      [
        { period: "Nov", key: "2026-11" },
        { period: "Dec", key: "2026-12" },
      ].map((m) => ({
        period: m.period,
        cogsMinor: filtered
          .filter((r) => r.saleDate.startsWith(m.key))
          .reduce((s, r) => s + r.cogsMinor, 0),
      })),
    [filtered]
  );

  const cogsByProduct = useMemo(
    () =>
      MOCK_FINANCE_PRODUCTS.map((p) => ({
        name: p.name,
        cogsMinor: filtered
          .filter((r) => r.productId === p.id)
          .reduce((s, r) => s + r.cogsMinor, 0),
      })),
    [filtered]
  );

  const cogsByWarehouse = useMemo(
    () =>
      MOCK_FINANCE_WAREHOUSES.map((w) => ({
        name: w.name,
        cogsMinor: filtered
          .filter((r) => r.warehouseId === w.id)
          .reduce((s, r) => s + r.cogsMinor, 0),
      })),
    [filtered]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cost of Goods Sold (COGS)"
        description="Read-only COGS computed directly from chronological inventory cost layers (FIFO) or moving Weighted Average Cost (WAC)."
        badge={`Method: ${valuationMethod}`}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total COGS"
          value={formatTakaCompact(totalCogsMinor)}
          icon={Calculator}
          subtitle={`Via ${valuationMethod}`}
        />
        <KpiCard
          title="Sales Orders Evaluated"
          value={String(filtered.length)}
          icon={Calculator}
          subtitle="Mock sales transactions"
        />
        <KpiCard
          title="Average COGS / Order"
          value={formatTaka(avgCogsPerOrder)}
          icon={Calculator}
          subtitle="Mean cost per order"
        />
        <KpiCard
          title="Units Costed"
          value={String(filtered.reduce((s, r) => s + r.quantity, 0))}
          icon={Calculator}
          subtitle="Sold quantities"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A735D]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, customer, or product..."
            className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pr-3 pl-9 text-xs text-[#1A120B] outline-none"
          />
        </div>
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
          <option value="FIFO">Costing: FIFO</option>
          <option value="WAC">Costing: WAC</option>
        </select>
      </div>

      {/* Table */}
      <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019]">
              <tr>
                <th className="px-4 py-3 font-semibold">Order</th>
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Warehouse</th>
                <th className="px-4 py-3 font-semibold text-right">Sold Qty</th>
                <th className="px-4 py-3 font-semibold text-right">Unit Cost</th>
                <th className="px-4 py-3 font-semibold text-right">Total COGS</th>
                <th className="px-4 py-3 font-semibold text-right">Revenue</th>
                <th className="px-4 py-3 font-semibold">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/40">
              {filtered.map((r) => (
                <tr key={r.saleId}>
                  <td className="px-4 py-3 font-semibold">{r.orderNumber}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{r.productName}</div>
                    <div className="text-[11px] text-[#6E5D53]">{r.sku}</div>
                  </td>
                  <td className="px-4 py-3 text-[#6E5D53]">{r.customerName}</td>
                  <td className="px-4 py-3 text-[#6E5D53]">{r.warehouseCode}</td>
                  <td className="px-4 py-3 text-right">{r.quantity}</td>
                  <td className="px-4 py-3 text-right">{formatTaka(r.unitCostMinor)}</td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {formatTaka(r.cogsMinor)}
                  </td>
                  <td className="px-4 py-3 text-right">{formatTaka(r.revenueMinor)}</td>
                  <td className="px-4 py-3 text-[#6E5D53]">{r.saleDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <SingleSeriesAreaChart
          title="COGS Trend"
          subtitle={`Monthly COGS (${valuationMethod})`}
          data={cogsTrend}
          dataKey="cogsMinor"
          label="COGS"
        />
        <HorizontalBarMetricChart
          title="COGS by Warehouse"
          subtitle="Cost of goods dispatched per hub"
          data={cogsByWarehouse}
          dataKey="cogsMinor"
          label="COGS"
          color="#8A735D"
        />
        <div className="lg:col-span-2">
          <HorizontalBarMetricChart
            title="COGS by Product"
            subtitle="Cost breakdown per SKU"
            data={cogsByProduct}
            dataKey="cogsMinor"
            label="COGS"
          />
        </div>
      </div>
    </div>
  );
}
