"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  CalendarClock,
  Package,
  RotateCcw,
  Search,
  ShieldAlert,
  Truck,
} from "lucide-react";
import { useWarehouse } from "@/components/dashboards/warehouse-manager/WarehouseContext";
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
  deriveBatchStatus,
  deriveStockStatus,
} from "@/lib/inventory-manager/calculations";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

const PAGE_SIZE = 8;
const LIVE_BALANCE_PAGE_SIZE = 7;

interface LiveInventoryBalance {
  productId: string;
  warehouseId: string;
  quantity: string;
  reservedQuantity: string;
  availableQuantity: string;
  updatedAt: string;
  product?: { sku: string; name: string; status: string };
  warehouse?: { id: string; code: string; name: string; isActive: boolean };
}

interface LiveInventoryResponse {
  items: LiveInventoryBalance[];
  total: number;
  page: number;
  pageSize: number;
}

interface LiveStockMovement {
  id: string;
  type: string;
  direction: string;
  quantity: string;
  reference: string | null;
  occurredAt: string;
  product?: { name: string; sku: string };
  warehouse?: { id: string; code: string; name: string };
}
interface LiveStockMovementResponse { items: LiveStockMovement[]; total: number; page: number; pageSize: number }

export default function WarehouseInventoryPage() {
  const organization = useOrganization();
  const {
    warehouses,
    products,
    categories,
    balances,
    movements,
    batches,
  } = useWarehouse();

  const [tab, setTab] = useState<"levels" | "movements" | "batches">("levels");
  const [search, setSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const liveBalances = useLiveApiQuery<LiveInventoryResponse>(
    organization.organizationId
      ? `/api/v1/inventory?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=${LIVE_BALANCE_PAGE_SIZE}${warehouseFilter !== "all" ? `&warehouseId=${encodeURIComponent(warehouseFilter)}` : ""}`
      : null,
  );
  const liveMovements = useLiveApiQuery<LiveStockMovementResponse>(
    organization.organizationId
      ? `/api/v1/stock-movements?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=100${warehouseFilter !== "all" ? `&warehouseId=${encodeURIComponent(warehouseFilter)}` : ""}`
      : null,
  );
  const filteredLiveMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (liveMovements.data?.items ?? []).filter((movement) => {
      const matchesSearch = !q || movement.product?.name.toLowerCase().includes(q) || movement.product?.sku.toLowerCase().includes(q) || movement.reference?.toLowerCase().includes(q);
      const matchesWarehouse = warehouseFilter === "all" || movement.warehouse?.id === warehouseFilter;
      return matchesSearch && matchesWarehouse;
    });
  }, [liveMovements.data?.items, search, warehouseFilter]);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const overview = useMemo(() => {
    const scoped =
      warehouseFilter === "all"
        ? balances
        : balances.filter((b) => b.warehouseId === warehouseFilter);
    return {
      products: scoped.length,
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
        return { balance: b, product: prod, eligible, status };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .filter((row) => {
        const matchesSearch =
          !q ||
          row.product.name.toLowerCase().includes(q) ||
          row.product.sku.toLowerCase().includes(q) ||
          row.product.barcode.toLowerCase().includes(q);
        const matchesWh =
          warehouseFilter === "all" ||
          row.balance.warehouseId === warehouseFilter;
        const matchesCat =
          categoryFilter === "all" ||
          row.product.categoryId === categoryFilter;
        const matchesStatus =
          statusFilter === "all" || row.status === statusFilter;
        return matchesSearch && matchesWh && matchesCat && matchesStatus;
      });
  }, [balances, productMap, search, warehouseFilter, categoryFilter, statusFilter]);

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
      return matchesSearch && matchesWh;
    });
  }, [movements, productMap, search, warehouseFilter]);

  const filteredBatches = useMemo(() => {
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

  const totalItems =
    tab === "levels"
      ? filteredBalances.length
      : tab === "movements"
      ? filteredMovements.length
      : filteredBatches.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const resetFilters = () => {
    setSearch("");
    setWarehouseFilter("all");
    setCategoryFilter("all");
    setStatusFilter("all");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warehouse Inventory"
        description="Warehouse-level stock balances, read-only movement history, and batch expiry tracking."
      />

      <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#1A120B]">Live Inventory Balances</h2>
          <span className="text-xs text-slate-500">
            {liveBalances.data?.total ?? 0} total balance records
          </span>
        </div>
        <LiveDataStatusStrip
          label="inventory balances"
          loading={organization.loading || liveBalances.loading}
          error={organization.error || liveBalances.error}
          empty={
            !organization.loading &&
            !liveBalances.loading &&
            !organization.error &&
            !liveBalances.error &&
            (liveBalances.data?.total ?? 0) === 0
          }
          organizationName={organization.organization?.name}
          onRefresh={() => {
            organization.refetch();
            liveBalances.refetch();
          }}
          emptyMessage="No live inventory balances found for this organization and warehouse filter."
        />
        {!organization.loading &&
        !liveBalances.loading &&
        !organization.error &&
        !liveBalances.error &&
        liveBalances.data?.items.length ? (
          <div className="mt-3 space-y-2">
            {liveBalances.data.items.map((balance) => (
              <article
                key={`${balance.warehouseId}:${balance.productId}`}
                className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-[#D5CEA3]/70 p-3 text-xs"
              >
                <div>
                  <h3 className="font-semibold text-[#1A120B]">
                    {balance.product?.name ?? balance.productId} ({balance.product?.sku ?? "SKU unavailable"})
                  </h3>
                  <p className="mt-1 text-slate-600">
                    {balance.product?.status ?? "Status unavailable"} · {balance.warehouse?.name ?? balance.warehouseId} ({balance.warehouse?.code ?? ""})
                  </p>
                </div>
                <div className="text-right text-slate-600">
                  <p>Quantity: {balance.quantity} · Reserved: {balance.reservedQuantity} · Available: {balance.availableQuantity}</p>
                  <p>Updated: {balance.updatedAt}</p>
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">The live balances above and the Stock Movements tab use backend data. The legacy stock-level cards and table below still use dashboard demo fixtures; batch/expiry data is unavailable from the current backend.</p>

      {/* 8 Overview Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiCard title="Stock Records" value={overview.products} icon={Package} />
        <KpiCard title="On-Hand" value={formatNumber(overview.onHand)} icon={Boxes} />
        <KpiCard title="Reserved" value={formatNumber(overview.reserved)} icon={Boxes} />
        <KpiCard
          title="Eligible Available"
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

      <div className="flex flex-wrap gap-2 border-b border-[#D5CEA3] pb-3">
        {(
          [
            { id: "levels", label: "Stock Levels" },
            { id: "movements", label: "Stock Movements (Read-Only)" },
            { id: "batches", label: "Batches & Expiry" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setCurrentPage(1);
            }}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium ${
              tab === t.id
                ? "bg-[#1A120B] text-white"
                : "border border-[#D5CEA3] bg-white text-[#1A120B]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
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
              placeholder="Search product, SKU, barcode, or reference..."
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
            <option value="all">All Assigned Warehouses</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>

          {tab === "levels" ? (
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
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            {tab === "levels" ? (
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B]"
              >
                <option value="all">All Statuses</option>
                <option value="In Stock">In Stock</option>
                <option value="Low Stock">Low Stock</option>
                <option value="Out of Stock">Out of Stock</option>
                <option value="Overstocked">Overstocked</option>
              </select>
            ) : null}
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex shrink-0 items-center rounded-lg border border-[#D5CEA3] bg-white p-2 text-xs text-[#1A120B]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {totalItems === 0 ? (
        <EmptyState
          title="No inventory records found"
          description="Try clearing your active search or warehouse filters."
        />
      ) : tab === "levels" ? (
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
                  <th className="px-4 py-3.5 font-medium">Status</th>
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
                            {product.sku} • {product.barcode}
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
                        <td className="px-4 py-3">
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
      ) : tab === "movements" ? (
        <div className="space-y-3">
        <LiveDataStatusStrip label="stock movements" loading={organization.loading || liveMovements.loading} error={organization.error || liveMovements.error} empty={!organization.loading && !liveMovements.loading && !organization.error && !liveMovements.error && filteredLiveMovements.length === 0} organizationName={organization.organization?.name} onRefresh={() => { organization.refetch(); liveMovements.refetch(); }} emptyMessage="No persistent stock movements match the selected filters." />
        {!liveMovements.loading && !liveMovements.error && filteredLiveMovements.length > 0 ? <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500"><tr><th className="px-4 py-3">Movement ID</th><th className="px-3 py-3">Product</th><th className="px-3 py-3">Type</th><th className="px-3 py-3">Qty</th><th className="px-3 py-3">Warehouse</th><th className="px-3 py-3">Reference</th><th className="px-4 py-3">Date</th></tr></thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">{filteredLiveMovements.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE).map((movement) => <tr key={movement.id}><td className="px-4 py-3 font-mono">{movement.id}</td><td className="px-3 py-3">{movement.product?.name ?? movement.product?.sku ?? "Product"}</td><td className="px-3 py-3">{movement.type} · {movement.direction}</td><td className="px-3 py-3 font-semibold">{movement.direction === "OUTBOUND" ? "−" : "+"}{movement.quantity}</td><td className="px-3 py-3">{movement.warehouse?.code ?? "—"}</td><td className="px-3 py-3">{movement.reference ?? "—"}</td><td className="px-4 py-3">{formatDate(movement.occurredAt)}</td></tr>)}</tbody>
            </table>
          </div>
          <PaginationControls currentPage={Math.min(safePage, Math.max(1, Math.ceil(filteredLiveMovements.length / PAGE_SIZE)))} totalPages={Math.max(1, Math.ceil(filteredLiveMovements.length / PAGE_SIZE))} totalItems={filteredLiveMovements.length} pageSize={PAGE_SIZE} onPageChange={setCurrentPage} />
        </div> : null}
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="status">Batch and expiry visibility is unavailable because this backend has no organization-scoped batch endpoint. No demo batch records are shown.</div>
      )}
    </div>
  );
}
