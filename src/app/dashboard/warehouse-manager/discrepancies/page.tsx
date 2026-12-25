"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Search,
  X,
} from "lucide-react";
import { useWarehouse } from "@/components/dashboards/warehouse-manager/WarehouseContext";
import {
  KpiCard,
  PageHeader,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/super-admin/ui";
import type {
  DiscrepancyStatus,
  WarehouseDiscrepancy,
} from "@/types/warehouse-manager";

export default function WarehouseDiscrepanciesPage() {
  const { warehouses, products, discrepancies, updateDiscrepancy } =
    useWarehouse();

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [selected, setSelected] = useState<WarehouseDiscrepancy | null>(null);
  const [editStatus, setEditStatus] = useState<DiscrepancyStatus>("Open");
  const [editNotes, setEditNotes] = useState("");
  const [editResolution, setEditResolution] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const summary = useMemo(
    () => ({
      total: discrepancies.length,
      open: discrepancies.filter((d) => d.status === "Open").length,
      investigating: discrepancies.filter(
        (d) => d.status === "Under Investigation"
      ).length,
      critical: discrepancies.filter((d) => d.severity === "Critical").length,
      resolved: discrepancies.filter((d) => d.status === "Resolved").length,
    }),
    [discrepancies]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return discrepancies.filter((d) => {
      const prod = products.find((p) => p.id === d.productId);
      const matchesSearch =
        !q ||
        d.id.toLowerCase().includes(q) ||
        d.relatedRecord.toLowerCase().includes(q) ||
        (prod?.name.toLowerCase().includes(q) ?? false);
      const matchesType = typeFilter === "all" || d.type === typeFilter;
      const matchesStatus = statusFilter === "all" || d.status === statusFilter;
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [discrepancies, products, search, typeFilter, statusFilter]);

  const openDetails = (d: WarehouseDiscrepancy) => {
    setSelected(d);
    setEditStatus(d.status);
    setEditNotes(d.investigationNotes);
    setEditResolution(d.proposedResolution);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    updateDiscrepancy(selected.id, editStatus, editNotes, editResolution);
    setFeedback(
      `Updated investigation notes for ${selected.id} in demo data.`
    );
    setSelected(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operational Discrepancies"
        description="Track and investigate variances from receiving, transfers, picking, dispatch, and stock counts."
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

      <section className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <KpiCard title="Total" value={summary.total} icon={AlertTriangle} />
        <KpiCard title="Open" value={summary.open} icon={AlertTriangle} />
        <KpiCard
          title="Investigating"
          value={summary.investigating}
          icon={AlertTriangle}
        />
        <KpiCard title="Critical" value={summary.critical} icon={AlertTriangle} />
        <KpiCard title="Resolved" value={summary.resolved} icon={CheckCircle2} />
      </section>

      <div className="rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ID, related record, or product..."
              className="w-full rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] py-2 pl-9 pr-3 text-xs text-[#112D4E]"
            />
          </div>
          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2 text-xs text-[#112D4E]"
          >
            <option value="all">All Types</option>
            <option value="Receiving">Receiving</option>
            <option value="Transfer">Transfer</option>
            <option value="Stock Count">Stock Count</option>
            <option value="Picking">Picking</option>
            <option value="Dispatch">Dispatch</option>
          </select>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2 text-xs text-[#112D4E]"
          >
            <option value="all">All Statuses</option>
            <option value="Open">Open</option>
            <option value="Under Investigation">Under Investigation</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Resolved">Resolved</option>
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
              <tr>
                <th className="px-4 py-3.5 font-medium">ID</th>
                <th className="px-3 py-3.5 font-medium">Type / Record</th>
                <th className="px-3 py-3.5 font-medium">Product</th>
                <th className="px-3 py-3.5 font-medium">Warehouse</th>
                <th className="px-3 py-3.5 font-medium">Diff</th>
                <th className="px-3 py-3.5 font-medium">Reported</th>
                <th className="px-3 py-3.5 font-medium">Status</th>
                <th className="px-4 py-3.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DBE2EF]/70">
              {filtered.map((d) => {
                const prod = products.find((p) => p.id === d.productId);
                const wh = warehouses.find((w) => w.id === d.warehouseId);
                return (
                  <tr key={d.id} className="hover:bg-[#F8FAFD]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#112D4E]">
                      {d.id}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-[#112D4E]">{d.type}</p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {d.relatedRecord}
                      </p>
                    </td>
                    <td className="px-3 py-3 font-medium text-[#112D4E]">
                      {prod?.name}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{wh?.code}</td>
                    <td className="px-3 py-3 font-bold text-rose-600">
                      {d.difference}
                    </td>
                    <td className="px-3 py-3 text-slate-500">
                      {formatDate(d.reportedDate)}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge
                        status={
                          d.status === "Resolved"
                            ? "active"
                            : d.severity === "Critical"
                            ? "suspended"
                            : "warning"
                        }
                        label={d.status}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetails(d)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#DBE2EF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#112D4E]"
                      >
                        <Eye className="h-3 w-3" />
                        Investigate
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {selected ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-xl border border-[#DBE2EF] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#DBE2EF] pb-3">
              <h2 className="text-base font-semibold text-[#112D4E]">
                Discrepancy {selected.id} — {selected.relatedRecord}
              </h2>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <p className="text-slate-600">
                Expected: <strong>{selected.expectedQty}</strong> • Actual:{" "}
                <strong>{selected.actualQty}</strong> • Variance:{" "}
                <strong className="text-rose-600">{selected.difference}</strong>
              </p>
              <div>
                <label className="mb-1 block font-medium text-[#112D4E]">
                  Investigation Status (Simulated)
                </label>
                <select
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(e.target.value as DiscrepancyStatus)
                  }
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E]"
                >
                  <option value="Open">Open</option>
                  <option value="Under Investigation">Under Investigation</option>
                  <option value="Pending Review">Pending Review</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#112D4E]">
                  Investigation Notes
                </label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-xs text-[#112D4E]"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#112D4E]">
                  Proposed Resolution
                </label>
                <textarea
                  rows={2}
                  value={editResolution}
                  onChange={(e) => setEditResolution(e.target.value)}
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-xs text-[#112D4E]"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg border border-[#DBE2EF] px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#112D4E] px-4 py-2 text-xs font-medium text-white"
              >
                Save Notes
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
