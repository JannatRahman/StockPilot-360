"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeftRight, CheckCircle2, PackageCheck, Send, Truck } from "lucide-react";
import { KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { useOrganization } from "@/hooks/use-organization";
import { apiRequest } from "@/lib/api-client";

type TransferItem = { id: string; productId: string; quantity: string; dispatchedQty: string; receivedQty: string; damagedQty: string; missingQty: string; product: { name: string; sku: string } };
type Transfer = { id: string; transferNumber: string; transferDate: string; status: string; decisionReason: string | null; sourceWarehouse: { name: string; code: string }; destWarehouse: { name: string; code: string }; items: TransferItem[] };
type TransferPage = { items: Transfer[]; total: number };
type ReceiptForm = Record<string, { receivedQty: string; damagedQty: string; missingQty: string; reason: string }>;

export default function WarehouseTransfersPage() {
  const organization = useOrganization();
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [receiving, setReceiving] = useState<Transfer | null>(null);
  const [receipt, setReceipt] = useState<ReceiptForm>({});
  const [receiptKey, setReceiptKey] = useState("");
  const orgId = organization.organizationId;
  const has = (permission: string) => organization.organization?.permissions.includes(permission) ?? false;

  const reload = useCallback(async () => {
    if (!orgId) return;
    setLoading(true); setError("");
    try { setTransfers((await apiRequest<TransferPage>(`/api/v1/transfers?organizationId=${encodeURIComponent(orgId)}&page=1&pageSize=100`)).items); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load transfers."); }
    finally { setLoading(false); }
  }, [orgId]);
  useEffect(() => { const id = window.setTimeout(() => void reload(), 0); return () => window.clearTimeout(id); }, [reload]);

  const act = async (transfer: Transfer, action: "SUBMIT" | "APPROVE" | "REJECT" | "DISPATCH") => {
    if (!orgId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiRequest(`/api/v1/transfers/${transfer.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId: orgId, action, ...(action === "REJECT" ? { reason: rejectReason[transfer.id]?.trim() } : {}), ...(action === "DISPATCH" ? { items: transfer.items.map((item) => ({ itemId: item.id, quantity: item.quantity })) } : {}) }) });
      const label = { SUBMIT: "submitted", APPROVE: "approved", REJECT: "rejected", DISPATCH: "dispatched" }[action];
      setNotice(`${transfer.transferNumber}: ${label}.`); await reload();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Transfer action failed."); }
    finally { setBusy(false); }
  };

  const openReceipt = (transfer: Transfer) => {
    setReceiving(transfer);
    setReceiptKey(globalThis.crypto.randomUUID());
    setReceipt(Object.fromEntries(transfer.items.map((item) => {
      const remaining = Math.max(0, Number(item.dispatchedQty) - Number(item.receivedQty) - Number(item.damagedQty) - Number(item.missingQty));
      return [item.id, { receivedQty: String(remaining), damagedQty: "0", missingQty: "0", reason: "" }];
    })));
  };
  const submitReceipt = async (event: React.FormEvent) => {
    event.preventDefault(); if (!receiving || !orgId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiRequest(`/api/v1/transfers/${receiving.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId: orgId, action: "RECEIVE", idempotencyKey: receiptKey, items: receiving.items.map((item) => ({ itemId: item.id, ...receipt[item.id] })) }) });
      setNotice(`${receiving.transferNumber}: receipt saved.`); setReceiving(null); await reload();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Receipt failed."); }
    finally { setBusy(false); }
  };

  const summary = useMemo(() => ({ total: transfers.length, approved: transfers.filter((item) => item.status === "APPROVED").length, transit: transfers.filter((item) => item.status === "IN_TRANSIT" || item.status === "PARTIALLY_RECEIVED").length, complete: transfers.filter((item) => item.status === "RECEIVED").length, discrepancies: transfers.reduce((sum, item) => sum + item.items.reduce((n, line) => n + Number(line.damagedQty) + Number(line.missingQty), 0), 0) }), [transfers]);

  return <div className="space-y-6">
    <PageHeader title="Warehouse Transfers" description="Approve, dispatch and receive transfers between organization warehouses." badge="Persistent transfer ledger" />
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <section className="grid grid-cols-2 gap-4 sm:grid-cols-5"><KpiCard title="Total" value={summary.total} icon={ArrowLeftRight} /><KpiCard title="Ready to Dispatch" value={summary.approved} icon={Send} /><KpiCard title="In Transit" value={summary.transit} icon={Truck} /><KpiCard title="Completed" value={summary.complete} icon={CheckCircle2} /><KpiCard title="Damaged / Missing" value={summary.discrepancies} icon={AlertTriangle} /></section>
    <section className="space-y-3 rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">Persistent Transfers</h2><button type="button" onClick={() => void reload()} className="rounded border px-3 py-1.5 text-xs">Refresh</button></div>
      {loading ? <p aria-live="polite">Loading transfers…</p> : transfers.length === 0 ? <p className="text-sm text-slate-600">No transfer requests found.</p> : transfers.map((transfer) => <article key={transfer.id} className="rounded-lg border border-[#D5CEA3]/70 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">{transfer.transferNumber}</h3><p className="text-xs text-slate-600">{transfer.sourceWarehouse.name} ({transfer.sourceWarehouse.code}) → {transfer.destWarehouse.name} ({transfer.destWarehouse.code}) · {transfer.transferDate}</p></div><StatusBadge status={transfer.status} /></div>
        {transfer.decisionReason && <p className="mt-2 text-xs text-rose-700">Decision: {transfer.decisionReason}</p>}
        <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="text-slate-500"><th className="py-1">Product</th><th>Requested</th><th>Dispatched</th><th>Accepted</th><th>Damaged</th><th>Missing</th><th>Outstanding</th></tr></thead><tbody>{transfer.items.map((item) => <tr key={item.id} className="border-t"><td className="py-1.5">{item.product.name} ({item.product.sku})</td><td>{item.quantity}</td><td>{item.dispatchedQty}</td><td>{item.receivedQty}</td><td>{item.damagedQty}</td><td>{item.missingQty}</td><td>{Math.max(0, Number(item.dispatchedQty) - Number(item.receivedQty) - Number(item.damagedQty) - Number(item.missingQty))}</td></tr>)}</tbody></table></div>
        <div className="mt-2 flex flex-wrap items-center gap-2">{transfer.status === "DRAFT" && has("STOCK_TRANSFER_WRITE") && <button disabled={busy} onClick={() => void act(transfer, "SUBMIT")} className="rounded border px-2.5 py-1.5 text-xs">Submit for approval</button>}{transfer.status === "SUBMITTED" && has("STOCK_TRANSFER_APPROVE") && <><button disabled={busy} onClick={() => void act(transfer, "APPROVE")} className="rounded border px-2.5 py-1.5 text-xs">Approve</button><input aria-label={`Rejection reason ${transfer.transferNumber}`} className="rounded border p-1.5 text-xs" placeholder="Rejection reason" value={rejectReason[transfer.id] ?? ""} onChange={(event) => setRejectReason((prev) => ({ ...prev, [transfer.id]: event.target.value }))} /><button disabled={busy || !rejectReason[transfer.id]?.trim()} onClick={() => void act(transfer, "REJECT")} className="rounded border border-rose-300 px-2.5 py-1.5 text-xs text-rose-700">Reject</button></>}{transfer.status === "APPROVED" && has("STOCK_TRANSFER_DISPATCH") && <button disabled={busy} onClick={() => void act(transfer, "DISPATCH")} className="rounded bg-[#1A120B] px-2.5 py-1.5 text-xs text-white">Dispatch</button>}{(transfer.status === "IN_TRANSIT" || transfer.status === "PARTIALLY_RECEIVED") && has("STOCK_TRANSFER_RECEIVE") && <button disabled={busy} onClick={() => openReceipt(transfer)} className="rounded bg-emerald-700 px-2.5 py-1.5 text-xs text-white"><PackageCheck className="mr-1 inline h-3 w-3" />Record receipt</button>}</div>
      </article>)}
    </section>
    {receiving && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"><form onSubmit={(event) => void submitReceipt(event)} className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-xl border border-[#D5CEA3] bg-white p-5"><h2 className="font-semibold">Receive {receiving.transferNumber}</h2><p className="mb-3 text-xs text-slate-600">For each line, accepted + damaged + missing cannot exceed outstanding dispatch.</p>{receiving.items.map((item) => <div key={item.id} className="mb-3 grid gap-2 rounded border p-3 md:grid-cols-4"><strong className="md:col-span-4">{item.product.sku} · {item.product.name}</strong>{(["receivedQty", "damagedQty", "missingQty"] as const).map((field) => <label key={field} className="text-xs">{field === "receivedQty" ? "Accepted" : field === "damagedQty" ? "Damaged" : "Missing"}<input type="number" min="0" step="0.0001" className="mt-1 w-full rounded border p-2" value={receipt[item.id]?.[field] ?? "0"} onChange={(event) => setReceipt((prev) => ({ ...prev, [item.id]: { ...prev[item.id], [field]: event.target.value } }))} /></label>)}<label className="text-xs">Reason<input className="mt-1 w-full rounded border p-2" value={receipt[item.id]?.reason ?? ""} onChange={(event) => setReceipt((prev) => ({ ...prev, [item.id]: { ...prev[item.id], reason: event.target.value } }))} /></label></div>)}<div className="flex justify-end gap-2"><button type="button" onClick={() => setReceiving(null)} className="rounded border px-3 py-2 text-xs">Cancel</button><button disabled={busy} className="rounded bg-emerald-700 px-3 py-2 text-xs text-white">{busy ? "Saving…" : "Save receipt"}</button></div></form></div>}
  </div>;
}
