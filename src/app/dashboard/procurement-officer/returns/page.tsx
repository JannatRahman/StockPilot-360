"use client";

import React, { useMemo, useState } from "react";
import { Eye, Plus, RotateCcw, Search, Send, Truck } from "lucide-react";
import { useProcurement } from "@/components/dashboards/procurement-officer/ProcurementContext";
import { EmptyState, KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import {
  computeReturnTotalCents,
  computeReturnableQtyForPoItem,
  formatCents,
} from "@/lib/procurement-officer/calculations";
import type { PurchaseReturn, ReturnItem } from "@/types/procurement-officer";

export default function PurchaseReturnsPage() {
  const {
    returns,
    purchaseOrders,
    grns,
    getSupplierName,
    getWarehouseName,
    getProductName,
    createReturn,
    submitReturn,
    markReturnDispatched,
  } = useProcurement();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [detailReturn, setDetailReturn] = useState<PurchaseReturn | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const eligiblePos = useMemo(
    () =>
      purchaseOrders.filter((po) =>
        po.items.some((item) => item.acceptedQty + item.damagedQty + item.rejectedQty > 0)
      ),
    [purchaseOrders]
  );

  const [selectedPoId, setSelectedPoId] = useState(eligiblePos[0]?.id ?? "po-6");
  const selectedPo = eligiblePos.find((p) => p.id === selectedPoId) ?? eligiblePos[0];
  const selectedLine = selectedPo?.items[0];
  const maxReturnable = selectedPo && selectedLine
    ? computeReturnableQtyForPoItem(selectedPo.id, selectedLine.productId, purchaseOrders, returns)
    : 0;

  const [returnQty, setReturnQty] = useState(1);
  const [condition, setCondition] = useState<ReturnItem["condition"]>("Damaged");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return returns.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (
        q &&
        !r.returnNumber.toLowerCase().includes(q) &&
        !r.poNumber.toLowerCase().includes(q) &&
        !getSupplierName(r.supplierId).toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [returns, search, statusFilter, getSupplierName]);

  const handleCreate = (submitImmediately: boolean) => {
    if (!selectedPo || !selectedLine) return;
    if (!reason.trim()) {
      setErrorMsg("Please provide a return reason.");
      return;
    }
    const linkedGrn = grns.find((g) => g.poId === selectedPo.id);
    const res = createReturn(
      {
        poId: selectedPo.id,
        poNumber: selectedPo.poNumber,
        grnNumber: linkedGrn?.grnNumber ?? "GRN-LINKED",
        supplierId: selectedPo.supplierId,
        warehouseId: selectedPo.warehouseId,
        reason: reason.trim(),
        status: submitImmediately ? "Submitted" : "Draft",
        notes: notes.trim(),
        items: [
          {
            id: `reti-${Date.now()}`,
            productId: selectedLine.productId,
            returnQty: Number(returnQty) || 0,
            unitCostCents: selectedLine.unitCostCents,
            condition,
          },
        ],
      },
      submitImmediately
    );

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
        title="Purchase Returns"
        description="Initiate supplier return requests (RMAs) validated against received PO quantities."
        badge={`${returns.length} Returns`}
        actions={
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#112D4E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1a3d66]"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Return Request
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="Total Returns"
          value={String(returns.length)}
          icon={RotateCcw}
          subtitle="All supplier RMA records"
        />
        <KpiCard
          title="Approved / Pending Pickup"
          value={String(returns.filter((r) => r.status === "Approved" || r.status === "Submitted").length)}
          icon={RotateCcw}
          subtitle="Active supplier return pipeline"
        />
        <KpiCard
          title="Total Return Value"
          value={formatCents(returns.reduce((s, r) => s + computeReturnTotalCents(r), 0))}
          icon={RotateCcw}
          subtitle="Expected credit / replacement value"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search RMA #, PO #, or supplier..."
            className="w-full rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] py-2 pr-3 pl-9 text-xs text-[#112D4E] outline-none focus:border-[#3F72AF]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2 text-xs font-medium text-[#112D4E]"
        >
          <option value="all">All Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Submitted">Submitted</option>
          <option value="Approved">Approved</option>
          <option value="Dispatched">Dispatched</option>
          <option value="Completed">Completed</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No purchase returns found"
              description="Try adjusting your filters or create a new return request."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Return #</th>
                  <th className="px-4 py-3 font-semibold">PO / GRN</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold">Requested</th>
                  <th className="px-4 py-3 font-semibold text-right">Value</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((ret) => (
                  <tr key={ret.id} className="hover:bg-[#F8FAFD]">
                    <td className="px-4 py-3 font-semibold text-[#112D4E]">{ret.returnNumber}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#3F72AF]">{ret.poNumber}</div>
                      <div className="text-[11px] text-slate-500">{ret.grnNumber}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{getSupplierName(ret.supplierId)}</td>
                    <td className="px-4 py-3 text-slate-600">{getWarehouseName(ret.warehouseId)}</td>
                    <td className="px-4 py-3 text-slate-600">{ret.requestedDate}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#112D4E]">
                      {formatCents(computeReturnTotalCents(ret))}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={ret.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailReturn(ret)}
                          className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#112D4E]"
                          title="View return"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {ret.status === "Draft" && (
                          <button
                            type="button"
                            onClick={() => submitReturn(ret.id)}
                            className="rounded-md p-1.5 text-[#3F72AF] hover:bg-blue-50"
                            title="Submit return"
                          >
                            <Send className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {ret.status === "Approved" && (
                          <button
                            type="button"
                            onClick={() => markReturnDispatched(ret.id)}
                            className="rounded-md p-1.5 text-emerald-600 hover:bg-emerald-50"
                            title="Mark Dispatched"
                          >
                            <Truck className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#DBE2EF] bg-white p-6 shadow-xl text-xs">
            <h2 className="text-base font-semibold text-[#112D4E]">Create Purchase Return</h2>
            <p className="mt-1 text-slate-500">
              Quantity is validated against received minus previously returned units.
            </p>
            {errorMsg && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700">
                {errorMsg}
              </div>
            )}
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block font-semibold text-[#112D4E]">Purchase Order</label>
                <select
                  value={selectedPoId}
                  onChange={(e) => setSelectedPoId(e.target.value)}
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2"
                >
                  {eligiblePos.map((po) => (
                    <option key={po.id} value={po.id}>
                      {po.poNumber} — {getSupplierName(po.supplierId)}
                    </option>
                  ))}
                </select>
              </div>
              {selectedLine && (
                <div className="rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] p-3">
                  <div className="font-semibold text-[#112D4E]">
                    {getProductName(selectedLine.productId)}
                  </div>
                  <div className="mt-0.5 text-slate-500">
                    Available to return: <strong>{maxReturnable}</strong> units
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-[#112D4E]">Return Qty</label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, maxReturnable)}
                    value={returnQty}
                    onChange={(e) => setReturnQty(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#112D4E]">Condition</label>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as ReturnItem["condition"])}
                    className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2"
                  >
                    <option value="Damaged">Damaged</option>
                    <option value="Defective">Defective</option>
                    <option value="Expired">Expired</option>
                    <option value="Wrong Item">Wrong Item</option>
                    <option value="Excess">Excess</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#112D4E]">Return Reason *</label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe defect, damage, or discrepancy"
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#112D4E]">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-[#DBE2EF] px-4 py-2 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleCreate(false)}
                  className="rounded-lg border border-[#112D4E] px-4 py-2 font-semibold text-[#112D4E]"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => handleCreate(true)}
                  className="rounded-lg bg-[#112D4E] px-4 py-2 font-semibold text-white"
                >
                  Submit Return
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {detailReturn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#DBE2EF] bg-white p-6 shadow-xl text-xs">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-[#112D4E]">
                    {detailReturn.returnNumber}
                  </h2>
                  <StatusBadge status={detailReturn.status} />
                </div>
                <p className="text-slate-500">
                  {detailReturn.poNumber} · {getSupplierName(detailReturn.supplierId)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailReturn(null)}
                className="rounded-lg border border-[#DBE2EF] px-3 py-1.5 font-medium text-slate-600"
              >
                Close
              </button>
            </div>
            <p className="mt-4 rounded-xl border border-[#DBE2EF] bg-[#F8FAFD] p-3 text-slate-700">
              <strong>Reason:</strong> {detailReturn.reason}
            </p>
            <div className="mt-3 space-y-2">
              {detailReturn.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-lg border border-[#DBE2EF] px-3 py-2"
                >
                  <div>
                    <div className="font-semibold text-[#112D4E]">
                      {getProductName(item.productId)}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {item.returnQty} units · {item.condition}
                    </div>
                  </div>
                  <div className="font-semibold text-[#112D4E]">
                    {formatCents(item.returnQty * item.unitCostCents)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
