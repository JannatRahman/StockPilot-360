"use client";

import React, { useMemo, useState } from "react";
import { ClipboardList, Eye, Plus, Search, Send, Trash2, XCircle } from "lucide-react";
import { useProcurement } from "@/components/dashboards/procurement-officer/ProcurementContext";
import {
  ConfirmDialog,
  EmptyState,
  KpiCard,
  PageHeader,
  StatusBadge,
} from "@/components/dashboards/super-admin/ui";
import { computeRequisitionTotalCents, formatCents } from "@/lib/procurement-officer/calculations";
import type { PurchaseRequisition, RequisitionPriority } from "@/types/procurement-officer";

interface ReqLineDraft {
  id: string;
  productId: string;
  requestedQty: number;
  estimatedUnitCostCents: number;
}

export default function RequisitionsPage() {
  const {
    requisitions,
    products,
    warehouses,
    getWarehouseName,
    getProductName,
    getProductSku,
    createRequisition,
    submitRequisition,
    cancelRequisition,
  } = useProcurement();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [detailReq, setDetailReq] = useState<PurchaseRequisition | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PurchaseRequisition | null>(null);

  const [title, setTitle] = useState("");
  const [department, setDepartment] = useState("Warehouse Ops");
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? "wh-chi");
  const [neededByDate, setNeededByDate] = useState("2027-01-10");
  const [priority, setPriority] = useState<RequisitionPriority>("Normal");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<ReqLineDraft[]>([
    {
      id: "line-1",
      productId: products[0]?.id ?? "prod-1",
      requestedQty: 10,
      estimatedUnitCostCents: products[0]?.costPriceCents ?? 34000,
    },
  ]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requisitions.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (
        q &&
        !r.requisitionNumber.toLowerCase().includes(q) &&
        !r.title.toLowerCase().includes(q) &&
        !r.requesterName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [requisitions, search, statusFilter]);

  const draftCount = requisitions.filter((r) => r.status === "Draft").length;
  const pendingCount = requisitions.filter(
    (r) => r.status === "Pending Approval" || r.status === "Submitted"
  ).length;
  const approvedCount = requisitions.filter((r) => r.status === "Approved").length;

  const handleAddLine = () => {
    const defaultProd = products[0];
    setLines((prev) => [
      ...prev,
      {
        id: `line-${Date.now()}`,
        productId: defaultProd?.id ?? "prod-1",
        requestedQty: 5,
        estimatedUnitCostCents: defaultProd?.costPriceCents ?? 1000,
      },
    ]);
  };

  const handleCreate = (submitImmediately: boolean) => {
    if (!title.trim() || lines.length === 0) return;
    createRequisition(
      {
        title: title.trim(),
        requesterName: "Nadia Patel",
        department,
        warehouseId,
        neededByDate,
        priority,
        status: submitImmediately ? "Pending Approval" : "Draft",
        notes: notes.trim(),
        items: lines.map((l) => ({
          id: l.id,
          productId: l.productId,
          requestedQty: Math.max(1, Number(l.requestedQty) || 1),
          estimatedUnitCostCents: Math.max(0, Number(l.estimatedUnitCostCents) || 0),
        })),
      },
      submitImmediately
    );
    setCreateOpen(false);
    setTitle("");
    setNotes("");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchase Requisitions"
        description="Create internal purchase requests, submit for Owner/Finance approval, and track conversion to POs."
        badge="Approval Boundary Enforced"
        actions={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3C2A21]"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Requisition
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="Draft Requisitions"
          value={String(draftCount)}
          icon={ClipboardList}
          subtitle="Editable before submission"
        />
        <KpiCard
          title="Pending Approval"
          value={String(pendingCount)}
          icon={ClipboardList}
          subtitle="Awaiting Organization Owner sign-off"
        />
        <KpiCard
          title="Approved for PO"
          value={String(approvedCount)}
          icon={ClipboardList}
          subtitle="Ready for purchase order creation"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by PR #, title, or requester..."
            className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pr-3 pl-9 text-xs text-[#1A120B] outline-none focus:border-[#3C2A21]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] outline-none focus:border-[#3C2A21]"
        >
          <option value="all">All Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Pending Approval">Pending Approval</option>
          <option value="Approved">Approved</option>
          <option value="Converted to PO">Converted to PO</option>
          <option value="Rejected">Rejected</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No requisitions found"
              description="Adjust your filters or create a new purchase requisition."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">PR #</th>
                  <th className="px-4 py-3 font-semibold">Title & Department</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold">Needed By</th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 font-semibold text-right">Est. Total</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((req) => (
                  <tr key={req.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-4 py-3 font-semibold text-[#1A120B]">
                      {req.requisitionNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#1A120B]">{req.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {req.requesterName} · {req.department}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{getWarehouseName(req.warehouseId)}</td>
                    <td className="px-4 py-3 text-slate-600">{req.neededByDate}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={req.priority} />
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#1A120B]">
                      {formatCents(computeRequisitionTotalCents(req))}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={req.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailReq(req)}
                          className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#1A120B]"
                          title="View requisition"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {req.status === "Draft" && (
                          <button
                            type="button"
                            onClick={() => submitRequisition(req.id)}
                            className="rounded-md p-1.5 text-[#3C2A21] hover:bg-blue-50"
                            title="Submit for approval"
                          >
                            <Send className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {(req.status === "Draft" || req.status === "Pending Approval") && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(req)}
                            className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                            title="Cancel requisition"
                          >
                            <XCircle className="h-3.5 w-3.5" />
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

      {/* Create Requisition Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D5CEA3] bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-[#1A120B]">Create Purchase Requisition</h2>
            <p className="mt-1 text-xs text-slate-500">
              Submit requests to Organization Owner / Finance for approval (local demo state).
            </p>
            <div className="mt-4 space-y-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-[#1A120B]">Title *</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Q1 Chicago Pallet Wrap Replenishment"
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Warehouse</label>
                  <select
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Department</label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Needed By Date</label>
                  <input
                    type="date"
                    value={neededByDate}
                    onChange={(e) => setNeededByDate(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as RequisitionPriority)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  >
                    <option value="Low">Low</option>
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-[#1A120B]">Requested Line Items</span>
                  <button
                    type="button"
                    onClick={handleAddLine}
                    className="text-xs font-semibold text-[#3C2A21] hover:underline"
                  >
                    + Add Line
                  </button>
                </div>
                <div className="space-y-2">
                  {lines.map((line) => (
                    <div
                      key={line.id}
                      className="grid grid-cols-12 items-center gap-2 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] p-2"
                    >
                      <select
                        value={line.productId}
                        onChange={(e) => {
                          const p = products.find((prod) => prod.id === e.target.value);
                          setLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id
                                ? {
                                    ...l,
                                    productId: e.target.value,
                                    estimatedUnitCostCents: p?.costPriceCents ?? l.estimatedUnitCostCents,
                                  }
                                : l
                            )
                          );
                        }}
                        className="col-span-6 rounded border border-[#D5CEA3] bg-white px-2 py-1.5"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.sku} — {p.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={line.requestedQty}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id
                                ? { ...l, requestedQty: Number(e.target.value) }
                                : l
                            )
                          )
                        }
                        className="col-span-2 rounded border border-[#D5CEA3] bg-white px-2 py-1.5 text-right"
                      />
                      <div className="col-span-3 text-right font-medium text-[#1A120B]">
                        {formatCents(line.requestedQty * line.estimatedUnitCostCents)}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setLines((prev) =>
                            prev.length > 1 ? prev.filter((l) => l.id !== line.id) : prev
                          )
                        }
                        className="col-span-1 flex justify-center text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#1A120B]">Justification / Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-[#D5CEA3] px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleCreate(false)}
                  className="rounded-lg border border-[#1A120B] px-4 py-2 font-semibold text-[#1A120B] hover:bg-[#FAF8F2]"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => handleCreate(true)}
                  className="rounded-lg bg-[#1A120B] px-4 py-2 font-semibold text-white hover:bg-[#3C2A21]"
                >
                  Submit for Approval
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Details Modal */}
      {detailReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#D5CEA3] bg-white p-6 shadow-xl text-xs">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-[#1A120B]">
                    {detailReq.requisitionNumber}
                  </h2>
                  <StatusBadge status={detailReq.status} />
                </div>
                <p className="mt-0.5 text-slate-600">{detailReq.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailReq(null)}
                className="rounded-lg border border-[#D5CEA3] px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-[#D5CEA3] bg-[#FAF8F2] p-3">
              <div>
                <span className="text-slate-500">Requester:</span>{" "}
                <strong>{detailReq.requesterName}</strong>
              </div>
              <div>
                <span className="text-slate-500">Warehouse:</span>{" "}
                <strong>{getWarehouseName(detailReq.warehouseId)}</strong>
              </div>
              <div>
                <span className="text-slate-500">Approver:</span>{" "}
                <strong>{detailReq.approverName ?? "Pending assignment"}</strong>
              </div>
              <div>
                <span className="text-slate-500">Needed By:</span>{" "}
                <strong>{detailReq.neededByDate}</strong>
              </div>
            </div>
            {detailReq.rejectionReason && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-red-800">
                <strong>Rejection Reason:</strong> {detailReq.rejectionReason}
              </div>
            )}
            <table className="mt-4 w-full text-left">
              <thead className="border-b border-[#D5CEA3] text-slate-500">
                <tr>
                  <th className="py-2 font-semibold">Product</th>
                  <th className="py-2 font-semibold text-right">Qty</th>
                  <th className="py-2 font-semibold text-right">Est. Cost</th>
                  <th className="py-2 font-semibold text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detailReq.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2">
                      <div className="font-medium text-[#1A120B]">
                        {getProductName(item.productId)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {getProductSku(item.productId)}
                      </div>
                    </td>
                    <td className="py-2 text-right">{item.requestedQty}</td>
                    <td className="py-2 text-right">{formatCents(item.estimatedUnitCostCents)}</td>
                    <td className="py-2 text-right font-semibold text-[#1A120B]">
                      {formatCents(item.requestedQty * item.estimatedUnitCostCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Purchase Requisition"
        description={
          cancelTarget
            ? `Cancel ${cancelTarget.requisitionNumber}? Cancelled requisitions cannot be converted to purchase orders.`
            : ""
        }
        confirmLabel="Cancel Requisition"
        confirmTone="danger"
        onConfirm={() => {
          if (cancelTarget) {
            cancelRequisition(cancelTarget.id);
            setCancelTarget(null);
          }
        }}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}
