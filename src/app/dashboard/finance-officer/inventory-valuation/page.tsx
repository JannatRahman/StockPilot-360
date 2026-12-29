"use client";

import React, { useMemo, useState } from "react";
import { Boxes, Calculator, PackageSearch, Search } from "lucide-react";
import {
  EmptyState,
  KpiCard,
  PageHeader,
  PaginationControls,
} from "@/components/dashboards/super-admin/ui";
import {
  CategoryPieChart,
  HorizontalBarMetricChart,
  SingleSeriesAreaChart,
} from "../_components/FinanceCharts";
import { useFinance } from "../_components/FinanceContext";
import { MOCK_FINANCE_WAREHOUSES } from "../_data/mock-finance";
import { formatTaka, formatTakaCompact } from "../_lib/currency";
import { buildInventoryValuationRows } from "../_lib/financial-calculations";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

const PAGE_SIZE = 5;
const LIVE_VALUATION_PAGE_SIZE = 7;

interface LiveInventoryValuation {
  warehouseName: string;
  warehouseCode: string;
  productName: string;
  productSku: string;
  currencyCode: string;
  quantityOnHand: string;
  totalValuation: string;
  weightedAvgUnitCost: string;
  openLayerCount: number;
}

interface LiveInventoryValuationResponse {
  asOfDate: string;
  mode: string;
  items: LiveInventoryValuation[];
  total: number;
  page: number;
  pageSize: number;
}

export default function InventoryValuationPage() {
  const organization = useOrganization();
  const liveValuation = useLiveApiQuery<LiveInventoryValuationResponse>(
    organization.organizationId
      ? `/api/v1/finance/reports/inventory-valuation?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=${LIVE_VALUATION_PAGE_SIZE}`
      : null,
  );
  const { valuationMethod } = useFinance();
  const allRows = useMemo(() => buildInventoryValuationRows(), []);

  const [search, setSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"name" | "fifo" | "wac">("fifo");
  const [page, setPage] = useState(1);

  const categories = useMemo(
    () => Array.from(new Set(allRows.map((r) => r.category))),
    [allRows]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allRows.filter((r) => {
      if (warehouseFilter !== "all" && r.warehouseId !== warehouseFilter) return false;
      if (categoryFilter !== "all" && r.category !== categoryFilter) return false;
      if (
        q &&
        !r.productName.toLowerCase().includes(q) &&
        !r.sku.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === "wac") return b.wacTotalValueMinor - a.wacTotalValueMinor;
      if (sortBy === "fifo") return b.fifoTotalValueMinor - a.fifoTotalValueMinor;
      return a.productName.localeCompare(b.productName);
    });
    return list;
  }, [allRows, search, warehouseFilter, categoryFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const totalFifoMinor = filtered.reduce((s, r) => s + r.fifoTotalValueMinor, 0);
  const totalWacMinor = filtered.reduce((s, r) => s + r.wacTotalValueMinor, 0);
  const totalUnits = filtered.reduce((s, r) => s + r.onHandQty, 0);
  const activeValueMinor = valuationMethod === "FIFO" ? totalFifoMinor : totalWacMinor;
  const avgUnitCostMinor = totalUnits > 0 ? Math.round(activeValueMinor / totalUnits) : 0;

  const byWarehouseChart = useMemo(
    () =>
      MOCK_FINANCE_WAREHOUSES.map((w) => ({
        name: w.name,
        valueMinor: filtered
          .filter((r) => r.warehouseId === w.id)
          .reduce(
            (s, r) =>
              s +
              (valuationMethod === "FIFO"
                ? r.fifoTotalValueMinor
                : r.wacTotalValueMinor),
            0
          ),
      })),
    [filtered, valuationMethod]
  );

  const byCategoryChart = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filtered) {
      const val =
        valuationMethod === "FIFO" ? r.fifoTotalValueMinor : r.wacTotalValueMinor;
      map.set(r.category, (map.get(r.category) ?? 0) + val);
    }
    return Array.from(map.entries()).map(([name, valueMinor]) => ({ name, valueMinor }));
  }, [filtered, valuationMethod]);

  const valuationTrend = useMemo(
    () => [
      { period: "Oct", valueMinor: Math.round(activeValueMinor * 0.72) },
      { period: "Nov", valueMinor: Math.round(activeValueMinor * 0.88) },
      { period: "Dec", valueMinor: activeValueMinor },
    ],
    [activeValueMinor]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Valuation"
        description="Read-only stock valuation derived from chronological purchase cost layers (FIFO) and Weighted Average Cost (WAC)."
        badge={`Active Method: ${valuationMethod}`}
      />

      <section className="rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            Live Inventory Valuation
          </h2>
          <span className="text-xs text-slate-500 dark:text-[#BDB5AA]">
            {liveValuation.data?.total ?? 0} total valuation pools
          </span>
        </div>
        <LiveDataStatusStrip
          label="inventory valuation"
          loading={organization.loading || liveValuation.loading}
          error={organization.error || liveValuation.error}
          empty={
            !organization.loading &&
            !liveValuation.loading &&
            !organization.error &&
            !liveValuation.error &&
            (liveValuation.data?.total ?? 0) === 0
          }
          organizationName={organization.organization?.name}
          onRefresh={() => {
            organization.refetch();
            liveValuation.refetch();
          }}
          emptyMessage="No live inventory valuation pools found for this organization."
        />
        {!organization.loading &&
        !liveValuation.loading &&
        !organization.error &&
        !liveValuation.error &&
        liveValuation.data?.items.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500 dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#BDB5AA]">
                <tr>
                  <th className="px-3 py-2">Warehouse</th>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2">Currency</th>
                  <th className="px-3 py-2 text-right">Quantity</th>
                  <th className="px-3 py-2 text-right">Valuation</th>
                  <th className="px-3 py-2 text-right">Weighted average unit cost</th>
                  <th className="px-3 py-2 text-right">Open layers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/60 dark:divide-[#4A382C]">
                {liveValuation.data.items.map((row) => (
                  <tr key={`${row.warehouseCode}:${row.productSku}:${row.currencyCode}`}>
                    <td className="px-3 py-2 text-[#1A120B] dark:text-[#F8F5ED]">
                      {row.warehouseName} ({row.warehouseCode})
                    </td>
                    <td className="px-3 py-2 text-[#1A120B] dark:text-[#F8F5ED]">
                      {row.productName} ({row.productSku})
                    </td>
                    <td className="px-3 py-2">{row.currencyCode}</td>
                    <td className="px-3 py-2 text-right">{row.quantityOnHand}</td>
                    <td className="px-3 py-2 text-right">{row.totalValuation}</td>
                    <td className="px-3 py-2 text-right">{row.weightedAvgUnitCost}</td>
                    <td className="px-3 py-2 text-right">{row.openLayerCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          title="Total Inventory Valuation"
          value={formatTakaCompact(activeValueMinor)}
          icon={PackageSearch}
          subtitle={`Based on ${valuationMethod}`}
        />
        <KpiCard
          title="Total Inventory Units"
          value={String(totalUnits)}
          icon={Boxes}
          subtitle="Read-only physical on-hand"
        />
        <KpiCard
          title="Products Valued"
          value={String(filtered.length)}
          icon={PackageSearch}
          subtitle="Active SKU-warehouse lots"
        />
        <KpiCard
          title="Average Inventory Cost"
          value={formatTaka(avgUnitCostMinor)}
          icon={Calculator}
          subtitle="Per unit across selection"
        />
        <KpiCard
          title="FIFO Valuation"
          value={formatTakaCompact(totalFifoMinor)}
          icon={Calculator}
          subtitle="Oldest cost layers consumed first"
        />
        <KpiCard
          title="WAC Valuation"
          value={formatTakaCompact(totalWacMinor)}
          icon={Calculator}
          subtitle="Moving weighted average cost"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="relative min-w-[210px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A735D]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search product or SKU..."
            className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pr-3 pl-9 text-xs text-[#1A120B] outline-none"
          />
        </div>
        <select
          value={warehouseFilter}
          onChange={(e) => {
            setWarehouseFilter(e.target.value);
            setPage(1);
          }}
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
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "name" | "fifo" | "wac")}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="fifo">Sort: Highest FIFO Value</option>
          <option value="wac">Sort: Highest WAC Value</option>
          <option value="name">Sort: Product Name</option>
        </select>
      </div>

      {/* Valuation Table */}
      <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
        {paged.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No matching inventory lots"
              description="Try clearing your search or filters."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold text-right">On-Hand</th>
                  <th className="px-4 py-3 font-semibold text-right">Available</th>
                  <th className="px-4 py-3 font-semibold text-right">FIFO Unit</th>
                  <th className="px-4 py-3 font-semibold text-right">FIFO Total</th>
                  <th className="px-4 py-3 font-semibold text-right">WAC Unit</th>
                  <th className="px-4 py-3 font-semibold text-right">WAC Total</th>
                  <th className="px-4 py-3 font-semibold">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40 dark:divide-[#4A382C]/60">
                {paged.map((r) => (
                  <tr key={r.key} className="hover:bg-[#FAF8F2] dark:hover:bg-[#2B2019]">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                        {r.productName}
                      </div>
                      <div className="text-[11px] text-[#6E5D53]">
                        {r.sku} · {r.category}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#6E5D53]">{r.warehouseName}</td>
                    <td className="px-4 py-3 text-right font-medium">{r.onHandQty}</td>
                    <td className="px-4 py-3 text-right text-emerald-700 font-medium">
                      {r.availableQty}
                    </td>
                    <td className="px-4 py-3 text-right">{formatTaka(r.fifoUnitCostMinor)}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatTaka(r.fifoTotalValueMinor)}
                    </td>
                    <td className="px-4 py-3 text-right">{formatTaka(r.wacUnitCostMinor)}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatTaka(r.wacTotalValueMinor)}
                    </td>
                    <td className="px-4 py-3 text-[#6E5D53]">{r.lastUpdated}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationControls
          currentPage={safePage}
          totalPages={totalPages}
          totalItems={filtered.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      {/* Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <HorizontalBarMetricChart
          title="Inventory Value by Warehouse"
          subtitle={`Valued using ${valuationMethod}`}
          data={byWarehouseChart}
          dataKey="valueMinor"
          label="Valuation"
        />
        <CategoryPieChart
          title="Inventory Value by Category"
          subtitle={`Valued using ${valuationMethod}`}
          data={byCategoryChart}
        />
        <div className="lg:col-span-2">
          <SingleSeriesAreaChart
            title="Inventory Valuation Trend"
            subtitle={`Historical progression (${valuationMethod})`}
            data={valuationTrend}
            dataKey="valueMinor"
            label="Valuation"
          />
        </div>
      </div>
    </div>
  );
}
