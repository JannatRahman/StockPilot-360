"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Eye, Plus, RotateCcw, Search } from "lucide-react";
import { useSales } from "@/components/dashboards/sales-manager/SalesContext";
import { EmptyState, KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { computeReturnableQtyForOrderItem } from "@/lib/sales-manager/calculations";
import type { SalesReturn } from "@/types/sales-manager";

export default function SalesReturnsPage() {
  const {
    returns,
    orders,
    permissions,
    getCustomerName,
    getWarehouseName,
    getProductName,
    createReturn,
  } = useSales();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [detailReturn, setDetailReturn] = useState<SalesReturn | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const eligibleOrders = useMemo(
    () =>
      orders.filter((o) =>
        o.items.some((item) => item.dispatchedQty > 0)
      ),
    [orders]
  );

  const [selectedOrderId, setSelectedOrderId] = useState(
    eligibleOrders[0]?.id ?? "so-3"
  );
  const selectedOrder =
    eligibleOrders.find((o) => o.id === selectedOrderId) ?? eligibleOrders[0];
  const selectedLine = selectedOrder?.items.find((i) => i.dispatchedQty > 0);
  const maxReturnable =
    selectedOrder && selectedLine
      ? computeReturnableQtyForOrderItem(
          selectedOrder.id,
          selectedLine.productId,
          orders,
          returns
        )
      : 0;

  const [requestedQty, setRequestedQty] = useState(1);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return returns.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (
        q &&
        !r.returnNumber.toLowerCase().includes(q) &&
        !r.orderNumber.toLowerCase().includes(q) &&
        !getCustomerName(r.customerId).toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [returns, search, statusFilter, getCustomerName]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !selectedLine) return;
    if (!reason.trim()) {
      setErrorMsg("Return reason is required.");
      return;
    }

    const res = createReturn({
      orderId: selectedOrder.id,
      productId: selectedLine.productId,
      requestedQty: Number(requestedQty) || 0,
      reason,
      notes,
    });

    if (!res.ok) {
      setErrorMsg(res.error ?? "Unable to create return.");
      return;
    }

    setErrorMsg(null);
    setCreateOpen(false);
    setReason("");
    setNotes("");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Returns"
        description="Track customer return requests and warehouse inspection dispositions (stock disposition is read-only)."
        badge={`${returns.length} Returns`}
        actions={
          permissions.canCreateReturns ? (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#3C2A21] px-3.5 py-2 text-xs font-semibold text-[#E5E5CB] hover:bg-[#1A120B] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
            >
              <Plus className="h-3.5 w-3.5" />
              Record Customer Return
            </button>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="Total Returns"
          value={String(returns.length)}
          icon={RotateCcw}
          subtitle="Customer return records"
        />
        <KpiCard
          title="Pending Inspection"
          value={String(
            returns.filter(
              (r) => r.status === "Requested" || r.status === "Under Inspection"
            ).length
          )}
          icon={RotateCcw}
          subtitle="Awaiting warehouse review"
        />
        <KpiCard
          title="Approved / Completed"
          value={String(
            returns.filter(
              (r) => r.status === "Approved" || r.status === "Completed"
            ).length
          )}
          icon={RotateCcw}
          subtitle="Disposition recorded"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A735D]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search return #, order #, or customer..."
            className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pr-3 pl-9 text-xs text-[#1A120B] outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="all">All Statuses</option>
          <option value="Requested">Requested</option>
          <option value="Under Inspection">Under Inspection</option>
          <option value="Approved">Approved</option>
          <option value="Restock Pending">Restock Pending</option>
          <option value="Completed">Completed</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

      {/* Table */}
      <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No sales returns found"
              description="Adjust your filters or record a customer return."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Return ID</th>
                  <th className="px-4 py-3 font-semibold">Order</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold text-right">Qty</th>
                  <th className="px-4 py-3 font-semibold">Disposition (Read-Only)</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40 dark:divide-[#4A382C]/60">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-[#FAF8F2] dark:hover:bg-[#2B2019]">
                    <td className="px-4 py-3 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                      {r.returnNumber}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#3C2A21] dark:text-[#D5CEA3]">
                      {r.orderNumber}
                    </td>
                    <td className="px-4 py-3">{getCustomerName(r.customerId)}</td>
                    <td className="px-4 py-3">{getProductName(r.productId)}</td>
                    <td className="px-4 py-3 text-right font-semibold">{r.requestedQty}</td>
                    <td className="px-4 py-3 text-[#6E5D53]">{r.disposition}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDetailReturn(r)}
                        className="rounded-md p-1.5 text-[#6E5D53] hover:bg-[#EFEBD6] hover:text-[#1A120B]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Return Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120B]/50 p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg rounded-2xl border border-[#D5CEA3] bg-[#FAF8F2] p-6 shadow-xl text-xs"
          >
            <h2 className="text-base font-semibold text-[#1A120B]">
              Record Customer Return
            </h2>
            <p className="mt-1 text-[#6E5D53]">
              Validated against fulfilled/dispatched quantity minus previous returns.
            </p>
            {errorMsg && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {errorMsg}
              </div>
            )}
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block font-semibold">Dispatched Order</label>
                <select
                  value={selectedOrderId}
                  onChange={(e) => setSelectedOrderId(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2"
                >
                  {eligibleOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNumber} — {getCustomerName(o.customerId)}
                    </option>
                  ))}
                </select>
              </div>
              {selectedLine && (
                <div className="rounded-xl border border-[#D5CEA3] bg-white p-3">
                  <div className="font-semibold text-[#1A120B]">
                    {getProductName(selectedLine.productId)}
                  </div>
                  <div className="mt-0.5 text-[#6E5D53]">
                    Max returnable: <strong>{maxReturnable}</strong> units (fulfilled:{" "}
                    {selectedLine.dispatchedQty})
                  </div>
                </div>
              )}
              <div>
                <label className="mb-1 block font-semibold">Return Quantity</label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, maxReturnable)}
                  value={requestedQty}
                  onChange={(e) => setRequestedQty(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Return Reason *</label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe damaged item, defect, or customer issue"
                  className="w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Coordination Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-[#D5CEA3] bg-white px-4 py-2 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#3C2A21] px-4 py-2 font-semibold text-[#E5E5CB]"
                >
                  Submit Return
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Detail Modal */}
      {detailReturn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120B]/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#D5CEA3] bg-[#FAF8F2] p-6 shadow-xl text-xs">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#1A120B]">
                  {detailReturn.returnNumber}
                </h2>
                <p className="text-[#6E5D53]">
                  {detailReturn.orderNumber} · {getCustomerName(detailReturn.customerId)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailReturn(null)}
                className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-1.5 font-semibold"
              >
                Close
              </button>
            </div>
            <div className="mt-4 space-y-2 rounded-xl border border-[#D5CEA3] bg-white p-3.5">
              <div>
                <span className="text-[#6E5D53]">Product:</span>{" "}
                <strong>{getProductName(detailReturn.productId)}</strong>
              </div>
              <div>
                <span className="text-[#6E5D53]">Warehouse:</span>{" "}
                <strong>{getWarehouseName(detailReturn.warehouseId)}</strong>
              </div>
              <div>
                <span className="text-[#6E5D53]">Quantity:</span>{" "}
                <strong>{detailReturn.requestedQty}</strong>
              </div>
              <div>
                <span className="text-[#6E5D53]">Disposition:</span>{" "}
                <strong>{detailReturn.disposition}</strong>
              </div>
              <div>
                <span className="text-[#6E5D53]">Reason:</span> {detailReturn.reason}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
