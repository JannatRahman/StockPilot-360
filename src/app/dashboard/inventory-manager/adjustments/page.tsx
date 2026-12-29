"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Plus,
  RotateCcw,
  Search,
  X,
  XCircle,
} from "lucide-react";
import { useInventory } from "@/components/dashboards/inventory-manager/InventoryContext";
import { AdjustmentFormModal } from "@/components/dashboards/inventory-manager/AdjustmentFormModal";
import { AdjustmentDetailsModal } from "@/components/dashboards/inventory-manager/AdjustmentDetailsModal";
import {
  EmptyState,
  KpiCard,
  PageHeader,
  PaginationControls,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/super-admin/ui";
import type { StockAdjustmentRequest } from "@/types/inventory-manager";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";
import { PersistentStockCounts } from "@/app/dashboard/warehouse-manager/stock-counts/PersistentStockCounts";

const PAGE_SIZE = 7;

interface LiveStockAdjustment {
  id: string;
  adjustmentNumber: string;
  type: string;
  quantityDelta: string;
  reason: string;
  adjustmentDate: string;
  status: string;
  product: { name: string; sku: string };
  warehouse: { name: string; code: string };
}

interface LiveStockAdjustmentsResponse {
  items: LiveStockAdjustment[];
  total: number;
  page: number;
  pageSize: number;
}

function LiveStockAdjustments() {
  const org = useOrganization();
  const response = useLiveApiQuery<LiveStockAdjustmentsResponse>(
    org.organizationId
      ? `/api/v1/stock-adjustments?organizationId=${encodeURIComponent(org.organizationId)}&page=1&pageSize=7`
      : null,
  );
  const loading = org.loading || response.loading;
  const error = org.error || response.error;

  return (
    <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-[#1A120B]">Live Stock Adjustments</h2>
        <span className="text-xs text-slate-500">{response.data?.total ?? 0} total adjustments</span>
      </div>
      <LiveDataStatusStrip
        label="Stock adjustments"
        loading={loading}
        error={error}
        empty={!loading && !error && (response.data?.total ?? 0) === 0}
        organizationName={org.organization?.name}
        onRefresh={() => { org.refetch(); response.refetch(); }}
        emptyMessage="No live stock adjustments found for this organization."
      />
      {!loading && !error && response.data?.items.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
              <tr><th className="px-3 py-2">Adjustment</th><th className="px-3 py-2">Product</th><th className="px-3 py-2">Warehouse</th><th className="px-3 py-2">Quantity Delta</th><th className="px-3 py-2">Reason</th><th className="px-3 py-2">Date</th><th className="px-3 py-2">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/70">
              {response.data.items.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-2"><span className="font-medium">{item.adjustmentNumber}</span><span className="ml-1 text-slate-500">{item.type}</span></td>
                  <td className="px-3 py-2">{item.product.name} <span className="font-mono text-slate-500">{item.product.sku}</span></td>
                  <td className="px-3 py-2">{item.warehouse.name} ({item.warehouse.code})</td>
                  <td className="px-3 py-2">{item.quantityDelta}</td>
                  <td className="px-3 py-2">{item.reason}</td>
                  <td className="px-3 py-2">{item.adjustmentDate}</td>
                  <td className="px-3 py-2">{item.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

export default function InventoryAdjustmentsPage() {
  const {
    warehouses,
    products,
    balances,
    adjustments,
    createAdjustmentRequest,
    simulateAdjustmentStatus,
  } = useInventory();

  const [search, setSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [detailAdj, setDetailAdj] = useState<StockAdjustmentRequest | null>(
    null
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const summary = useMemo(
    () => ({
      total: adjustments.length,
      pending: adjustments.filter((a) => a.status === "Pending").length,
      approved: adjustments.filter((a) => a.status === "Approved").length,
      rejected: adjustments.filter((a) => a.status === "Rejected").length,
      completed: adjustments.filter((a) => a.status === "Completed").length,
    }),
    [adjustments]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return adjustments.filter((a) => {
      const prod = products.find((p) => p.id === a.productId);
      const matchesSearch =
        !q ||
        a.id.toLowerCase().includes(q) ||
        (prod?.name.toLowerCase().includes(q) ?? false) ||
        (prod?.sku.toLowerCase().includes(q) ?? false) ||
        a.requestedBy.toLowerCase().includes(q);
      const matchesWh =
        warehouseFilter === "all" || a.warehouseId === warehouseFilter;
      const matchesStatus = statusFilter === "all" || a.status === statusFilter;
      const matchesDate = !fromDate || a.requestedDate >= fromDate;
      return matchesSearch && matchesWh && matchesStatus && matchesDate;
    });
  }, [adjustments, products, search, warehouseFilter, statusFilter, fromDate]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const resetFilters = () => {
    setSearch("");
    setWarehouseFilter("all");
    setStatusFilter("all");
    setFromDate("");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Adjustments"
        description="Submit and monitor inventory discrepancy requests across warehouses."
        actions={
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
          >
            <Plus className="h-4 w-4" />
            Request Adjustment
          </button>
        }
      />

      <LiveStockAdjustments />
      <PersistentStockCounts />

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

      {/* 5 Summary Cards */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <KpiCard title="Total" value={summary.total} icon={ClipboardCheck} />
        <KpiCard title="Pending" value={summary.pending} icon={Clock} />
        <KpiCard
          title="Approved"
          value={summary.approved}
          icon={CheckCircle2}
        />
        <KpiCard title="Rejected" value={summary.rejected} icon={XCircle} />
        <KpiCard
          title="Completed"
          value={summary.completed}
          icon={CheckCircle2}
        />
      </section>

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
              placeholder="Search by ID, product, SKU, or requester..."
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

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B]"
          >
            <option value="all">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Completed">Completed</option>
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Requested after date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2.5 py-2 text-xs text-[#1A120B]"
            />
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

      {/* Table */}
      {paginated.length === 0 ? (
        <EmptyState
          title="No adjustments match your filters"
          description="Try clearing your search or status filter."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3.5 font-medium">ID</th>
                  <th className="px-3 py-3.5 font-medium">Product</th>
                  <th className="px-3 py-3.5 font-medium">Warehouse</th>
                  <th className="px-3 py-3.5 font-medium">Sys / Phys</th>
                  <th className="px-3 py-3.5 font-medium">Diff</th>
                  <th className="px-3 py-3.5 font-medium">Reason</th>
                  <th className="px-3 py-3.5 font-medium">Requested By</th>
                  <th className="px-3 py-3.5 font-medium">Status</th>
                  <th className="px-4 py-3.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {paginated.map((adj) => {
                  const prod = products.find((p) => p.id === adj.productId);
                  const wh = warehouses.find((w) => w.id === adj.warehouseId);
                  return (
                    <tr key={adj.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3 font-mono font-semibold text-[#1A120B]">
                        {adj.id}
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
                      <td className="px-3 py-3 text-slate-600">
                        {adj.systemQty} → {adj.physicalQty}
                      </td>
                      <td
                        className={`px-3 py-3 font-bold ${
                          adj.difference >= 0
                            ? "text-emerald-600"
                            : "text-rose-600"
                        }`}
                      >
                        {adj.difference > 0
                          ? `+${adj.difference}`
                          : adj.difference}
                      </td>
                      <td className="px-3 py-3 text-slate-700">{adj.reason}</td>
                      <td className="px-3 py-3 text-slate-500">
                        {adj.requestedBy} • {formatDate(adj.requestedDate)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge
                          status={
                            adj.status === "Pending"
                              ? "trial"
                              : adj.status === "Approved" ||
                                adj.status === "Completed"
                              ? "active"
                              : "suspended"
                          }
                          label={adj.status}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDetailAdj(adj)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D5CEA3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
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
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      <AdjustmentFormModal
        open={formOpen}
        products={products}
        warehouses={warehouses}
        balances={balances}
        onClose={() => setFormOpen(false)}
        onSubmit={(input) => {
          const created = createAdjustmentRequest(input);
          setFeedback(
            `Mock adjustment ${created.id} created as Pending (stock balances remain unchanged).`
          );
        }}
      />

      <AdjustmentDetailsModal
        adjustment={detailAdj}
        products={products}
        warehouses={warehouses}
        onClose={() => setDetailAdj(null)}
        onSimulateStatus={(id, status) => {
          simulateAdjustmentStatus(id, status);
          setFeedback(
            `Simulated status transition: ${id} marked as ${status} in local demo state.`
          );
        }}
      />
    </div>
  );
}
