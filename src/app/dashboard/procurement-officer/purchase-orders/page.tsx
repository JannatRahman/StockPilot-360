"use client";

import React, { useMemo, useState } from "react";
import { Eye, FileText, Plus, Search, Send, Trash2, XCircle } from "lucide-react";
import { useProcurement } from "@/components/dashboards/procurement-officer/ProcurementContext";
import {
  ConfirmDialog,
  EmptyState,
  KpiCard,
  PageHeader,
  StatusBadge,
} from "@/components/dashboards/super-admin/ui";
import {
  computePoAcceptedQty,
  computePoOrderedQty,
  computePoOutstandingQty,
  computePoSubtotalCents,
  computePoTotalCents,
  formatCents,
  isPoOverdue,
} from "@/lib/procurement-officer/calculations";
import type { PurchaseOrder } from "@/types/procurement-officer";

interface PoLineDraft {
  id: string;
  productId: string;
  orderedQty: number;
  unitCostCents: number;
}

export default function PurchaseOrdersPage() {
  const {
    purchaseOrders,
    suppliers,
    warehouses,
    products,
    requisitions,
    grns,
    getSupplierName,
    getWarehouseName,
    getProductName,
    getProductSku,
    createPurchaseOrder,
    submitPoForApproval,
    sendPoToSupplier,
    cancelPurchaseOrder,
  } = useProcurement();

  const [tab, setTab] = useState<"all" | "pending" | "partial" | "overdue">("all");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedPo, setSelectedPo] = useState<PurchaseOrder | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PurchaseOrder | null>(null);

  const activeSuppliers = suppliers.filter((s) => s.status === "Active");
  const approvedRequisitions = requisitions.filter((r) => r.status === "Approved");

  const [supplierId, setSupplierId] = useState(activeSuppliers[0]?.id ?? "sup-uline");
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? "wh-chi");
  const [requisitionId, setRequisitionId] = useState<string>("");
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("2027-01-08");
  const [paymentTerms, setPaymentTerms] = useState("Net 30");
  const [discountDollars, setDiscountDollars] = useState("0");
  const [taxDollars, setTaxDollars] = useState("0");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<PoLineDraft[]>([
    {
      id: "pol-1",
      productId: products[0]?.id ?? "prod-1",
      orderedQty: 15,
      unitCostCents: products[0]?.costPriceCents ?? 34000,
    },
  ]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return purchaseOrders.filter((po) => {
      if (tab === "pending") {
        if (
          po.status !== "Draft" &&
          po.status !== "Pending Approval" &&
          po.status !== "Approved" &&
          po.status !== "Sent to Supplier"
        ) {
          return false;
        }
      } else if (tab === "partial" && po.status !== "Partially Received") {
        return false;
      } else if (tab === "overdue" && !isPoOverdue(po)) {
        return false;
      }

      if (
        q &&
        !po.poNumber.toLowerCase().includes(q) &&
        !getSupplierName(po.supplierId).toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [purchaseOrders, tab, search, getSupplierName]);

  const handlePrefillFromReq = (reqId: string) => {
    setRequisitionId(reqId);
    const req = requisitions.find((r) => r.id === reqId);
    if (!req) return;
    setWarehouseId(req.warehouseId);
    setExpectedDeliveryDate(req.neededByDate);
    setLines(
      req.items.map((item, idx) => ({
        id: `pol-req-${idx}-${Date.now()}`,
        productId: item.productId,
        orderedQty: item.requestedQty,
        unitCostCents: item.estimatedUnitCostCents,
      }))
    );
  };

  const draftSubtotalCents = computePoSubtotalCents(
    lines.map((l) => ({
      id: l.id,
      productId: l.productId,
      orderedQty: l.orderedQty,
      acceptedQty: 0,
      damagedQty: 0,
      rejectedQty: 0,
      unitCostCents: l.unitCostCents,
    }))
  );
  const draftDiscountCents = Math.max(0, Math.round((Number(discountDollars) || 0) * 100));
  const draftTaxCents = Math.max(0, Math.round((Number(taxDollars) || 0) * 100));
  const draftTotalCents = Math.max(0, draftSubtotalCents - draftDiscountCents + draftTaxCents);

  const handleCreatePo = (submitForApproval: boolean) => {
    if (lines.length === 0) return;
    createPurchaseOrder(
      {
        supplierId,
        warehouseId,
        requisitionId: requisitionId || null,
        orderDate: "2026-12-25",
        expectedDeliveryDate,
        status: submitForApproval ? "Pending Approval" : "Draft",
        paymentTerms,
        discountCents: draftDiscountCents,
        taxCents: draftTaxCents,
        notes: notes.trim(),
        items: lines.map((l) => ({
          id: l.id,
          productId: l.productId,
          orderedQty: Math.max(1, Number(l.orderedQty) || 1),
          acceptedQty: 0,
          damagedQty: 0,
          rejectedQty: 0,
          unitCostCents: Math.max(0, Number(l.unitCostCents) || 0),
        })),
      },
      submitForApproval
    );
    setCreateOpen(false);
    setNotes("");
    setRequisitionId("");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchase Orders"
        description="Create vendor orders, track approval & dispatch, and monitor partial receiving progress."
        badge={`${purchaseOrders.length} Orders`}
        actions={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#112D4E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1a3d66]"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Purchase Order
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="Open / Pending POs"
          value={String(
            purchaseOrders.filter((p) => p.status !== "Received" && p.status !== "Cancelled").length
          )}
          icon={FileText}
          subtitle="Active procurement pipeline"
        />
        <KpiCard
          title="Partially Received"
          value={String(purchaseOrders.filter((p) => p.status === "Partially Received").length)}
          icon={FileText}
          subtitle="Awaiting remaining tranches"
        />
        <KpiCard
          title="Overdue Deliveries"
          value={String(purchaseOrders.filter((p) => isPoOverdue(p)).length)}
          icon={FileText}
          subtitle="Past expected delivery date"
        />
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: "All POs" },
            { id: "pending", label: "Pending / Sent" },
            { id: "partial", label: "Partially Received" },
            { id: "overdue", label: "Overdue" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === item.id
                  ? "bg-[#112D4E] text-white"
                  : "bg-[#F8FAFD] text-slate-600 hover:bg-[#DBE2EF]/50"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px]">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PO # or supplier..."
            className="w-full rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] py-1.5 pr-3 pl-9 text-xs text-[#112D4E] outline-none focus:border-[#3F72AF]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No purchase orders match"
              description="Try switching tabs or clearing your search."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">PO #</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold">Expected Date</th>
                  <th className="px-4 py-3 font-semibold">Received / Ordered</th>
                  <th className="px-4 py-3 font-semibold text-right">Total</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((po) => {
                  const overdue = isPoOverdue(po);
                  return (
                    <tr key={po.id} className="hover:bg-[#F8FAFD]">
                      <td className="px-4 py-3 font-semibold text-[#112D4E]">{po.poNumber}</td>
                      <td className="px-4 py-3 font-medium text-slate-700">
                        {getSupplierName(po.supplierId)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{getWarehouseName(po.warehouseId)}</td>
                      <td className="px-4 py-3">
                        <span className={overdue ? "font-semibold text-red-600" : "text-slate-600"}>
                          {po.expectedDeliveryDate}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {computePoAcceptedQty(po)} / {computePoOrderedQty(po)} (
                        {computePoOutstandingQty(po)} open)
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#112D4E]">
                        {formatCents(computePoTotalCents(po))}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={po.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedPo(po)}
                            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#112D4E]"
                            title="View PO details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {po.status === "Draft" && (
                            <button
                              type="button"
                              onClick={() => submitPoForApproval(po.id)}
                              className="rounded-md p-1.5 text-[#3F72AF] hover:bg-blue-50"
                              title="Submit for approval"
                            >
                              <Send className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {po.status === "Approved" && (
                            <button
                              type="button"
                              onClick={() => sendPoToSupplier(po.id)}
                              className="rounded-md bg-[#3F72AF]/10 px-2 py-1 text-[11px] font-semibold text-[#3F72AF] hover:bg-[#3F72AF]/20"
                            >
                              Send PO
                            </button>
                          )}
                          {(po.status === "Draft" || po.status === "Pending Approval") && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(po)}
                              className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                              title="Cancel PO"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create PO Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DBE2EF] bg-white p-6 shadow-xl text-xs">
            <h2 className="text-base font-semibold text-[#112D4E]">Create Purchase Order</h2>
            <p className="mt-1 text-slate-500">
              Line totals, discounts, and tax are calculated in integer cents (local demo state).
            </p>
            <div className="mt-4 space-y-4">
              {approvedRequisitions.length > 0 && (
                <div>
                  <label className="mb-1 block font-semibold text-[#112D4E]">
                    Convert Approved Requisition (Optional)
                  </label>
                  <select
                    value={requisitionId}
                    onChange={(e) => handlePrefillFromReq(e.target.value)}
                    className="w-full rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2"
                  >
                    <option value="">— Standalone Purchase Order —</option>
                    {approvedRequisitions.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.requisitionNumber} — {r.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[#112D4E]">Supplier</label>
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2"
                  >
                    {activeSuppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.paymentTerms})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#112D4E]">Destination Warehouse</label>
                  <select
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#112D4E]">Expected Delivery</label>
                  <input
                    type="date"
                    value={expectedDeliveryDate}
                    onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                    className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#112D4E]">Payment Terms</label>
                  <input
                    type="text"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-[#112D4E]">Order Lines</span>
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        {
                          id: `pol-${Date.now()}`,
                          productId: products[0]?.id ?? "prod-1",
                          orderedQty: 10,
                          unitCostCents: products[0]?.costPriceCents ?? 1000,
                        },
                      ])
                    }
                    className="font-semibold text-[#3F72AF] hover:underline"
                  >
                    + Add Line
                  </button>
                </div>
                <div className="space-y-2">
                  {lines.map((line) => (
                    <div
                      key={line.id}
                      className="grid grid-cols-12 items-center gap-2 rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] p-2"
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
                                    unitCostCents: p?.costPriceCents ?? l.unitCostCents,
                                  }
                                : l
                            )
                          );
                        }}
                        className="col-span-6 rounded border border-[#DBE2EF] bg-white px-2 py-1.5"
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
                        value={line.orderedQty}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, orderedQty: Number(e.target.value) } : l
                            )
                          )
                        }
                        className="col-span-2 rounded border border-[#DBE2EF] bg-white px-2 py-1.5 text-right"
                      />
                      <div className="col-span-3 text-right font-semibold text-[#112D4E]">
                        {formatCents(line.orderedQty * line.unitCostCents)}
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

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[#112D4E]">Discount ($)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={discountDollars}
                    onChange={(e) => setDiscountDollars(e.target.value)}
                    className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#112D4E]">Estimated Tax ($)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={taxDollars}
                    onChange={(e) => setTaxDollars(e.target.value)}
                    className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#DBE2EF] bg-[#F8FAFD] p-3 text-right">
                <div className="text-slate-600">Subtotal: {formatCents(draftSubtotalCents)}</div>
                <div className="text-sm font-bold text-[#112D4E]">
                  PO Total: {formatCents(draftTotalCents)}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#112D4E]">Delivery Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-[#DBE2EF] px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleCreatePo(false)}
                  className="rounded-lg border border-[#112D4E] px-4 py-2 font-semibold text-[#112D4E] hover:bg-[#F8FAFD]"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => handleCreatePo(true)}
                  className="rounded-lg bg-[#112D4E] px-4 py-2 font-semibold text-white hover:bg-[#1a3d66]"
                >
                  Submit for Approval
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PO Details Modal */}
      {selectedPo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DBE2EF] bg-white p-6 shadow-xl text-xs">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-[#112D4E]">{selectedPo.poNumber}</h2>
                  <StatusBadge status={selectedPo.status} />
                </div>
                <p className="mt-0.5 text-slate-500">
                  {getSupplierName(selectedPo.supplierId)} → {getWarehouseName(selectedPo.warehouseId)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPo(null)}
                className="rounded-lg border border-[#DBE2EF] px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-[#DBE2EF] bg-[#F8FAFD] p-3">
              <div>
                <span className="text-slate-500">Order Date:</span>{" "}
                <strong>{selectedPo.orderDate}</strong>
              </div>
              <div>
                <span className="text-slate-500">Expected Delivery:</span>{" "}
                <strong>{selectedPo.expectedDeliveryDate}</strong>
              </div>
              <div>
                <span className="text-slate-500">Payment Terms:</span>{" "}
                <strong>{selectedPo.paymentTerms}</strong>
              </div>
              <div>
                <span className="text-slate-500">Approved By:</span>{" "}
                <strong>{selectedPo.approvedBy ?? "Pending"}</strong>
              </div>
            </div>

            <table className="mt-4 w-full text-left">
              <thead className="border-b border-[#DBE2EF] text-slate-500">
                <tr>
                  <th className="py-2 font-semibold">Product</th>
                  <th className="py-2 font-semibold text-right">Ordered</th>
                  <th className="py-2 font-semibold text-right">Accepted</th>
                  <th className="py-2 font-semibold text-right">Unit Cost</th>
                  <th className="py-2 font-semibold text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedPo.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2">
                      <div className="font-medium text-[#112D4E]">{getProductName(item.productId)}</div>
                      <div className="text-[11px] text-slate-500">{getProductSku(item.productId)}</div>
                    </td>
                    <td className="py-2 text-right">{item.orderedQty}</td>
                    <td className="py-2 text-right">{item.acceptedQty}</td>
                    <td className="py-2 text-right">{formatCents(item.unitCostCents)}</td>
                    <td className="py-2 text-right font-semibold text-[#112D4E]">
                      {formatCents(item.orderedQty * item.unitCostCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-3 rounded-xl border border-[#DBE2EF] bg-[#F8FAFD] p-3 text-right">
              <div>Subtotal: {formatCents(computePoSubtotalCents(selectedPo.items))}</div>
              <div>Discount: -{formatCents(selectedPo.discountCents)}</div>
              <div>Tax: +{formatCents(selectedPo.taxCents)}</div>
              <div className="mt-1 text-sm font-bold text-[#112D4E]">
                Total: {formatCents(computePoTotalCents(selectedPo))}
              </div>
            </div>

            {(() => {
              const linkedGrns = grns.filter((g) => g.poId === selectedPo.id);
              if (linkedGrns.length === 0) return null;
              return (
                <div className="mt-4">
                  <h3 className="font-semibold text-[#112D4E]">Linked Warehouse GRNs (Read-Only)</h3>
                  <div className="mt-2 space-y-2">
                    {linkedGrns.map((g) => (
                      <div
                        key={g.id}
                        className="flex items-center justify-between rounded-lg border border-[#DBE2EF] px-3 py-2"
                      >
                        <div>
                          <span className="font-semibold text-[#112D4E]">{g.grnNumber}</span> ·{" "}
                          {g.receivedDate} · Bin {g.locationCode}
                        </div>
                        <div className="text-slate-600">
                          Accepted: {g.acceptedQty} | Damaged: {g.damagedQty}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Purchase Order"
        description={
          cancelTarget
            ? `Cancel ${cancelTarget.poNumber}? This updates the local demo status to Cancelled.`
            : ""
        }
        confirmLabel="Cancel PO"
        confirmTone="danger"
        onConfirm={() => {
          if (cancelTarget) {
            cancelPurchaseOrder(cancelTarget.id);
            setCancelTarget(null);
          }
        }}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}
