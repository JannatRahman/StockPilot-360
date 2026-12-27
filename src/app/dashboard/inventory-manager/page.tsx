"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Boxes,
  CalendarClock,
  ClipboardCheck,
  DollarSign,
  Package,
  Plus,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { InventoryLivePanel } from "@/components/dashboards/inventory-manager/InventoryLivePanel";
import { useInventory } from "@/components/dashboards/inventory-manager/InventoryContext";
import {
  PageHeader,
  StatusBadge,
  formatDate,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import { ChartCard } from "@/components/dashboards/super-admin/PlatformCharts";
import {
  CategoryPieChart,
  InventoryValueChart,
  MovementTrendsChart,
  StockHealthChart,
  VelocityChart,
  WarehouseDistributionChart,
} from "@/components/dashboards/inventory-manager/InventoryCharts";
import { INVENTORY_VALUATION_SERIES } from "@/data/inventory-manager/dashboard";
import {
  calculateDaysRemaining,
  calculateEligibleAvailableStock,
  calculateSuggestedReorderQty,
  calculateTotalInventoryValueCents,
  deriveBatchStatus,
  deriveStockStatus,
  formatCentsCompact,
} from "@/lib/inventory-manager/calculations";

export default function InventoryDashboardPage() {
  const {
    warehouses,
    categories,
    products,
    balances,
    movements,
    batches,
    adjustments,
    costingMethod,
  } = useInventory();

  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [dateRange, setDateRange] = useState<"3m" | "6m">("6m");

  const filteredBalances = useMemo(
    () =>
      warehouseFilter === "all"
        ? balances
        : balances.filter((b) => b.warehouseId === warehouseFilter),
    [balances, warehouseFilter]
  );

  const filteredMovements = useMemo(() => {
    const cutoff = dateRange === "3m" ? "2026-10-01" : "2026-07-01";
    return movements.filter(
      (m) =>
        m.date >= cutoff &&
        (warehouseFilter === "all" || m.warehouseId === warehouseFilter)
    );
  }, [movements, warehouseFilter, dateRange]);

  const activeProducts = useMemo(
    () => products.filter((p) => p.status === "Active"),
    [products]
  );

  const totalOnHandUnits = useMemo(
    () => filteredBalances.reduce((sum, b) => sum + b.onHandQty, 0),
    [filteredBalances]
  );

  const totalInventoryValueCents = useMemo(
    () => calculateTotalInventoryValueCents(filteredBalances, products),
    [filteredBalances, products]
  );

  const balanceStatuses = useMemo(() => {
    const productMap = new Map(products.map((p) => [p.id, p]));
    return filteredBalances
      .map((b) => {
        const prod = productMap.get(b.productId);
        if (!prod) return null;
        const eligible = calculateEligibleAvailableStock(b);
        const status = deriveStockStatus(
          b,
          prod.minStockLevel,
          prod.maxStockLevel
        );
        return { balance: b, product: prod, eligible, status };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [filteredBalances, products]);

  const lowStockRows = useMemo(
    () =>
      balanceStatuses.filter(
        (r) => r.status === "Low Stock" || r.status === "Out of Stock"
      ),
    [balanceStatuses]
  );

  const outOfStockCount = useMemo(
    () => balanceStatuses.filter((r) => r.status === "Out of Stock").length,
    [balanceStatuses]
  );

  const pendingAdjustments = useMemo(
    () =>
      adjustments.filter(
        (a) =>
          a.status === "Pending" &&
          (warehouseFilter === "all" || a.warehouseId === warehouseFilter)
      ),
    [adjustments, warehouseFilter]
  );

  const nearExpiryBatches = useMemo(() => {
    return batches
      .filter(
        (b) => warehouseFilter === "all" || b.warehouseId === warehouseFilter
      )
      .map((b) => {
        const days = calculateDaysRemaining(b.expiryDate);
        return { batch: b, days, status: deriveBatchStatus(days) };
      })
      .filter((x) => x.status === "Near Expiry" || x.status === "Expired")
      .sort((a, b) => a.days - b.days);
  }, [batches, warehouseFilter]);

  const valuationSeries = useMemo(() => {
    const slice =
      dateRange === "3m"
        ? INVENTORY_VALUATION_SERIES.slice(-3)
        : INVENTORY_VALUATION_SERIES;
    return slice.map((pt) => ({
      period: pt.period,
      valueDollars: Math.round(pt.valueCents / 100),
      incomingMovements: pt.incomingMovements,
      outgoingMovements: pt.outgoingMovements,
    }));
  }, [dateRange]);

  const warehouseDistData = useMemo(
    () =>
      warehouses.map((w) => {
        const whBalances = balances.filter((b) => b.warehouseId === w.id);
        return {
          name: w.code,
          units: whBalances.reduce((s, b) => s + b.onHandQty, 0),
          valueDollars: Math.round(
            calculateTotalInventoryValueCents(whBalances, products) / 100
          ),
        };
      }),
    [warehouses, balances, products]
  );

  const categoryPieData = useMemo(() => {
    const parents = categories.filter(
      (c) => c.parentId === null && c.status === "Active"
    );
    return parents.map((c) => ({
      name: c.name,
      value: activeProducts.filter((p) => p.categoryId === c.id).length,
    }));
  }, [categories, activeProducts]);

  const stockHealthData = useMemo(
    () => [
      {
        status: "In Stock",
        count: balanceStatuses.filter((r) => r.status === "In Stock").length,
        fill: "#10B981",
      },
      {
        status: "Low Stock",
        count: balanceStatuses.filter((r) => r.status === "Low Stock").length,
        fill: "#F59E0B",
      },
      {
        status: "Out of Stock",
        count: outOfStockCount,
        fill: "#F43F5E",
      },
      {
        status: "Overstocked",
        count: balanceStatuses.filter((r) => r.status === "Overstocked").length,
        fill: "#3C2A21",
      },
    ],
    [balanceStatuses, outOfStockCount]
  );

  const velocityData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of filteredMovements) {
      counts.set(m.productId, (counts.get(m.productId) ?? 0) + 1);
    }
    let fast = 0;
    let slow = 0;
    let dead = 0;
    for (const p of activeProducts) {
      const c = counts.get(p.id) ?? 0;
      if (c >= 2) fast += 1;
      else if (c === 1) slow += 1;
      else dead += 1;
    }
    return [
      { label: "Fast-Moving (2+)", count: fast, fill: "#1A120B" },
      { label: "Slow-Moving (1)", count: slow, fill: "#3C2A21" },
      { label: "Dead Stock (0)", count: dead, fill: "#94A3B8" },
    ];
  }, [activeProducts, filteredMovements]);

  const recentlyUpdatedProducts = useMemo(
    () =>
      [...products]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 5),
    [products]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Dashboard"
        description="Monitor products, stock levels, inventory value, and stock movements."
        actions={
          <div className="flex flex-wrap items-center gap-2">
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
            <button
              type="button"
              onClick={() => {
                setWarehouseFilter("all");
                setDateRange("6m");
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D5CEA3] bg-white px-2.5 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        }
      />

      <InventoryLivePanel />

      {/* Quick Actions */}
      <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#1A120B]">Quick Actions</h2>
            <p className="text-xs text-slate-500">
              Jump directly to catalog, stock balances, or discrepancy requests.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/inventory-manager/products"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-3 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Product
            </Link>
            <Link
              href="/dashboard/inventory-manager/stock"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#D5CEA3]/50"
            >
              <Boxes className="h-3.5 w-3.5 text-[#3C2A21]" />
              View Stock
            </Link>
            <Link
              href="/dashboard/inventory-manager/adjustments"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#D5CEA3]/50"
            >
              <ClipboardCheck className="h-3.5 w-3.5 text-[#3C2A21]" />
              Request Adjustment
            </Link>
          </div>
        </div>
      </section>

      {/* 8 Clickable KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/dashboard/inventory-manager/products" className="block">
          <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs transition-shadow hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Total Products
                </p>
                <p className="mt-2 text-2xl font-bold text-[#1A120B]">
                  {activeProducts.length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#D5CEA3]/60 text-[#3C2A21]">
                <Package className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">Active catalog SKUs</p>
          </div>
        </Link>

        <Link href="/dashboard/inventory-manager/stock" className="block">
          <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs transition-shadow hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Total Stock Units
                </p>
                <p className="mt-2 text-2xl font-bold text-[#1A120B]">
                  {formatNumber(totalOnHandUnits)}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#D5CEA3]/60 text-[#3C2A21]">
                <Boxes className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Combined on-hand across selected warehouses
            </p>
          </div>
        </Link>

        <Link href="/dashboard/inventory-manager/reports" className="block">
          <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs transition-shadow hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Total Inventory Value
                </p>
                <p className="mt-2 text-2xl font-bold text-[#1A120B]">
                  {formatCentsCompact(totalInventoryValueCents)}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#D5CEA3]/60 text-[#3C2A21]">
                <DollarSign className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">{costingMethod}</p>
          </div>
        </Link>

        <Link href="/dashboard/inventory-manager/stock?status=Low+Stock" className="block">
          <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs transition-shadow hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Low Stock Items
                </p>
                <p className="mt-2 text-2xl font-bold text-amber-600">
                  {lowStockRows.filter((r) => r.status === "Low Stock").length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Eligible available &lt; min threshold
            </p>
          </div>
        </Link>

        <Link href="/dashboard/inventory-manager/stock?status=Out+of+Stock" className="block">
          <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs transition-shadow hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Out of Stock
                </p>
                <p className="mt-2 text-2xl font-bold text-rose-600">
                  {outOfStockCount}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                <XCircle className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Zero eligible available units
            </p>
          </div>
        </Link>

        <Link href="/dashboard/inventory-manager/adjustments" className="block">
          <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs transition-shadow hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Pending Adjustments
                </p>
                <p className="mt-2 text-2xl font-bold text-[#1A120B]">
                  {pendingAdjustments.length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#D5CEA3]/60 text-[#3C2A21]">
                <ClipboardCheck className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">Awaiting review</p>
          </div>
        </Link>

        <Link href="/dashboard/inventory-manager/stock?tab=batches" className="block">
          <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs transition-shadow hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Expiring / Expired Batches
                </p>
                <p className="mt-2 text-2xl font-bold text-amber-700">
                  {nearExpiryBatches.length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <CalendarClock className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">Within 30 days or past</p>
          </div>
        </Link>

        <Link href="/dashboard/inventory-manager/stock?tab=movements" className="block">
          <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs transition-shadow hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Stock Movements
                </p>
                <p className="mt-2 text-2xl font-bold text-[#1A120B]">
                  {filteredMovements.length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#D5CEA3]/60 text-[#3C2A21]">
                <Activity className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">In selected period</p>
          </div>
        </Link>
      </section>

      {/* 6 Recharts Charts */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Inventory Value Over Time" subtitle="Monthly valuation (demo series)">
          <InventoryValueChart data={valuationSeries} />
        </ChartCard>
        <ChartCard title="Stock Distribution by Warehouse" subtitle="On-hand units per facility">
          <WarehouseDistributionChart data={warehouseDistData} />
        </ChartCard>
        <ChartCard title="Products by Category" subtitle="Active catalog breakdown">
          <CategoryPieChart data={categoryPieData} />
        </ChartCard>
        <ChartCard title="Stock Movement Trends" subtitle="Incoming vs outgoing transactions">
          <MovementTrendsChart data={valuationSeries} />
        </ChartCard>
        <ChartCard title="Low Stock vs Healthy Stock" subtitle="Balance status distribution">
          <StockHealthChart data={stockHealthData} />
        </ChartCard>
        <ChartCard title="Fast-Moving vs Slow-Moving Products" subtitle="Based on movements in selected period">
          <VelocityChart data={velocityData} />
        </ChartCard>
      </section>

      {/* Low Stock Products + Near-Expiry Products */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#D5CEA3] px-5 py-4">
            <h2 className="text-sm font-semibold text-[#1A120B]">
              Low Stock & Out-of-Stock Products
            </h2>
            <Link
              href="/dashboard/inventory-manager/stock"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#3C2A21] hover:underline"
            >
              Stock Management <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-3 py-3 font-medium">Warehouse</th>
                  <th className="px-3 py-3 font-medium">Eligible</th>
                  <th className="px-3 py-3 font-medium">Min</th>
                  <th className="px-3 py-3 font-medium">Reorder</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {lowStockRows.slice(0, 5).map((r) => {
                  const wh = warehouses.find((w) => w.id === r.balance.warehouseId);
                  const reorder = calculateSuggestedReorderQty(
                    r.eligible,
                    r.product.maxStockLevel
                  );
                  return (
                    <tr key={r.balance.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#1A120B]">
                          {r.product.name}
                        </p>
                        <p className="text-[11px] text-slate-500">{r.product.sku}</p>
                      </td>
                      <td className="px-3 py-3 text-slate-600">{wh?.code}</td>
                      <td className="px-3 py-3 font-semibold text-[#1A120B]">
                        {r.eligible}
                      </td>
                      <td className="px-3 py-3 text-slate-500">
                        {r.product.minStockLevel}
                      </td>
                      <td className="px-3 py-3 font-medium text-[#3C2A21]">
                        +{reorder}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={r.status === "Out of Stock" ? "suspended" : "warning"}
                          label={r.status}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#D5CEA3] px-5 py-4">
            <h2 className="text-sm font-semibold text-[#1A120B]">
              Near-Expiry & Expired Batches
            </h2>
            <Link
              href="/dashboard/inventory-manager/stock?tab=batches"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#3C2A21] hover:underline"
            >
              View Batches <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Product / Batch</th>
                  <th className="px-3 py-3 font-medium">Warehouse</th>
                  <th className="px-3 py-3 font-medium">Qty</th>
                  <th className="px-3 py-3 font-medium">Expiry</th>
                  <th className="px-4 py-3 font-medium">Days Left</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {nearExpiryBatches.slice(0, 5).map(({ batch, days, status }) => {
                  const prod = products.find((p) => p.id === batch.productId);
                  const wh = warehouses.find((w) => w.id === batch.warehouseId);
                  return (
                    <tr key={batch.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#1A120B]">
                          {prod?.name}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {batch.batchNumber}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-slate-600">{wh?.code}</td>
                      <td className="px-3 py-3 font-medium text-[#1A120B]">
                        {batch.quantity}
                      </td>
                      <td className="px-3 py-3 text-slate-500">
                        {formatDate(batch.expiryDate)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={status === "Expired" ? "suspended" : "warning"}
                          label={days < 0 ? `${Math.abs(days)}d ago` : `${days}d`}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Recent Stock Movements + Pending Adjustments + Recently Updated Products */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#D5CEA3] px-5 py-4">
            <h2 className="text-sm font-semibold text-[#1A120B]">
              Recent Stock Movements (Read-Only)
            </h2>
            <Link
              href="/dashboard/inventory-manager/stock?tab=movements"
              className="text-xs font-medium text-[#3C2A21] hover:underline"
            >
              All Movements
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-3 py-3 font-medium">Warehouse</th>
                  <th className="px-3 py-3 font-medium">Type</th>
                  <th className="px-3 py-3 font-medium">Qty</th>
                  <th className="px-4 py-3 font-medium">Reference / Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {filteredMovements.slice(0, 5).map((m) => {
                  const prod = products.find((p) => p.id === m.productId);
                  const wh = warehouses.find((w) => w.id === m.warehouseId);
                  return (
                    <tr key={m.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3 font-medium text-[#1A120B]">
                        {prod?.name}
                      </td>
                      <td className="px-3 py-3 text-slate-600">{wh?.code}</td>
                      <td className="px-3 py-3 text-slate-700">
                        {m.movementType}
                      </td>
                      <td
                        className={`px-3 py-3 font-semibold ${
                          m.quantity >= 0 ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {m.reference} • {formatDate(m.date)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Pending Adjustments
              </h2>
              <Link
                href="/dashboard/inventory-manager/adjustments"
                className="text-xs font-medium text-[#3C2A21] hover:underline"
              >
                View all
              </Link>
            </div>
            <div className="space-y-2">
              {pendingAdjustments.slice(0, 3).map((adj) => {
                const prod = products.find((p) => p.id === adj.productId);
                return (
                  <div
                    key={adj.id}
                    className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] p-2.5 text-xs"
                  >
                    <div className="flex justify-between font-semibold text-[#1A120B]">
                      <span>{adj.id}</span>
                      <span
                        className={
                          adj.difference >= 0 ? "text-emerald-600" : "text-rose-600"
                        }
                      >
                        {adj.difference > 0
                          ? `+${adj.difference}`
                          : adj.difference}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-slate-600">
                      {prod?.name} • {adj.reason}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Recently Updated Products
              </h2>
              <Link
                href="/dashboard/inventory-manager/products"
                className="text-xs font-medium text-[#3C2A21] hover:underline"
              >
                Catalog
              </Link>
            </div>
            <div className="space-y-2">
              {recentlyUpdatedProducts.slice(0, 3).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="truncate font-medium text-[#1A120B]">
                    {p.name}
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-500">
                    {formatDate(p.updatedAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
