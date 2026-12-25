"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  PackageCheck,
  Send,
  Truck,
  X,
} from "lucide-react";
import { useWarehouse } from "@/components/dashboards/warehouse-manager/WarehouseContext";
import {
  KpiCard,
  PageHeader,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/super-admin/ui";
import { calculateTransferInTransit } from "@/lib/warehouse-manager/calculations";
import type { WarehouseTransfer } from "@/types/warehouse-manager";

export default function WarehouseTransfersPage() {
  const {
    warehouses,
    products,
    transfers,
    dispatchTransfer,
    receiveTransfer,
  } = useWarehouse();

  const [tab, setTab] = useState<"outgoing" | "incoming" | "history">(
    "outgoing"
  );
  const [dispatchTarget, setDispatchTarget] =
    useState<WarehouseTransfer | null>(null);
  const [dispatchQty, setDispatchQty] = useState("0");
  const [dispatchNotes, setDispatchNotes] = useState("");

  const [receiveTarget, setReceiveTarget] =
    useState<WarehouseTransfer | null>(null);
  const [accQty, setAccQty] = useState("0");
  const [dmgQty, setDmgQty] = useState("0");
  const [missQty, setMissQty] = useState("0");
  const [receiveNotes, setReceiveNotes] = useState("");

  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const summary = useMemo(
    () => ({
      total: transfers.length,
      approved: transfers.filter((t) => t.status === "Approved").length,
      inTransit: transfers.filter((t) => t.status === "In Transit").length,
      completed: transfers.filter((t) => t.status === "Completed").length,
      discrepancy: transfers.filter((t) => t.status === "Discrepancy").length,
    }),
    [transfers]
  );

  const outgoing = transfers.filter((t) => t.status === "Approved");
  const incoming = transfers.filter(
    (t) => t.status === "In Transit" || t.status === "Partially Received"
  );

  const handleDispatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchTarget) return;
    const qty = Number(dispatchQty);
    if (
      Number.isNaN(qty) ||
      qty <= 0 ||
      qty > dispatchTarget.approvedQty
    ) {
      setError(
        `Dispatch quantity must be between 1 and ${dispatchTarget.approvedQty}.`
      );
      return;
    }
    dispatchTransfer(dispatchTarget.id, qty, dispatchNotes);
    setFeedback(
      `Transfer dispatch recorded locally for ${dispatchTarget.id} (${qty} units now In Transit).`
    );
    setDispatchTarget(null);
    setError("");
  };

  const handleReceiveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget) return;
    const remaining = calculateTransferInTransit(receiveTarget);
    const a = Number(accQty);
    const d = Number(dmgQty);
    const m = Number(missQty);

    if (
      Number.isNaN(a) ||
      Number.isNaN(d) ||
      Number.isNaN(m) ||
      a < 0 ||
      d < 0 ||
      m < 0 ||
      a + d + m <= 0 ||
      a + d + m > remaining
    ) {
      setError(
        `Accepted + Damaged + Missing must be between 1 and remaining in-transit quantity (${remaining}).`
      );
      return;
    }

    receiveTransfer(receiveTarget.id, a, d, m, receiveNotes);
    setFeedback(
      `Transfer receipt recorded locally for ${receiveTarget.id} (${a} accepted).`
    );
    setReceiveTarget(null);
    setError("");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warehouse Transfers"
        description="Dispatch approved outgoing transfers and receive in-transit stock at destination warehouses."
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
        <KpiCard title="Total" value={summary.total} icon={ArrowLeftRight} />
        <KpiCard title="Ready to Dispatch" value={summary.approved} icon={Send} />
        <KpiCard title="In Transit" value={summary.inTransit} icon={Truck} />
        <KpiCard title="Completed" value={summary.completed} icon={CheckCircle2} />
        <KpiCard
          title="Discrepancies"
          value={summary.discrepancy}
          icon={AlertTriangle}
        />
      </section>

      <div className="flex flex-wrap gap-2 border-b border-[#DBE2EF] pb-3">
        <button
          type="button"
          onClick={() => setTab("outgoing")}
          className={`rounded-lg px-3.5 py-2 text-xs font-medium ${
            tab === "outgoing"
              ? "bg-[#112D4E] text-white"
              : "border border-[#DBE2EF] bg-white text-[#112D4E]"
          }`}
        >
          Outgoing Transfers ({outgoing.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("incoming")}
          className={`rounded-lg px-3.5 py-2 text-xs font-medium ${
            tab === "incoming"
              ? "bg-[#112D4E] text-white"
              : "border border-[#DBE2EF] bg-white text-[#112D4E]"
          }`}
        >
          Incoming Transfers ({incoming.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("history")}
          className={`rounded-lg px-3.5 py-2 text-xs font-medium ${
            tab === "history"
              ? "bg-[#112D4E] text-white"
              : "border border-[#DBE2EF] bg-white text-[#112D4E]"
          }`}
        >
          Transfer History ({transfers.length})
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
              <tr>
                <th className="px-4 py-3.5 font-medium">Transfer ID</th>
                <th className="px-3 py-3.5 font-medium">Route</th>
                <th className="px-3 py-3.5 font-medium">Product</th>
                <th className="px-3 py-3.5 font-medium">Approved / Disp / Recv</th>
                <th className="px-3 py-3.5 font-medium">Status</th>
                <th className="px-4 py-3.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DBE2EF]/70">
              {(tab === "outgoing"
                ? outgoing
                : tab === "incoming"
                ? incoming
                : transfers
              ).map((t) => {
                const src = warehouses.find((w) => w.id === t.sourceWarehouseId);
                const dst = warehouses.find(
                  (w) => w.id === t.destinationWarehouseId
                );
                const prod = products.find((p) => p.id === t.productId);
                return (
                  <tr key={t.id} className="hover:bg-[#F8FAFD]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#112D4E]">
                      {t.id}
                    </td>
                    <td className="px-3 py-3 text-slate-700">
                      {src?.code} → {dst?.code}
                    </td>
                    <td className="px-3 py-3 font-medium text-[#112D4E]">
                      {prod?.name}
                    </td>
                    <td className="px-3 py-3 font-medium text-[#112D4E]">
                      {t.approvedQty} / {t.dispatchedQty} /{" "}
                      {t.receivedAcceptedQty}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge
                        status={
                          t.status === "Completed"
                            ? "active"
                            : t.status === "Discrepancy"
                            ? "suspended"
                            : "trial"
                        }
                        label={t.status}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {t.status === "Approved" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDispatchTarget(t);
                            setDispatchQty(String(t.approvedQty));
                            setDispatchNotes("");
                            setError("");
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-[#112D4E] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#3F72AF]"
                        >
                          <Send className="h-3 w-3" />
                          Dispatch
                        </button>
                      ) : t.status === "In Transit" ||
                        t.status === "Partially Received" ? (
                        <button
                          type="button"
                          onClick={() => {
                            const rem = calculateTransferInTransit(t);
                            setReceiveTarget(t);
                            setAccQty(String(rem));
                            setDmgQty("0");
                            setMissQty("0");
                            setReceiveNotes("");
                            setError("");
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-emerald-700"
                        >
                          <PackageCheck className="h-3 w-3" />
                          Receive
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {formatDate(t.receivingDate ?? t.requestedDate)}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dispatch Modal */}
      {dispatchTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleDispatchSubmit}
            className="w-full max-w-md rounded-xl border border-[#DBE2EF] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#DBE2EF] pb-3">
              <h2 className="text-base font-semibold text-[#112D4E]">
                Dispatch Transfer {dispatchTarget.id}
              </h2>
              <button
                type="button"
                onClick={() => setDispatchTarget(null)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              {error ? <p className="text-rose-600">{error}</p> : null}
              <p className="text-slate-600">
                Approved Quantity: <strong>{dispatchTarget.approvedQty}</strong>
              </p>
              <div>
                <label className="mb-1 block font-medium text-[#112D4E]">
                  Actual Dispatched Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  max={dispatchTarget.approvedQty}
                  value={dispatchQty}
                  onChange={(e) => setDispatchQty(e.target.value)}
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E]"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#112D4E]">
                  Dispatch Notes
                </label>
                <textarea
                  rows={2}
                  value={dispatchNotes}
                  onChange={(e) => setDispatchNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-xs text-[#112D4E]"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDispatchTarget(null)}
                className="rounded-lg border border-[#DBE2EF] px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#112D4E] px-4 py-2 text-xs font-medium text-white"
              >
                Confirm Dispatch
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Receive Transfer Modal */}
      {receiveTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleReceiveSubmit}
            className="w-full max-w-md rounded-xl border border-[#DBE2EF] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#DBE2EF] pb-3">
              <h2 className="text-base font-semibold text-[#112D4E]">
                Receive Transfer {receiveTarget.id}
              </h2>
              <button
                type="button"
                onClick={() => setReceiveTarget(null)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              {error ? <p className="text-rose-600">{error}</p> : null}
              <p className="text-slate-600">
                Remaining In-Transit:{" "}
                <strong>{calculateTransferInTransit(receiveTarget)}</strong>
              </p>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block font-medium text-[#112D4E]">
                    Accepted
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={accQty}
                    onChange={(e) => setAccQty(e.target.value)}
                    className="w-full rounded-lg border border-[#DBE2EF] px-2.5 py-2 text-sm text-[#112D4E]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#112D4E]">
                    Damaged
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={dmgQty}
                    onChange={(e) => setDmgQty(e.target.value)}
                    className="w-full rounded-lg border border-[#DBE2EF] px-2.5 py-2 text-sm text-[#112D4E]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#112D4E]">
                    Missing
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={missQty}
                    onChange={(e) => setMissQty(e.target.value)}
                    className="w-full rounded-lg border border-[#DBE2EF] px-2.5 py-2 text-sm text-[#112D4E]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#112D4E]">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={receiveNotes}
                  onChange={(e) => setReceiveNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-xs text-[#112D4E]"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReceiveTarget(null)}
                className="rounded-lg border border-[#DBE2EF] px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white"
              >
                Record Receipt
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
