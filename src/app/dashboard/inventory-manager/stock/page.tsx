"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Boxes,
  CalendarClock,
  Eye,
  Lock,
  Package,
  RotateCcw,
  Search,
  ShieldAlert,
  Truck,
  XCircle,
} from "lucide-react";
import { useInventory } from "@/components/dashboards/inventory-manager/InventoryContext";
import { ProductDetailsModal } from "@/components/dashboards/inventory-manager/ProductDetailsModal";
import { InventoryBalanceLiveSummary } from "@/components/dashboards/inventory-manager/InventoryLivePanel";
import {
  EmptyState,
  KpiCard,
  PageHeader,
  PaginationControls,
  StatusBadge,
  formatDate,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import {
  calculateDaysRemaining,
  calculateEligibleAvailableStock,
  calculateStockAgeDays,
  calculateSuggestedReorderQty,
  deriveBatchStatus,
  deriveStockStatus,
} from "@/lib/inventory-manager/calculations";
import type { Product } from "@/types/inventory-manager";

type StockTab = "balances" | "movements" | "batches" | "intelligence";

const PAGE_SIZE = 8;

function InventoryStockContent() {
  const searchParams = useSearchParams();
  const { warehouses, categories, products, balances, movements, batches } =
    useInventory();

  const initialTab = searchParams.get("tab");
  const validTab: StockTab =
    initialTab === "movements" ||
    initialTab === "batches" ||
    initialTab === "intelligence"
      ? initialTab
      : "balances";
  const initialStatus = searchParams.get("status") ?? "all";

  const [tab, setTab] = useState<StockTab>(validTab);
  const [search, setSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [movementTypeFilter, setMovementTypeFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const enrichedBalances = useMemo(() => {
    return balances
      .map((b) => {
        const prod = productMap.get(b.productId);
        if (!prod) return null;
        const eligible = calculateEligibleAvailableStock(b);
        const status = deriveStockStatus(
          b,
          prod.minStockLevel,
          prod.maxStockLevel
        );
        const reorderQty = calculateSuggestedReorderQty(
          eligible,
          prod.maxStockLevel
        );
        const ageDays = calculateStockAgeDays(b.lastStockedAt);
        return { balance: b, product: prod, eligible, status, reorderQty, ageDays };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [balances, productMap]);

  const overview = useMemo(() => {
    const scoped =
      warehouseFilter === "all"
        ? balances
        : balances.filter((b) => b.warehouseId === warehouseFilter);
    return {
      onHand: scoped.reduce((s, b) => s + b.onHandQty, 0),
      reserved: scoped.reduce((s, b) => s + b.reservedQty, 0),
      eligible: scoped.reduce(
        (s, b) => s + calculateEligibleAvailableStock(b),
        0
      ),
      damaged: scoped.reduce((s, b) => s + b.damagedQty, 0),
      quarantined: scoped.reduce((s, b) => s + b.quarantinedQty, 0),
      expired: scoped.reduce((s, b) => s + b.expiredQty, 0),
      inTransit: scoped.reduce((s, b) => s + b.inTransitQty, 0),
    };
  }, [balances, warehouseFilter]);

  const filteredBalances = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedBalances.filter((row) => {
      const matchesSearch =
        !q ||
        row.product.name.toLowerCase().includes(q) ||
        row.product.sku.toLowerCase().includes(q);
      const matchesWh =
        warehouseFilter === "all" || row.balance.warehouseId === warehouseFilter;
      const matchesCat =
        categoryFilter === "all" || row.product.categoryId === categoryFilter;
      const matchesStatus =
        statusFilter === "all" || row.status === statusFilter;
      return matchesSearch && matchesWh && matchesCat && matchesStatus;
    });
  }, [enrichedBalances, search, warehouseFilter, categoryFilter, statusFilter]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      const prod = productMap.get(m.productId);
      const matchesSearch =
        !q ||
        (prod?.name.toLowerCase().includes(q) ?? false) ||
        (prod?.sku.toLowerCase().includes(q) ?? false) ||
        m.reference.toLowerCase().includes(q);
      const matchesWh =
        warehouseFilter === "all" || m.warehouseId === warehouseFilter;
      const matchesType =
        movementTypeFilter === "all" || m.movementType === movementTypeFilter;
      return matchesSearch && matchesWh && matchesType;
    });
  }, [movements, productMap, search, warehouseFilter, movementTypeFilter]);

  const enrichedBatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return batches
      .map((b) => {
        const prod = productMap.get(b.productId);
        const days = calculateDaysRemaining(b.expiryDate);
        const status = deriveBatchStatus(days);
        return { batch: b, product: prod, days, status };
      })
      .filter((row) => {
        const matchesSearch =
          !q ||
          row.batch.batchNumber.toLowerCase().includes(q) ||
          (row.product?.name.toLowerCase().includes(q) ?? false);
        const matchesWh =
          warehouseFilter === "all" ||
          row.batch.warehouseId === warehouseFilter;
        return matchesSearch && matchesWh;
      });
  }, [batches, productMap, search, warehouseFilter]);

  const intelligence = useMemo(() => {
    const lowStock = enrichedBalances.filter((r) => r.status === "Low Stock");
    const outOfStock = enrichedBalances.filter(
      (r) => r.status === "Out of Stock"
    );
    const overstocked = enrichedBalances.filter(
      (r) => r.status === "Overstocked"
    );
    const aging90Plus = enrichedBalances.filter((r) => r.ageDays >= 60);

    const moveCounts = new Map<string, number>();
    for (const m of movements) {
      moveCounts.set(m.productId, (moveCounts.get(m.productId) ?? 0) + 1);
    }
    const fastMoving = products.filter(
      (p) => p.status === "Active" && (moveCounts.get(p.id) ?? 0) >= 2
    );
    const slowMoving = products.filter(
      (p) => p.status === "Active" && (moveCounts.get(p.id) ?? 0) === 1
    );
    const deadStock = products.filter(
      (p) => p.status === "Active" && (moveCounts.get(p.id) ?? 0) === 0
    );

    return {
      lowStock,
      outOfStock,
      overstocked,
      aging90Plus,
      fastMoving,
      slowMoving,
      deadStock,
    };
  }, [enrichedBalances, movements, products]);

  const activeRows =
    tab === "balances"
      ? filteredBalances
      : tab === "movements"
      ? filteredMovements
      : enrichedBatches;
  const totalPages = Math.max(1, Math.ceil(activeRows.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const resetFilters = () => {
    setSearch("");
    setWarehouseFilter("all");
    setCategoryFilter("all");
    setStatusFilter("all");
    setMovementTypeFilter("all");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Management"
        description="Monitor warehouse stock balances, read-only movement history, batch expiry, and inventory intelligence."
      />

      <InventoryBalanceLiveSummary />

      {/* 7 Separate Stock Overview Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        <KpiCard title="On-Hand" value={formatNumber(overview.onHand)} icon={Boxes} />
        <KpiCard title="Reserved" value={formatNumber(overview.reserved)} icon={Package} />
        <KpiCard
          title="Eligible Avail."
          value={formatNumber(overview.eligible)}
          icon={Boxes}
        />
        <KpiCard title="Damaged" value={formatNumber(overview.damaged)} icon={ShieldAlert} />
        <KpiCard
          title="Quarantined"
          value={formatNumber(overview.quarantined)}
          icon={AlertTriangle}
        />
        <KpiCard title="Expired" value={formatNumber(overview.expired)} icon={CalendarClock} />
        <KpiCard title="In-Transit" value={formatNumber(overview.inTransit)} icon={Truck} />
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#D5CEA3] pb-3">
        {(
          [
            { id: "balances", label: "Stock Balances" },
            { id: "movements", label: "Movement History (Read-Only)" },
            { id: "batches", label: "Inventory Batches" },
            { id: "intelligence", label: "Inventory Intelligence" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setCurrentPage(1);
            }}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
              tab === t.id
                ? "bg-[#1A120B] text-white"
                : "border border-[#D5CEA3] bg-white text-[#1A120B] hover:bg-[#FAF8F2]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      {tab !== "intelligence" ? (
        <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search by product, SKU, reference, or batch..."
                className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pl-9 pr-3 text-xs text-[#1A120B]"
              />
            </div>

            <select
              aria-label="Filter by warehouse"
              value={warehouseFilter}
              onChange={(e) => {
                setWarehouseFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B]"
            >
              <option value="all">All Warehouses</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>

            {tab === "balances" ? (
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B]"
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
            ) : tab === "movements" ? (
              <select
                aria-label="Filter by movement type"
                value={movementTypeFilter}
                onChange={(e) => {
                  setMovementTypeFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B]"
              >
                <option value="all">All Movement Types</option>
                <option value="Purchase Receiving">Purchase Receiving</option>
                <option value="Sales Issue">Sales Issue</option>
                <option value="Customer Return">Customer Return</option>
                <option value="Warehouse Transfer">Warehouse Transfer</option>
                <option value="Stock Adjustment">Stock Adjustment</option>
              </select>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              {tab === "balances" ? (
                <select
                  aria-label="Filter by stock status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B]"
                >
                  <option value="all">All Stock Statuses</option>
                  <option value="In Stock">In Stock</option>
                  <option value="Low Stock">Low Stock</option>
                  <option value="Out of Stock">Out of Stock</option>
                  <option value="Overstocked">Overstocked</option>
                  <option value="Damaged">Damaged</option>
                  <option value="Quarantined">Quarantined</option>
                  <option value="Expired">Expired</option>
                </select>
              ) : null}
              <button
                type="button"
                onClick={resetFilters}
                title="Reset filters"
                className="inline-flex shrink-0 items-center rounded-lg border border-[#D5CEA3] bg-white p-2 text-xs text-[#1A120B] hover:bg-[#FAF8F2]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Tab Content */}
      {tab === "balances" ? (
        filteredBalances.length === 0 ? (
          <EmptyState
            title="No stock balances match your filters"
            description="Try clearing your search or warehouse filter."
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5 font-medium">Product</th>
                    <th className="px-3 py-3.5 font-medium">Warehouse</th>
                    <th className="px-3 py-3.5 font-medium">On-Hand</th>
                    <th className="px-3 py-3.5 font-medium">Reserved</th>
                    <th className="px-3 py-3.5 font-medium">Eligible Avail.</th>
                    <th className="px-3 py-3.5 font-medium">Dmg/Quar/Exp</th>
                    <th className="px-3 py-3.5 font-medium">Min / Max</th>
                    <th className="px-3 py-3.5 font-medium">Status</th>
                    <th className="px-4 py-3.5 text-right font-medium">View</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5CEA3]/70">
                  {filteredBalances
                    .slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
                    .map(({ balance, product, eligible, status }) => {
                      const wh = warehouses.find(
                        (w) => w.id === balance.warehouseId
                      );
                      return (
                        <tr key={balance.id} className="hover:bg-[#FAF8F2]">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#1A120B]">
                              {product.name}
                            </p>
                            <p className="font-mono text-[10px] text-slate-500">
                              {product.sku}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-slate-700">{wh?.name}</td>
                          <td className="px-3 py-3 font-medium text-[#1A120B]">
                            {balance.onHandQty}
                          </td>
                          <td className="px-3 py-3 text-slate-600">
                            {balance.reservedQty}
                          </td>
                          <td className="px-3 py-3 font-bold text-[#1A120B]">
                            {eligible}
                          </td>
                          <td className="px-3 py-3 text-slate-500">
                            {balance.damagedQty} / {balance.quarantinedQty} /{" "}
                            {balance.expiredQty}
                          </td>
                          <td className="px-3 py-3 text-slate-500">
                            {product.minStockLevel} / {product.maxStockLevel}
                          </td>
                          <td className="px-3 py-3">
                            <StatusBadge
                              status={
                                status === "In Stock"
                                  ? "active"
                                  : status === "Low Stock" ||
                                    status === "Overstocked"
                                  ? "warning"
                                  : "suspended"
                              }
                              label={status}
                            />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setDetailProduct(product)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#D5CEA3] bg-white px-2 py-1 text-[11px] font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
                            >
                              <Eye className="h-3 w-3" />
                              Details
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
            <PaginationControls
              currentPage={safePage}
              totalPages={totalPages}
              totalItems={filteredBalances.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
            />
          </div>
        )
      ) : null}

      {tab === "movements" ? (
        <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#D5CEA3] px-5 py-3 text-xs">
            <span className="font-semibold text-[#1A120B]">
              Historical Stock Movements
            </span>
            <span className="inline-flex items-center gap-1 text-slate-500">
              <Lock className="h-3.5 w-3.5 text-[#3C2A21]" />
              Read-Only Monitoring
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-3 py-3 font-medium">Product</th>
                  <th className="px-3 py-3 font-medium">Warehouse</th>
                  <th className="px-3 py-3 font-medium">Type</th>
                  <th className="px-3 py-3 font-medium">Qty</th>
                  <th className="px-3 py-3 font-medium">Prev → Result</th>
                  <th className="px-3 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Date / By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {filteredMovements
                  .slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
                  .map((m) => {
                    const prod = productMap.get(m.productId);
                    const wh = warehouses.find((w) => w.id === m.warehouseId);
                    return (
                      <tr key={m.id} className="hover:bg-[#FAF8F2]">
                        <td className="px-4 py-3 font-mono font-medium text-[#1A120B]">
                          {m.id}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-[#1A120B]">
                            {prod?.name}
                          </p>
                          <p className="font-mono text-[10px] text-slate-500">
                            {prod?.sku}
                          </p>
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
                        <td className="px-3 py-3 text-slate-600">
                          {m.previousQty} → {m.resultingQty}
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-slate-600">
                          {m.reference}
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {formatDate(m.date)} • {m.recordedBy}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <PaginationControls
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={filteredMovements.length}
            pageSize={PAGE_SIZE}
            onPageChange={setCurrentPage}
          />
        </div>
      ) : null}

      {tab === "batches" ? (
        <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3.5 font-medium">Batch Number</th>
                  <th className="px-3 py-3.5 font-medium">Product</th>
                  <th className="px-3 py-3.5 font-medium">Warehouse</th>
                  <th className="px-3 py-3.5 font-medium">Quantity</th>
                  <th className="px-3 py-3.5 font-medium">Mfg Date</th>
                  <th className="px-3 py-3.5 font-medium">Expiry Date</th>
                  <th className="px-4 py-3.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {enrichedBatches.map(({ batch, product, days, status }) => {
                  const wh = warehouses.find((w) => w.id === batch.warehouseId);
                  return (
                    <tr key={batch.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3 font-mono font-semibold text-[#1A120B]">
                        {batch.batchNumber}
                      </td>
                      <td className="px-3 py-3 font-medium text-[#1A120B]">
                        {product?.name}
                      </td>
                      <td className="px-3 py-3 text-slate-600">{wh?.name}</td>
                      <td className="px-3 py-3 font-semibold text-[#1A120B]">
                        {batch.quantity}
                      </td>
                      <td className="px-3 py-3 text-slate-500">
                        {formatDate(batch.manufacturedAt)}
                      </td>
                      <td className="px-3 py-3 text-slate-500">
                        {formatDate(batch.expiryDate)} (
                        {days < 0 ? `${Math.abs(days)}d past` : `${days}d left`})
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
        </div>
      ) : null}

      {tab === "intelligence" ? (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#1A120B]">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Reorder Suggestions ({intelligence.lowStock.length + intelligence.outOfStock.length})
            </h3>
            <p className="mt-1 text-[11px] text-slate-500">
              Formula: max(0, Max Stock - Eligible Available)
            </p>
            <div className="mt-3 space-y-2 text-xs">
              {[...intelligence.outOfStock, ...intelligence.lowStock]
                .slice(0, 6)
                .map((r) => (
                  <div
                    key={r.balance.id}
                    className="flex justify-between rounded-lg bg-[#FAF8F2] px-3 py-2"
                  >
                    <span className="truncate font-medium text-[#1A120B]">
                      {r.product.name}
                    </span>
                    <span className="shrink-0 font-semibold text-[#3C2A21]">
                      +{r.reorderQty}
                    </span>
                  </div>
                ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#1A120B]">
              <XCircle className="h-4 w-4 text-rose-500" />
              Overstock & Aging (60+ Days)
            </h3>
            <div className="mt-3 space-y-2 text-xs">
              <p className="font-semibold text-slate-700">
                Overstocked: {intelligence.overstocked.length} balance(s)
              </p>
              {intelligence.overstocked.map((r) => (
                <div
                  key={r.balance.id}
                  className="flex justify-between rounded-lg bg-[#FAF8F2] px-3 py-2"
                >
                  <span>{r.product.name}</span>
                  <span className="font-semibold text-[#3C2A21]">
                    {r.eligible} / {r.product.maxStockLevel}
                  </span>
                </div>
              ))}
              <p className="pt-2 font-semibold text-slate-700">
                Aged 60+ Days: {intelligence.aging90Plus.length} balance(s)
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-[#1A120B]">
              Movement Velocity
            </h3>
            <div className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between rounded-lg bg-[#FAF8F2] px-3 py-2">
                <span>Fast-Moving (2+ movements)</span>
                <strong className="text-emerald-700">
                  {intelligence.fastMoving.length} SKUs
                </strong>
              </div>
              <div className="flex justify-between rounded-lg bg-[#FAF8F2] px-3 py-2">
                <span>Slow-Moving (1 movement)</span>
                <strong className="text-[#3C2A21]">
                  {intelligence.slowMoving.length} SKUs
                </strong>
              </div>
              <div className="flex justify-between rounded-lg bg-[#FAF8F2] px-3 py-2">
                <span>Dead Stock (0 movements)</span>
                <strong className="text-rose-600">
                  {intelligence.deadStock.length} SKUs
                </strong>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <ProductDetailsModal
        product={detailProduct}
        categories={categories}
        warehouses={warehouses}
        balances={balances}
        movements={movements}
        onClose={() => setDetailProduct(null)}
      />
    </div>
  );
}

export default function InventoryStockPage() {
  return (
    <Suspense fallback={null}>
      <InventoryStockContent />
    </Suspense>
  );
}
