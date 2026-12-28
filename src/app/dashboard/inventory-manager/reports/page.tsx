"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  CalendarClock,
  CheckCircle2,
  DollarSign,
  Download,
  Package,
  X,
  XCircle,
} from "lucide-react";
import { useInventory } from "@/components/dashboards/inventory-manager/InventoryContext";
import {
  KpiCard,
  PageHeader,
  StatusBadge,
  formatDate,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import { ChartCard } from "@/components/dashboards/super-admin/PlatformCharts";
import {
  CategoryPieChart,
  MovementTrendsChart,
  WarehouseDistributionChart,
} from "@/components/dashboards/inventory-manager/InventoryCharts";
import { INVENTORY_VALUATION_SERIES } from "@/data/inventory-manager/dashboard";
import {
  calculateDaysRemaining,
  calculateEligibleAvailableStock,
  calculateStockAgeDays,
  calculateTotalInventoryValueCents,
  deriveBatchStatus,
  deriveStockStatus,
  exportToCsv,
  formatCents,
  formatCentsCompact,
} from "@/lib/inventory-manager/calculations";
import type { CostingMethod } from "@/types/inventory-manager";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

type ReportTab =
  | "summary"
  | "valuation"
  | "warehouse"
  | "product"
  | "movements"
  | "low-stock"
  | "expiry"
  | "aging"
  | "velocity";

export default function InventoryReportsPage() {
  const org = useOrganization();
  const liveBalances = useLiveApiQuery<{ total: number; items: Array<{ productId: string; productName: string; productSku: string; productStatus: string; warehouseId: string; warehouseName: string; warehouseCode: string; quantity: string; updatedAt: string }> }>(
    org.organizationId
      ? `/api/v1/inventory?organizationId=${encodeURIComponent(org.organizationId)}&page=1&pageSize=8`
      : null,
  );
  const {
    warehouses,
    categories,
    products,
    balances,
    movements,
    batches,
    costingMethod,
    setCostingMethod,
  } = useInventory();

  const [tab, setTab] = useState<ReportTab>("summary");
  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateRange, setDateRange] = useState<"3m" | "6m">("6m");
  const [feedback, setFeedback] = useState<string | null>(null);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const scopedBalances = useMemo(() => {
    return balances.filter((b) => {
      const prod = productMap.get(b.productId);
      const matchesWh =
        warehouseFilter === "all" || b.warehouseId === warehouseFilter;
      const matchesCat =
        categoryFilter === "all" || prod?.categoryId === categoryFilter;
      return matchesWh && matchesCat;
    });
  }, [balances, productMap, warehouseFilter, categoryFilter]);

  const summary = useMemo(() => {
    const totalOnHand = scopedBalances.reduce((s, b) => s + b.onHandQty, 0);
    const totalEligible = scopedBalances.reduce(
      (s, b) => s + calculateEligibleAvailableStock(b),
      0
    );
    const totalValueCents = calculateTotalInventoryValueCents(
      scopedBalances,
      products
    );
    let lowStockCount = 0;
    let outOfStockCount = 0;
    for (const b of scopedBalances) {
      const prod = productMap.get(b.productId);
      if (!prod) continue;
      const status = deriveStockStatus(b, prod.minStockLevel, prod.maxStockLevel);
      if (status === "Low Stock") lowStockCount += 1;
      if (status === "Out of Stock") outOfStockCount += 1;
    }
    const batchStats = batches.filter(
      (b) => warehouseFilter === "all" || b.warehouseId === warehouseFilter
    );
    const expiredBatches = batchStats.filter(
      (b) => deriveBatchStatus(calculateDaysRemaining(b.expiryDate)) === "Expired"
    ).length;
    const nearExpiryBatches = batchStats.filter(
      (b) =>
        deriveBatchStatus(calculateDaysRemaining(b.expiryDate)) === "Near Expiry"
    ).length;

    return {
      totalProducts: products.filter(
        (p) =>
          p.status === "Active" &&
          (categoryFilter === "all" || p.categoryId === categoryFilter)
      ).length,
      totalOnHand,
      totalEligible,
      totalValueCents,
      lowStockCount,
      outOfStockCount,
      expiredBatches,
      nearExpiryBatches,
    };
  }, [scopedBalances, products, productMap, batches, warehouseFilter, categoryFilter]);

  const warehouseData = useMemo(
    () =>
      warehouses.map((w) => {
        const whBal = scopedBalances.filter((b) => b.warehouseId === w.id);
        return {
          name: w.name,
          code: w.code,
          units: whBal.reduce((s, b) => s + b.onHandQty, 0),
          valueDollars: Math.round(
            calculateTotalInventoryValueCents(whBal, products) / 100
          ),
        };
      }),
    [warehouses, scopedBalances, products]
  );

  const categoryValueData = useMemo(() => {
    return categories
      .filter((c) => c.parentId === null && c.status === "Active")
      .map((c) => {
        const catBal = scopedBalances.filter(
          (b) => productMap.get(b.productId)?.categoryId === c.id
        );
        return {
          name: c.name,
          value: Math.round(
            calculateTotalInventoryValueCents(catBal, products) / 100
          ),
        };
      })
      .filter((x) => x.value > 0);
  }, [categories, scopedBalances, productMap, products]);

  const movementSeries = useMemo(() => {
    const slice =
      dateRange === "3m"
        ? INVENTORY_VALUATION_SERIES.slice(-3)
        : INVENTORY_VALUATION_SERIES;
    return slice.map((p) => ({
      period: p.period,
      incomingMovements: p.incomingMovements,
      outgoingMovements: p.outgoingMovements,
    }));
  }, [dateRange]);

  const agingBuckets = useMemo(() => {
    const b0 = scopedBalances.filter(
      (b) => calculateStockAgeDays(b.lastStockedAt) <= 30
    ).length;
    const b31 = scopedBalances.filter((b) => {
      const d = calculateStockAgeDays(b.lastStockedAt);
      return d > 30 && d <= 90;
    }).length;
    const b91 = scopedBalances.filter(
      (b) => calculateStockAgeDays(b.lastStockedAt) > 90
    ).length;
    return [
      { range: "0–30 Days", count: b0 },
      { range: "31–90 Days", count: b31 },
      { range: "90+ Days", count: b91 },
    ];
  }, [scopedBalances]);

  const handleExport = () => {
    exportToCsv(
      `stockpilot-inventory-report-${tab}.csv`,
      ["Product", "SKU", "Warehouse", "On-Hand", "Eligible Avail.", "Unit Cost", "Valuation"],
      scopedBalances.map((b) => {
        const prod = productMap.get(b.productId);
        const wh = warehouses.find((w) => w.id === b.warehouseId);
        const eligible = calculateEligibleAvailableStock(b);
        const valCents = b.onHandQty * (prod?.costPriceCents ?? 0);
        return [
          prod?.name ?? "",
          prod?.sku ?? "",
          wh?.name ?? "",
          b.onHandQty,
          eligible,
          ((prod?.costPriceCents ?? 0) / 100).toFixed(2),
          (valCents / 100).toFixed(2),
        ];
      })
    );
    setFeedback(`Exported "${tab}" report using active filters to CSV.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Reports"
        description="Analyze inventory valuation, warehouse stock distribution, aging, and movement health."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select costing method"
              value={costingMethod}
              onChange={(e) => setCostingMethod(e.target.value as CostingMethod)}
              className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs font-medium text-[#1A120B]"
            >
              <option value="Weighted Average Cost (WAC)">WAC Costing</option>
              <option value="FIFO">FIFO Costing</option>
            </select>
            <select
              aria-label="Filter by date range"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as "3m" | "6m")}
              className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs font-medium text-[#1A120B]"
            >
              <option value="6m">Last 6 Months</option>
              <option value="3m">Last 3 Months</option>
            </select>
            <select
              aria-label="Filter by warehouse"
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs font-medium text-[#1A120B]"
            >
              <option value="all">All Warehouses</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs font-medium text-[#1A120B]"
            >
              <option value="all">All Categories</option>
              {categories
                .filter((c) => c.parentId === null)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        }
      />

      {feedback ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* 8 Summary Metrics */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <KpiCard title="Total Products" value={summary.totalProducts} icon={Package} />
        <KpiCard title="Total On-Hand" value={formatNumber(summary.totalOnHand)} icon={Boxes} />
        <KpiCard
          title="Eligible Available"
          value={formatNumber(summary.totalEligible)}
          icon={Boxes}
        />
        <KpiCard
          title="Inventory Value"
          value={formatCentsCompact(summary.totalValueCents)}
          icon={DollarSign}
          subtitle={costingMethod}
        />
        <KpiCard title="Low Stock" value={summary.lowStockCount} icon={AlertTriangle} />
        <KpiCard title="Out of Stock" value={summary.outOfStockCount} icon={XCircle} />
        <KpiCard
          title="Near-Expiry Batches"
          value={summary.nearExpiryBatches}
          icon={CalendarClock}
        />
        <KpiCard
          title="Expired Batches"
          value={summary.expiredBatches}
          icon={CalendarClock}
        />
      </section>

      <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#1A120B]">Live Inventory Balances</h2>
          <span className="text-xs text-slate-500">{liveBalances.data?.total ?? 0} total balances</span>
        </div>
        <LiveDataStatusStrip
          label="Inventory balances"
          loading={org.loading || liveBalances.loading}
          error={org.error || liveBalances.error}
          empty={!org.loading && !liveBalances.loading && !org.error && !liveBalances.error && (liveBalances.data?.total ?? 0) === 0}
          organizationName={org.organization?.name}
          onRefresh={() => { org.refetch(); liveBalances.refetch(); }}
          emptyMessage="No live inventory balances found for this organization."
        />
        {!org.loading && !liveBalances.loading && !org.error && !liveBalances.error && liveBalances.data?.items.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr><th className="px-3 py-2">Product</th><th className="px-3 py-2">Warehouse</th><th className="px-3 py-2">Quantity</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Updated</th></tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {liveBalances.data.items.map((balance) => (
                  <tr key={`${balance.productId}:${balance.warehouseId}`}>
                    <td className="px-3 py-2"><span className="font-medium">{balance.productName}</span><span className="ml-2 font-mono text-slate-500">{balance.productSku}</span></td>
                    <td className="px-3 py-2">{balance.warehouseName} ({balance.warehouseCode})</td>
                    <td className="px-3 py-2">{balance.quantity}</td>
                    <td className="px-3 py-2">{balance.productStatus}</td>
                    <td className="px-3 py-2">{new Date(balance.updatedAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#D5CEA3] pb-3">
        {(
          [
            { id: "summary", label: "Inventory Summary" },
            { id: "valuation", label: "Stock Valuation" },
            { id: "warehouse", label: "Warehouse Stock" },
            { id: "product", label: "Product Stock" },
            { id: "movements", label: "Stock Movement" },
            { id: "low-stock", label: "Low Stock" },
            { id: "expiry", label: "Expiry" },
            { id: "aging", label: "Stock Aging" },
            { id: "velocity", label: "Fast/Slow-Moving" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === t.id
                ? "bg-[#1A120B] text-white"
                : "border border-[#D5CEA3] bg-white text-[#1A120B] hover:bg-[#FAF8F2]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Charts */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard title="Warehouse Stock Units" subtitle="Filtered on-hand units">
          <WarehouseDistributionChart data={warehouseData} />
        </ChartCard>
        <ChartCard title="Inventory Value by Category ($)" subtitle={costingMethod}>
          <CategoryPieChart data={categoryValueData} />
        </ChartCard>
        <ChartCard title="Stock Movement Trends" subtitle="Incoming vs outgoing">
          <MovementTrendsChart data={movementSeries} />
        </ChartCard>
      </section>

      {/* Active Report Table */}
      <section className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
        {tab === "velocity" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-3 py-3 font-medium">SKU</th>
                  <th className="px-3 py-3 font-medium">Movements</th>
                  <th className="px-4 py-3 font-medium">Classification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {products
                  .filter((p) => p.status === "Active")
                  .map((p) => {
                    const count = movements.filter(
                      (m) => m.productId === p.id
                    ).length;
                    const tier =
                      count >= 2
                        ? "Fast-Moving"
                        : count === 1
                        ? "Slow-Moving"
                        : "Dead Stock";
                    return (
                      <tr key={p.id} className="hover:bg-[#FAF8F2]">
                        <td className="px-4 py-3 font-semibold text-[#1A120B]">
                          {p.name}
                        </td>
                        <td className="px-3 py-3 font-mono text-slate-500">
                          {p.sku}
                        </td>
                        <td className="px-3 py-3 font-medium text-[#1A120B]">
                          {count}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            status={
                              tier === "Fast-Moving"
                                ? "active"
                                : tier === "Slow-Moving"
                                ? "trial"
                                : "suspended"
                            }
                            label={tier}
                          />
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        ) : tab === "product" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-3 py-3 font-medium">SKU</th>
                  <th className="px-3 py-3 font-medium">Total On-Hand</th>
                  <th className="px-3 py-3 font-medium">Total Eligible</th>
                  <th className="px-4 py-3 font-medium">Total Valuation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {products
                  .filter(
                    (p) =>
                      categoryFilter === "all" || p.categoryId === categoryFilter
                  )
                  .map((p) => {
                    const pBal = scopedBalances.filter(
                      (b) => b.productId === p.id
                    );
                    const onHand = pBal.reduce((s, b) => s + b.onHandQty, 0);
                    const eligible = pBal.reduce(
                      (s, b) => s + calculateEligibleAvailableStock(b),
                      0
                    );
                    return (
                      <tr key={p.id} className="hover:bg-[#FAF8F2]">
                        <td className="px-4 py-3 font-semibold text-[#1A120B]">
                          {p.name}
                        </td>
                        <td className="px-3 py-3 font-mono text-slate-500">
                          {p.sku}
                        </td>
                        <td className="px-3 py-3">{onHand}</td>
                        <td className="px-3 py-3 font-medium text-[#1A120B]">
                          {eligible}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#1A120B]">
                          {formatCents(onHand * p.costPriceCents)}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        ) : tab === "aging" ? (
          <div className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-[#1A120B]">
              Stock Aging Distribution
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {agingBuckets.map((b) => (
                <div
                  key={b.range}
                  className="rounded-xl border border-[#D5CEA3] bg-[#FAF8F2] p-4 text-xs"
                >
                  <p className="text-slate-500">{b.range}</p>
                  <p className="mt-1 text-2xl font-bold text-[#1A120B]">
                    {b.count}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    warehouse balance records
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : tab === "expiry" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Batch</th>
                  <th className="px-3 py-3 font-medium">Product</th>
                  <th className="px-3 py-3 font-medium">Qty</th>
                  <th className="px-3 py-3 font-medium">Expiry</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {batches.map((b) => {
                  const prod = productMap.get(b.productId);
                  const days = calculateDaysRemaining(b.expiryDate);
                  const status = deriveBatchStatus(days);
                  return (
                    <tr key={b.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3 font-mono font-semibold text-[#1A120B]">
                        {b.batchNumber}
                      </td>
                      <td className="px-3 py-3 font-medium text-[#1A120B]">
                        {prod?.name}
                      </td>
                      <td className="px-3 py-3">{b.quantity}</td>
                      <td className="px-3 py-3 text-slate-500">
                        {formatDate(b.expiryDate)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={
                            status === "Active"
                              ? "active"
                              : status === "Near Expiry"
                              ? "warning"
                              : "suspended"
                          }
                          label={status}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : tab === "movements" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-3 py-3 font-medium">Product</th>
                  <th className="px-3 py-3 font-medium">Type</th>
                  <th className="px-3 py-3 font-medium">Qty</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {movements.slice(0, 12).map((m) => (
                  <tr key={m.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-4 py-3 font-mono font-medium text-[#1A120B]">
                      {m.id}
                    </td>
                    <td className="px-3 py-3 font-medium text-[#1A120B]">
                      {productMap.get(m.productId)?.name}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{m.movementType}</td>
                    <td
                      className={`px-3 py-3 font-semibold ${
                        m.quantity >= 0 ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatDate(m.date)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-3 py-3 font-medium">Warehouse</th>
                  <th className="px-3 py-3 font-medium">On-Hand</th>
                  <th className="px-3 py-3 font-medium">Eligible Avail.</th>
                  <th className="px-3 py-3 font-medium">Unit Cost</th>
                  <th className="px-4 py-3 font-medium">Valuation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {scopedBalances
                  .filter((b) => {
                    if (tab !== "low-stock") return true;
                    const prod = productMap.get(b.productId);
                    if (!prod) return false;
                    const st = deriveStockStatus(
                      b,
                      prod.minStockLevel,
                      prod.maxStockLevel
                    );
                    return st === "Low Stock" || st === "Out of Stock";
                  })
                  .slice(0, 15)
                  .map((b) => {
                    const prod = productMap.get(b.productId);
                    const wh = warehouses.find((w) => w.id === b.warehouseId);
                    const valCents = b.onHandQty * (prod?.costPriceCents ?? 0);
                    return (
                      <tr key={b.id} className="hover:bg-[#FAF8F2]">
                        <td className="px-4 py-3 font-semibold text-[#1A120B]">
                          {prod?.name}
                        </td>
                        <td className="px-3 py-3 text-slate-600">{wh?.name}</td>
                        <td className="px-3 py-3">{b.onHandQty}</td>
                        <td className="px-3 py-3 font-medium text-[#1A120B]">
                          {calculateEligibleAvailableStock(b)}
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {formatCents(prod?.costPriceCents ?? 0)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#1A120B]">
                          {formatCents(valCents)}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
