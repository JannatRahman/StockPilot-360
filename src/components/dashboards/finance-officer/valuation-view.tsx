"use client";

import { useMemo, useState } from "react";
import { aggregateValuationByWarehouse } from "@/components/modules/finance/calculations";
import {
  IconLayers,
  IconWarehouse,
} from "@/components/modules/finance/icons";
import {
  INVENTORY_VALUATION_ITEMS,
  WAREHOUSE_CITIES,
} from "@/components/modules/finance/mock-data";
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

type ViewMode = "product" | "warehouse";
type SortKey = "fifo-desc" | "wac-desc" | "variance-desc" | "qty-desc" | "name-asc";

export function ValuationView() {
  const [viewMode, setViewMode] = useState<ViewMode>("product");
  const [search, setSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("fifo-desc");

  const warehouses = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of INVENTORY_VALUATION_ITEMS) {
      map.set(item.warehouseId, `${item.warehouseName} (${item.warehouseCode})`);
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, []);

  const categories = useMemo(() => {
    return Array.from(
      new Set(INVENTORY_VALUATION_ITEMS.map((i) => i.category)),
    ).sort();
  }, []);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = INVENTORY_VALUATION_ITEMS.filter((item) => {
      const matchWarehouse =
        warehouseFilter === "ALL" || item.warehouseId === warehouseFilter;
      const matchCategory =
        categoryFilter === "ALL" || item.category === categoryFilter;
      const matchQuery =
        query.length === 0 ||
        item.productName.toLowerCase().includes(query) ||
        item.sku.toLowerCase().includes(query) ||
        item.warehouseName.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query);
      return matchWarehouse && matchCategory && matchQuery;
    });

    return [...list].sort((a, b) => {
      switch (sortKey) {
        case "wac-desc":
          return b.wacValue - a.wacValue;
        case "variance-desc":
          return Math.abs(b.fifoValue - b.wacValue) - Math.abs(a.fifoValue - a.wacValue);
        case "qty-desc":
          return b.quantityOnHand - a.quantityOnHand;
        case "name-asc":
          return a.productName.localeCompare(b.productName);
        case "fifo-desc":
        default:
          return b.fifoValue - a.fifoValue;
      }
    });
  }, [search, warehouseFilter, categoryFilter, sortKey]);

  const warehouseSummaries = useMemo(() => {
    const summaries = aggregateValuationByWarehouse(
      filteredProducts,
      WAREHOUSE_CITIES,
    );
    return [...summaries].sort((a, b) => b.fifoValue - a.fifoValue);
  }, [filteredProducts]);

  const totals = useMemo(() => {
    const fifoTotal = filteredProducts.reduce((s, i) => s + i.fifoValue, 0);
    const wacTotal = filteredProducts.reduce((s, i) => s + i.wacValue, 0);
    const totalUnits = filteredProducts.reduce((s, i) => s + i.quantityOnHand, 0);
    const variance = fifoTotal - wacTotal;
    const variancePct = wacTotal > 0 ? (variance / wacTotal) * 100 : 0;
    return { fifoTotal, wacTotal, totalUnits, variance, variancePct };
  }, [filteredProducts]);

  const maxWarehouseVal = Math.max(
    ...warehouseSummaries.map((w) => Math.max(w.fifoValue, w.wacValue)),
    1,
  );

  const resetFilters = () => {
    setSearch("");
    setWarehouseFilter("ALL");
    setCategoryFilter("ALL");
    setSortKey("fifo-desc");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Asset Reconciliation"
        title="Inventory Valuation"
        description="Compare closing stock valuation across products and warehouse hubs using FIFO cost layers versus Weighted Average Cost (WAC)."
        actions={
          <div
            role="tablist"
            aria-label="Valuation view mode"
            className="inline-flex rounded-xl border border-[#e5eae5] bg-white p-1 dark:border-[#24352e] dark:bg-[#141f1b]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "product"}
              onClick={() => setViewMode("product")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                viewMode === "product"
                  ? "bg-[#174d3b] text-white dark:bg-[#2f8c6a]"
                  : "text-[#5a6962] hover:text-[#17231f] dark:text-[#9db0a7] dark:hover:text-[#e8f0ec]",
              )}
            >
              <IconLayers className="size-3.5" />
              Product-wise
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "warehouse"}
              onClick={() => setViewMode("warehouse")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                viewMode === "warehouse"
                  ? "bg-[#174d3b] text-white dark:bg-[#2f8c6a]"
                  : "text-[#5a6962] hover:text-[#17231f] dark:text-[#9db0a7] dark:hover:text-[#e8f0ec]",
              )}
            >
              <IconWarehouse className="size-3.5" />
              Warehouse-wise
            </button>
          </div>
        }
      />

      {/* Summary KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total FIFO Valuation"
          value={formatBDT(totals.fifoTotal)}
          sublabel={`${filteredProducts.length} SKU-warehouse lines`}
          tone="primary"
          icon={<IconLayers className="size-4" />}
        />
        <KpiCard
          label="Total WAC Valuation"
          value={formatBDT(totals.wacTotal)}
          sublabel="Blended average cost basis"
          tone="neutral"
        />
        <KpiCard
          label="Net Valuation Variance"
          value={`${totals.variance > 0 ? "+" : ""}${formatBDT(totals.variance)}`}
          sublabel={`${totals.variancePct >= 0 ? "+" : ""}${formatPercent(totals.variancePct)} (FIFO vs WAC)`}
          tone={totals.variance >= 0 ? "positive" : "warning"}
        />
        <KpiCard
          label="Total Units On Hand"
          value={formatNumber(totals.totalUnits)}
          sublabel={`${warehouseSummaries.length} active warehouse${warehouseSummaries.length === 1 ? "" : "s"}`}
          tone="neutral"
          icon={<IconWarehouse className="size-4" />}
        />
      </section>

      {/* Filter Bar */}
      <PanelCard>
        <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search SKU, product, or warehouse..."
            ariaLabel="Search inventory valuation"
            className="w-full lg:max-w-sm"
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <FilterSelect
              ariaLabel="Filter by warehouse"
              value={warehouseFilter}
              onChange={setWarehouseFilter}
              options={[{ value: "ALL", label: "All Warehouses" }, ...warehouses]}
            />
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
              ariaLabel="Sort valuation items"
              value={sortKey}
              onChange={(v) => setSortKey(v as SortKey)}
              options={[
                { value: "fifo-desc", label: "Sort: FIFO Value (High)" },
                { value: "wac-desc", label: "Sort: WAC Value (High)" },
                { value: "variance-desc", label: "Sort: Largest Variance" },
                { value: "qty-desc", label: "Sort: Quantity (High)" },
                { value: "name-asc", label: "Sort: Name (A–Z)" },
              ]}
            />
          </div>
        </div>
      </PanelCard>

      {/* Warehouse Visual Comparison */}
      {warehouseSummaries.length > 0 ? (
        <PanelCard
          title="Warehouse FIFO vs WAC Distribution"
          subtitle="Side-by-side comparison of ending inventory values by hub"
        >
          <div className="grid gap-5 p-5 md:grid-cols-2">
            {warehouseSummaries.map((wh) => (
              <ComparisonBar
                key={wh.warehouseId}
                label={`${wh.warehouseName} (${wh.warehouseCode})`}
                sublabel={`${wh.city} · ${wh.skuCount} SKUs · ${formatNumber(wh.totalUnits)} units`}
                primaryLabel="FIFO"
                primaryValue={wh.fifoValue}
                primaryText={formatBDT(wh.fifoValue)}
                secondaryLabel="WAC"
                secondaryValue={wh.wacValue}
                secondaryText={formatBDT(wh.wacValue)}
                maxValue={maxWarehouseVal}
              />
            ))}
          </div>
        </PanelCard>
      ) : null}

      {/* Main Data View */}
      {viewMode === "product" ? (
        <PanelCard
          title="Product-Wise Inventory Valuation"
          subtitle="Unit costs and total closing values comparing FIFO and WAC methods"
        >
          {filteredProducts.length === 0 ? (
            <EmptyState
              title="No matching inventory items"
              description="Adjust your search query or warehouse/category filters to inspect valuation lines."
              action={
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-xl border border-[#174d3b] px-4 py-2 text-xs font-semibold text-[#174d3b] hover:bg-[#edf5ef] dark:border-[#5cb88a] dark:text-[#5cb88a] dark:hover:bg-[#173329]"
                >
                  Clear filters
                </button>
              }
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                      <th className="px-5 py-3">Product / SKU</th>
                      <th className="px-4 py-3">Warehouse</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">FIFO Unit</th>
                      <th className="px-4 py-3 text-right">WAC Unit</th>
                      <th className="px-4 py-3 text-right">FIFO Value</th>
                      <th className="px-4 py-3 text-right">WAC Value</th>
                      <th className="px-4 py-3 text-right">Variance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                    {filteredProducts.map((item) => {
                      const diff = item.fifoValue - item.wacValue;
                      return (
                        <tr
                          key={item.id}
                          className="transition hover:bg-[#f7f8f5]/80 dark:hover:bg-[#192621]/60"
                        >
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                              {item.productName}
                            </p>
                            <p className="mt-0.5 text-xs text-[#697870] dark:text-[#91a59b]">
                              {item.sku} · {item.category} · Updated{" "}
                              {formatDateShort(item.lastReceivedDate)}
                            </p>
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusBadge variant="neutral">
                              {item.warehouseCode}
                            </StatusBadge>
                            <p className="mt-1 text-xs text-[#697870] dark:text-[#91a59b]">
                              {item.warehouseName}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums text-[#42554a] dark:text-[#b2c2ba]">
                            {formatNumber(item.quantityOnHand)}{" "}
                            <span className="text-[11px] text-[#78867f]">{item.unit}</span>
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums text-[#42554a] dark:text-[#b2c2ba]">
                            {formatBDTAuto(item.fifoUnitCost)}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums text-[#42554a] dark:text-[#b2c2ba]">
                            {formatBDTAuto(item.wacUnitCost)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#174d3b] dark:text-[#5cb88a]">
                            {formatBDT(item.fifoValue)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-medium tabular-nums text-[#17231f] dark:text-[#e8f0ec]">
                            {formatBDT(item.wacValue)}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <StatusBadge
                              variant={
                                diff > 0 ? "success" : diff < 0 ? "warning" : "neutral"
                              }
                            >
                              {diff > 0 ? "+" : ""}
                              {formatBDT(diff)}
                            </StatusBadge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[#e5eae5] bg-[#fbfcfa] text-sm font-semibold dark:border-[#24352e] dark:bg-[#192621]">
                      <td className="px-5 py-3" colSpan={2}>
                        Total ({filteredProducts.length} items)
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatNumber(totals.totalUnits)}
                      </td>
                      <td colSpan={2} />
                      <td className="px-4 py-3 text-right tabular-nums text-[#174d3b] dark:text-[#5cb88a]">
                        {formatBDT(totals.fifoTotal)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatBDT(totals.wacTotal)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {totals.variance > 0 ? "+" : ""}
                        {formatBDT(totals.variance)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26] md:hidden">
                {filteredProducts.map((item) => {
                  const diff = item.fifoValue - item.wacValue;
                  return (
                    <article key={item.id} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                            {item.productName}
                          </p>
                          <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                            {item.sku} · {item.warehouseName} ({formatNumber(item.quantityOnHand)} {item.unit})
                          </p>
                        </div>
                        <StatusBadge variant={diff >= 0 ? "success" : "warning"}>
                          {diff > 0 ? "+" : ""}
                          {formatBDT(diff)}
                        </StatusBadge>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-xl bg-[#edf5ef] p-2.5 dark:bg-[#173329]">
                          <span className="block text-[#436455] dark:text-[#9db0a7]">
                            FIFO ({formatBDTAuto(item.fifoUnitCost)}/u)
                          </span>
                          <span className="mt-0.5 block font-semibold tabular-nums text-[#174d3b] dark:text-[#72cfa0]">
                            {formatBDT(item.fifoValue)}
                          </span>
                        </div>
                        <div className="rounded-xl bg-[#f7f8f5] p-2.5 dark:bg-[#192621]">
                          <span className="block text-[#697870] dark:text-[#91a59b]">
                            WAC ({formatBDTAuto(item.wacUnitCost)}/u)
                          </span>
                          <span className="mt-0.5 block font-semibold tabular-nums text-[#17231f] dark:text-[#e8f0ec]">
                            {formatBDT(item.wacValue)}
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </PanelCard>
      ) : (
        <PanelCard
          title="Warehouse-Wise Valuation Summary"
          subtitle="Aggregated inventory balances grouped by active warehouse hub"
        >
          {warehouseSummaries.length === 0 ? (
            <EmptyState
              title="No warehouses match your filter"
              description="Clear active filters to review warehouse-level FIFO and WAC totals."
              action={
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-xl border border-[#174d3b] px-4 py-2 text-xs font-semibold text-[#174d3b] hover:bg-[#edf5ef] dark:border-[#5cb88a] dark:text-[#5cb88a]"
                >
                  Clear filters
                </button>
              }
            />
          ) : (
            <div className="grid gap-4 p-5 md:grid-cols-2">
              {warehouseSummaries.map((wh) => (
                <article
                  key={wh.warehouseId}
                  className="rounded-2xl border border-[#e5eae5] bg-[#fbfcfa] p-5 dark:border-[#24352e] dark:bg-[#192621]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                          {wh.warehouseName}
                        </span>
                        <StatusBadge variant="neutral">{wh.warehouseCode}</StatusBadge>
                      </div>
                      <p className="mt-1 text-xs text-[#697870] dark:text-[#91a59b]">
                        {wh.city} · {wh.skuCount} SKUs · {formatNumber(wh.totalUnits)} total units
                      </p>
                    </div>
                    <StatusBadge variant={wh.variance >= 0 ? "success" : "warning"}>
                      {wh.variance >= 0 ? "+" : ""}
                      {formatPercent(wh.variancePercent)}
                    </StatusBadge>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl border border-[#c8ddd2] bg-[#edf5ef] p-3 dark:border-[#284d3e] dark:bg-[#173329]">
                      <span className="block text-[#436455] dark:text-[#9db0a7]">FIFO</span>
                      <span className="mt-1 block text-sm font-semibold tabular-nums text-[#174d3b] dark:text-[#72cfa0]">
                        {formatBDT(wh.fifoValue)}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#e5eae5] bg-white p-3 dark:border-[#24352e] dark:bg-[#141f1b]">
                      <span className="block text-[#697870] dark:text-[#91a59b]">WAC</span>
                      <span className="mt-1 block text-sm font-semibold tabular-nums text-[#17231f] dark:text-[#e8f0ec]">
                        {formatBDT(wh.wacValue)}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#e5eae5] bg-white p-3 dark:border-[#24352e] dark:bg-[#141f1b]">
                      <span className="block text-[#697870] dark:text-[#91a59b]">Variance</span>
                      <span className="mt-1 block text-sm font-semibold tabular-nums text-[#17231f] dark:text-[#e8f0ec]">
                        {wh.variance > 0 ? "+" : ""}
                        {formatBDT(wh.variance)}
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </PanelCard>
      )}
    </div>
  );
}
