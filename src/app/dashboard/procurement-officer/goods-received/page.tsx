"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, PackageCheck, Search } from "lucide-react";
import { useProcurement } from "@/components/dashboards/procurement-officer/ProcurementContext";
import { EmptyState, KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { computePoOutstandingQty, isPoOverdue } from "@/lib/procurement-officer/calculations";
import type {
  DiscrepancyResolutionStatus,
  ProcurementGrnSummary,
  ReceivingDiscrepancy,
} from "@/types/procurement-officer";

export default function GoodsReceivedMonitoringPage() {
  const {
    grns,
    discrepancies,
    purchaseOrders,
    getSupplierName,
    getWarehouseName,
    getProductName,
    updateDiscrepancy,
  } = useProcurement();

  const [tab, setTab] = useState<"grns" | "discrepancies" | "expected">("grns");
  const [search, setSearch] = useState("");
  const [selectedGrn, setSelectedGrn] = useState<ProcurementGrnSummary | null>(null);
  const [editingDisc, setEditingDisc] = useState<ReceivingDiscrepancy | null>(null);
  const [discStatus, setDiscStatus] = useState<DiscrepancyResolutionStatus>("Open");
  const [discNotes, setDiscNotes] = useState("");

  const filteredGrns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return grns.filter(
      (g) =>
        !q ||
        g.grnNumber.toLowerCase().includes(q) ||
        g.poNumber.toLowerCase().includes(q) ||
        getSupplierName(g.supplierId).toLowerCase().includes(q)
    );
  }, [grns, search, getSupplierName]);

  const expectedPos = useMemo(
    () =>
      purchaseOrders.filter(
        (po) =>
          po.status === "Sent to Supplier" ||
          po.status === "Approved" ||
          po.status === "Partially Received"
      ),
    [purchaseOrders]
  );

  const openDiscrepancyCount = discrepancies.filter((d) => d.resolutionStatus !== "Resolved").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Receiving & GRN Monitoring"
        description="Read-only visibility into Goods Received Notes (GRNs) recorded by Warehouse Managers and supplier discrepancy coordination."
        badge="Warehouse Read-Only"
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="Recorded GRNs"
          value={String(grns.length)}
          icon={PackageCheck}
          subtitle="Logged by warehouse receiving teams"
        />
        <KpiCard
          title="Open Discrepancies"
          value={String(openDiscrepancyCount)}
          icon={AlertTriangle}
          subtitle="Damaged or short-shipped lines"
        />
        <KpiCard
          title="Expected / Overdue POs"
          value={String(expectedPos.length)}
          icon={CheckCircle2}
          subtitle={`${expectedPos.filter((p) => isPoOverdue(p)).length} overdue`}
        />
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "grns", label: `GRN History (${grns.length})` },
            { id: "discrepancies", label: `Discrepancies (${discrepancies.length})` },
            { id: "expected", label: `Expected Deliveries (${expectedPos.length})` },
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
            placeholder="Search GRN #, PO #, or supplier..."
            className="w-full rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] py-1.5 pr-3 pl-9 text-xs text-[#112D4E] outline-none focus:border-[#3F72AF]"
          />
        </div>
      </div>

      {tab === "grns" && (
        <div className="overflow-hidden rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
          {filteredGrns.length === 0 ? (
            <div className="p-8">
              <EmptyState title="No GRNs found" description="Try clearing your search query." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">GRN #</th>
                    <th className="px-4 py-3 font-semibold">PO #</th>
                    <th className="px-4 py-3 font-semibold">Supplier</th>
                    <th className="px-4 py-3 font-semibold">Warehouse</th>
                    <th className="px-4 py-3 font-semibold">Received Date</th>
                    <th className="px-4 py-3 font-semibold text-right">Accepted / Damaged</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">View</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredGrns.map((grn) => (
                    <tr key={grn.id} className="hover:bg-[#F8FAFD]">
                      <td className="px-4 py-3 font-semibold text-[#112D4E]">{grn.grnNumber}</td>
                      <td className="px-4 py-3 font-medium text-[#3F72AF]">{grn.poNumber}</td>
                      <td className="px-4 py-3 text-slate-700">{getSupplierName(grn.supplierId)}</td>
                      <td className="px-4 py-3 text-slate-600">{getWarehouseName(grn.warehouseId)}</td>
                      <td className="px-4 py-3 text-slate-600">{grn.receivedDate}</td>
                      <td className="px-4 py-3 text-right">
                        <span className="font-semibold text-emerald-700">{grn.acceptedQty}</span>
                        {" / "}
                        <span className={grn.damagedQty > 0 ? "font-semibold text-red-600" : "text-slate-500"}>
                          {grn.damagedQty}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={grn.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedGrn(grn)}
                          className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#112D4E]"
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
      )}

      {tab === "discrepancies" && (
        <div className="overflow-hidden rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">GRN / PO</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Issue</th>
                  <th className="px-4 py-3 font-semibold text-right">Affected Qty</th>
                  <th className="px-4 py-3 font-semibold">Resolution</th>
                  <th className="px-4 py-3 font-semibold text-right">Coordinate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {discrepancies.map((d) => (
                  <tr key={d.id} className="hover:bg-[#F8FAFD]">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#112D4E]">{d.grnNumber}</div>
                      <div className="text-[11px] text-slate-500">{d.poNumber}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{getSupplierName(d.supplierId)}</td>
                    <td className="px-4 py-3 text-slate-700">{getProductName(d.productId)}</td>
                    <td className="px-4 py-3 font-medium text-amber-700">{d.discrepancyType}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#112D4E]">
                      {d.affectedQty}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={d.resolutionStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDisc(d);
                          setDiscStatus(d.resolutionStatus);
                          setDiscNotes(d.coordinationNotes);
                        }}
                        className="rounded-lg border border-[#DBE2EF] px-2.5 py-1 text-[11px] font-semibold text-[#3F72AF] hover:bg-[#F8FAFD]"
                      >
                        Update Note
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "expected" && (
        <div className="overflow-hidden rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">PO #</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold">Expected Delivery</th>
                  <th className="px-4 py-3 font-semibold text-right">Outstanding Units</th>
                  <th className="px-4 py-3 font-semibold">Schedule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expectedPos.map((po) => {
                  const overdue = isPoOverdue(po);
                  return (
                    <tr key={po.id} className="hover:bg-[#F8FAFD]">
                      <td className="px-4 py-3 font-semibold text-[#112D4E]">{po.poNumber}</td>
                      <td className="px-4 py-3 text-slate-700">{getSupplierName(po.supplierId)}</td>
                      <td className="px-4 py-3 text-slate-600">{getWarehouseName(po.warehouseId)}</td>
                      <td className="px-4 py-3">{po.expectedDeliveryDate}</td>
                      <td className="px-4 py-3 text-right font-semibold text-[#112D4E]">
                        {computePoOutstandingQty(po)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={overdue ? "Overdue" : "Scheduled"} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* GRN Detail Modal */}
      {selectedGrn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#DBE2EF] bg-white p-6 shadow-xl text-xs">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#112D4E]">{selectedGrn.grnNumber}</h2>
                <p className="text-slate-500">
                  Linked to {selectedGrn.poNumber} · Recorded by {selectedGrn.recordedBy}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGrn(null)}
                className="rounded-lg border border-[#DBE2EF] px-3 py-1.5 font-medium text-slate-600"
              >
                Close
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#DBE2EF] bg-[#F8FAFD] p-3">
              <div>
                <span className="text-slate-500">Supplier:</span>{" "}
                <strong>{getSupplierName(selectedGrn.supplierId)}</strong>
              </div>
              <div>
                <span className="text-slate-500">Warehouse:</span>{" "}
                <strong>{getWarehouseName(selectedGrn.warehouseId)}</strong>
              </div>
              <div>
                <span className="text-slate-500">Accepted:</span>{" "}
                <strong className="text-emerald-700">{selectedGrn.acceptedQty}</strong>
              </div>
              <div>
                <span className="text-slate-500">Damaged / Rejected:</span>{" "}
                <strong className="text-red-600">
                  {selectedGrn.damagedQty} / {selectedGrn.rejectedQty}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Bin Location:</span>{" "}
                <strong>{selectedGrn.locationCode}</strong>
              </div>
              <div>
                <span className="text-slate-500">Received Date:</span>{" "}
                <strong>{selectedGrn.receivedDate}</strong>
              </div>
            </div>
            <p className="mt-3 text-slate-600">
              <strong>Warehouse Notes:</strong> {selectedGrn.notes}
            </p>
          </div>
        </div>
      )}

      {/* Discrepancy Coordination Modal */}
      {editingDisc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#DBE2EF] bg-white p-6 shadow-xl text-xs">
            <h2 className="text-base font-semibold text-[#112D4E]">
              Coordinate Discrepancy — {editingDisc.grnNumber}
            </h2>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block font-semibold text-[#112D4E]">Resolution Status</label>
                <select
                  value={discStatus}
                  onChange={(e) => setDiscStatus(e.target.value as DiscrepancyResolutionStatus)}
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2"
                >
                  <option value="Open">Open</option>
                  <option value="Supplier Contacted">Supplier Contacted</option>
                  <option value="Credit Note Issued">Credit Note Issued</option>
                  <option value="Replacement Shipped">Replacement Shipped</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#112D4E]">Coordination Notes</label>
                <textarea
                  rows={3}
                  value={discNotes}
                  onChange={(e) => setDiscNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingDisc(null)}
                  className="rounded-lg border border-[#DBE2EF] px-4 py-2 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateDiscrepancy(editingDisc.id, discStatus, discNotes);
                    setEditingDisc(null);
                  }}
                  className="rounded-lg bg-[#112D4E] px-4 py-2 font-semibold text-white"
                >
                  Save Update
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
