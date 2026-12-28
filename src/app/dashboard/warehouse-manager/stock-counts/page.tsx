"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Plus,
  X,
} from "lucide-react";
import { useWarehouse } from "@/components/dashboards/warehouse-manager/WarehouseContext";
import {
  KpiCard,
  PageHeader,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/super-admin/ui";
import {
  WAREHOUSE_REFERENCE_DATE,
  calculateCountDiscrepancies,
} from "@/lib/warehouse-manager/calculations";
import type {
  StockCountItem,
  StockCountSession,
  StockCountType,
} from "@/types/warehouse-manager";
import { PersistentStockCounts } from "./PersistentStockCounts";

export default function WarehouseStockCountsPage() {
  const {
    warehouses,
    locations,
    products,
    stockCounts,
    startStockCount,
    updateCountItems,
  } = useWarehouse();

  const [startOpen, setStartOpen] = useState(false);
  const [whId, setWhId] = useState(warehouses[0]?.id ?? "");
  const [locCode, setLocCode] = useState(locations[0]?.code ?? "");
  const [countType, setCountType] = useState<StockCountType>("Cycle Count");
  const [scheduledDate, setScheduledDate] = useState(WAREHOUSE_REFERENCE_DATE);
  const [notes, setNotes] = useState("");

  const [activeSession, setActiveSession] = useState<StockCountSession | null>(
    null
  );
  const [draftItems, setDraftItems] = useState<StockCountItem[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const summary = useMemo(
    () => ({
      total: stockCounts.length,
      active: stockCounts.filter(
        (c) => c.status === "In Progress" || c.status === "Scheduled"
      ).length,
      submitted: stockCounts.filter((c) => c.status === "Submitted").length,
      completed: stockCounts.filter((c) => c.status === "Completed").length,
    }),
    [stockCounts]
  );

  const openExecution = (session: StockCountSession) => {
    setActiveSession(session);
    setDraftItems(session.items.map((it) => ({ ...it })));
  };

  const handleCreateSession = (e: React.FormEvent) => {
    e.preventDefault();
    const created = startStockCount({
      warehouseId: whId,
      locationCode: locCode,
      countType,
      scheduledDate,
      notes,
    });
    setStartOpen(false);
    setNotes("");
    openExecution(created);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Counts & Cycle Counts"
        description="Execute physical warehouse counts and submit variances for Inventory Manager review."
        actions={
          <button
            type="button"
            onClick={() => setStartOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
          >
            <Plus className="h-4 w-4" />
            Start Stock Count
          </button>
        }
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

      <PersistentStockCounts />

      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <KpiCard title="Total Sessions" value={summary.total} icon={ClipboardCheck} />
        <KpiCard title="Pending / Active" value={summary.active} icon={Clock} />
        <KpiCard title="Submitted" value={summary.submitted} icon={ClipboardCheck} />
        <KpiCard title="Completed" value={summary.completed} icon={CheckCircle2} />
      </section>

      <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
              <tr>
                <th className="px-4 py-3.5 font-medium">Count ID</th>
                <th className="px-3 py-3.5 font-medium">Warehouse / Location</th>
                <th className="px-3 py-3.5 font-medium">Type</th>
                <th className="px-3 py-3.5 font-medium">Progress / Variances</th>
                <th className="px-3 py-3.5 font-medium">Scheduled</th>
                <th className="px-3 py-3.5 font-medium">Status</th>
                <th className="px-4 py-3.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/70">
              {stockCounts.map((c) => {
                const wh = warehouses.find((w) => w.id === c.warehouseId);
                const stats = calculateCountDiscrepancies(c);
                const canExecute =
                  c.status === "In Progress" || c.status === "Scheduled";

                return (
                  <tr key={c.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#1A120B]">
                      {c.id}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-[#1A120B]">{wh?.name}</p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {c.locationCode}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-slate-700">{c.countType}</td>
                    <td className="px-3 py-3 text-slate-700">
                      {stats.counted}/{c.items.length} counted •{" "}
                      <span
                        className={
                          stats.discrepancies > 0
                            ? "font-semibold text-rose-600"
                            : "text-emerald-600"
                        }
                      >
                        {stats.discrepancies} variance(s)
                      </span>
                    </td>
                    <td className="px-3 py-3 text-slate-500">
                      {formatDate(c.scheduledDate)}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge
                        status={
                          c.status === "Completed"
                            ? "active"
                            : c.status === "Submitted"
                            ? "info"
                            : "trial"
                        }
                        label={c.status}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openExecution(c)}
                        className="rounded-md bg-[#1A120B] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#3C2A21]"
                      >
                        {canExecute ? "Execute Count" : "View Count"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Start Count Modal */}
      {startOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateSession}
            className="w-full max-w-md rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
              <h2 className="text-base font-semibold text-[#1A120B]">
                Start Stock Count Session
              </h2>
              <button
                type="button"
                onClick={() => setStartOpen(false)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Warehouse
                </label>
                <select
                  value={whId}
                  onChange={(e) => setWhId(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Storage Location
                </label>
                <select
                  value={locCode}
                  onChange={(e) => setLocCode(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
                >
                  {locations
                    .filter((l) => l.warehouseId === whId)
                    .map((l) => (
                      <option key={l.id} value={l.code}>
                        {l.code}
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-medium text-[#1A120B]">
                    Count Type
                  </label>
                  <select
                    value={countType}
                    onChange={(e) =>
                      setCountType(e.target.value as StockCountType)
                    }
                    className="w-full rounded-lg border border-[#D5CEA3] px-2.5 py-2 text-xs text-[#1A120B]"
                  >
                    <option value="Cycle Count">Cycle Count</option>
                    <option value="Full Stock Count">Full Stock Count</option>
                    <option value="Location-Based Count">
                      Location-Based Count
                    </option>
                    <option value="Product-Based Count">
                      Product-Based Count
                    </option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#1A120B]">
                    Scheduled Date
                  </label>
                  <input
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-2.5 py-2 text-xs text-[#1A120B]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-xs text-[#1A120B]"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStartOpen(false)}
                className="rounded-lg border border-[#D5CEA3] px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white"
              >
                Start Session
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Count Execution Modal */}
      {activeSession ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
              <h2 className="text-base font-semibold text-[#1A120B]">
                {activeSession.id} — {activeSession.countType}
              </h2>
              <button
                type="button"
                onClick={() => setActiveSession(null)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Product</th>
                    <th className="px-3 py-2 font-medium">System Qty</th>
                    <th className="px-3 py-2 font-medium">Physical Qty</th>
                    <th className="px-3 py-2 font-medium">Discrepancy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5CEA3]/70">
                  {draftItems.map((it, idx) => {
                    const prod = products.find((p) => p.id === it.productId);
                    const diff =
                      it.physicalQty === null
                        ? 0
                        : it.physicalQty - it.systemQty;
                    const readOnly =
                      activeSession.status === "Submitted" ||
                      activeSession.status === "Completed";

                    return (
                      <tr key={it.productId}>
                        <td className="px-3 py-2.5 font-medium text-[#1A120B]">
                          {prod?.name} ({prod?.sku})
                        </td>
                        <td className="px-3 py-2.5">{it.systemQty}</td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            min={0}
                            disabled={readOnly}
                            value={it.physicalQty ?? ""}
                            onChange={(e) => {
                              const val =
                                e.target.value === ""
                                  ? null
                                  : Number(e.target.value);
                              setDraftItems((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, physicalQty: val } : row
                                )
                              );
                            }}
                            className="w-24 rounded border border-[#D5CEA3] px-2 py-1 text-xs"
                          />
                        </td>
                        <td
                          className={`px-3 py-2.5 font-bold ${
                            diff > 0
                              ? "text-emerald-600"
                              : diff < 0
                              ? "text-rose-600"
                              : "text-slate-500"
                          }`}
                        >
                          {it.physicalQty === null
                            ? "—"
                            : diff > 0
                            ? `+${diff}`
                            : diff}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {activeSession.status !== "Submitted" &&
            activeSession.status !== "Completed" ? (
              <div className="mt-5 flex justify-end gap-2 border-t border-[#D5CEA3] pt-4">
                <button
                  type="button"
                  onClick={() => {
                    updateCountItems(activeSession.id, draftItems, false);
                    setFeedback(`Draft saved locally for ${activeSession.id}.`);
                    setActiveSession(null);
                  }}
                  className="rounded-lg border border-[#D5CEA3] px-4 py-2 text-xs font-medium text-[#1A120B]"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateCountItems(activeSession.id, draftItems, true);
                    setFeedback(
                      `Stock count ${activeSession.id} submitted for review (stock balances remain unchanged).`
                    );
                    setActiveSession(null);
                  }}
                  className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
                >
                  Submit for Review
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
