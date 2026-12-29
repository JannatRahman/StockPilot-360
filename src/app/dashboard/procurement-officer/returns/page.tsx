"use client";
import React, { useCallback, useEffect, useState } from "react";
import { ClipboardList, PackageCheck, ShieldCheck } from "lucide-react";
import { EmptyState, KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { useOrganization } from "@/hooks/use-organization";
import { apiRequest } from "@/lib/api-client";

type GrnItem = { id: string; productId: string; productName: string; productSku: string; receivedQty: string; estimatedUnitCost: string; currencyCode: string };
type Grn = { id: string; grnNumber: string; status: string; supplierId: string; warehouseId: string; supplier: { name: string }; warehouse: { name: string }; purchaseOrder: { id: string; poNumber: string } | null; items: GrnItem[] };
type ReturnItem = { id: string; productId: string; requestedQty: string; unitCost: string; currencyCode: string; reason: string; product: { sku: string; name: string }; inspections: Array<{ id: string; disposition: string; quantity: string; reason: string; inspectorUserId: string; inspectedAt: string }> };
type PurchaseReturn = { id: string; returnNumber: string; status: string; reason: string; notes: string | null; decisionReason: string | null; supplier: { name: string }; warehouse: { name: string }; grn: { grnNumber: string; purchaseOrder: { poNumber: string } | null }; items: ReturnItem[] };
type List<T> = { items: T[]; total: number };

export default function PurchaseReturnsPage() {
  const organization = useOrganization();
  const [returns, setReturns] = useState<PurchaseReturn[]>([]);
  const [grns, setGrns] = useState<Grn[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [grnId, setGrnId] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [qtyByItem, setQtyByItem] = useState<Record<string, string>>({});
  const [decisionReason, setDecisionReason] = useState("");
  const [search, setSearch] = useState("");
  const canApprove = organization.organization?.permissions.includes("PURCHASE_RETURN_APPROVE") ?? false;
  const orgId = organization.organizationId;
  const postedGrns = grns.filter((grn) => grn.status === "POSTED");
  const selectedGrn = postedGrns.find((grn) => grn.id === grnId) ?? postedGrns[0];

  const reload = useCallback(async () => {
    if (!orgId) return;
    setLoading(true); setError("");
    try {
      const [returnResponse, grnResponse] = await Promise.all([
        apiRequest<List<PurchaseReturn>>(`/api/v1/purchase-returns?organizationId=${encodeURIComponent(orgId)}&pageSize=100`),
        apiRequest<List<Grn>>(`/api/v1/goods-received-notes?organizationId=${encodeURIComponent(orgId)}&pageSize=100`),
      ]);
      setReturns(returnResponse.items); setGrns(grnResponse.items);
      if (!grnId && grnResponse.items.some((item) => item.status === "POSTED")) setGrnId(grnResponse.items.find((item) => item.status === "POSTED")!.id);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load return data."); }
    finally { setLoading(false); }
  }, [orgId, grnId]);
  useEffect(() => { const timer = window.setTimeout(() => { void reload(); }, 0); return () => window.clearTimeout(timer); }, [reload]);

  const callTransition = async (returnId: string, action: "SUBMIT" | "APPROVE" | "REJECT", decision?: string) => {
    if (!orgId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiRequest("/api/v1/purchase-returns", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId: orgId, returnId, action, reason: decision }) });
      setNotice(`Return ${action.toLowerCase()} action completed.`); setDecisionReason(""); await reload();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Return action failed."); }
    finally { setBusy(false); }
  };
  const createReturn = async () => {
    if (!orgId || !selectedGrn || !reason.trim()) return;
    const items = selectedGrn.items.filter((item) => Number(qtyByItem[item.id] ?? 0) > 0).map((item) => ({ grnItemId: item.id, returnQty: qtyByItem[item.id], reason: reason.trim() }));
    if (!items.length) { setError("Enter a positive return quantity for at least one received item."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      await apiRequest("/api/v1/purchase-returns", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId: orgId, grnId: selectedGrn.id, reason: reason.trim(), notes: notes.trim() || null, items }) });
      setNotice("Purchase return draft saved."); setReason(""); setNotes(""); setQtyByItem({}); await reload();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not create purchase return."); }
    finally { setBusy(false); }
  };

  const shown = returns.filter((item) => `${item.returnNumber} ${item.grn.grnNumber} ${item.supplier.name}`.toLowerCase().includes(search.toLowerCase()));
  const totalValue = (record: PurchaseReturn) => record.items.reduce((sum, item) => sum + Number(item.requestedQty) * Number(item.unitCost), 0);
  return <div className="space-y-6">
    <PageHeader title="Purchase Returns" description="Create supplier returns from posted receipts, submit them for authorization, and track warehouse inspection." badge={`${returns.length} Returns`} />
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <div className="grid gap-4 sm:grid-cols-3"><KpiCard title="Total Returns" value={String(returns.length)} icon={ClipboardList} /><KpiCard title="Awaiting Authorization" value={String(returns.filter((item) => item.status === "SUBMITTED").length)} icon={ShieldCheck} /><KpiCard title="Awaiting Inspection" value={String(returns.filter((item) => item.status === "APPROVED").length)} icon={PackageCheck} /></div>
    <section className="rounded-xl border border-[#D5CEA3] bg-white p-4"><h2 className="font-semibold">Create return from posted GRN</h2>
      {postedGrns.length === 0 ? <p className="mt-2 text-sm text-slate-600">No posted goods receipts are available for return.</p> : <>
        <div className="mt-3 grid gap-3 md:grid-cols-2"><select aria-label="Posted goods receipt" className="rounded border p-2" value={selectedGrn?.id ?? ""} onChange={(event) => setGrnId(event.target.value)}>{postedGrns.map((grn) => <option key={grn.id} value={grn.id}>{grn.grnNumber} · {grn.supplier.name}{grn.purchaseOrder ? ` · ${grn.purchaseOrder.poNumber}` : ""}</option>)}</select><input aria-label="Return reason" className="rounded border p-2" placeholder="Return reason" value={reason} onChange={(event) => setReason(event.target.value)} /></div>
        <div className="mt-3 space-y-2">{selectedGrn?.items.map((item) => <div key={item.id} className="grid items-center gap-2 rounded border p-2 sm:grid-cols-[1fr_10rem]"><span className="text-sm">{item.productSku} · {item.productName} · received {item.receivedQty}</span><input aria-label={`Return quantity ${item.productName}`} className="rounded border p-2" type="number" min="0" step="0.0001" value={qtyByItem[item.id] ?? ""} onChange={(event) => setQtyByItem((current) => ({ ...current, [item.id]: event.target.value }))} /></div>)}</div>
        <textarea aria-label="Return notes" className="mt-3 w-full rounded border p-2" rows={2} placeholder="Notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
        <button type="button" disabled={busy || !reason.trim()} className="mt-3 rounded bg-[#1A120B] px-3 py-2 text-sm text-white disabled:opacity-50" onClick={() => void createReturn()}>Save draft</button>
      </>}
    </section>
    <input aria-label="Search purchase returns" className="w-full rounded border bg-white p-2" placeholder="Search return, GRN, supplier" value={search} onChange={(event) => setSearch(event.target.value)} />
    {loading ? <p aria-live="polite">Loading purchase returns…</p> : shown.length === 0 ? <EmptyState title="No purchase returns" description="Create a return from a posted goods receipt to begin." /> : <div className="space-y-3">{shown.map((record) => <article key={record.id} className="rounded-xl border border-[#D5CEA3] bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><strong>{record.returnNumber} · {record.supplier.name}</strong><div className="text-xs text-slate-500">{record.grn.grnNumber}{record.grn.purchaseOrder ? ` · ${record.grn.purchaseOrder.poNumber}` : ""} · {record.warehouse.name}</div></div><StatusBadge status={record.status} /></div><p className="mt-2 text-sm">{record.reason}</p><ul className="my-2 list-inside list-disc text-sm">{record.items.map((item) => <li key={item.id}>{item.product.sku} · {item.product.name} — {item.requestedQty} @ {item.currencyCode} {item.unitCost}</li>)}</ul>
      {record.decisionReason && <p className="text-sm text-red-700">Decision: {record.decisionReason}</p>}
      <div className="flex flex-wrap gap-2">{record.status === "DRAFT" && <button disabled={busy} className="rounded border px-3 py-1.5 text-sm" onClick={() => void callTransition(record.id, "SUBMIT")}>Submit for approval</button>}{canApprove && record.status === "SUBMITTED" && <><input aria-label="Rejection reason" className="rounded border p-1.5 text-sm" placeholder="Reason if rejecting" value={decisionReason} onChange={(event) => setDecisionReason(event.target.value)} /><button disabled={busy} className="rounded border px-3 py-1.5 text-sm" onClick={() => void callTransition(record.id, "APPROVE")}>Approve</button><button disabled={busy || !decisionReason.trim()} className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-700" onClick={() => void callTransition(record.id, "REJECT", decisionReason)}>Reject</button></>}{record.status === "COMPLETED" && <span className="self-center text-xs text-slate-600">Inspected value: {totalValue(record).toFixed(2)}</span>}</div>
      {record.items.some((item) => item.inspections.length > 0) && <ul className="mt-3 border-t pt-2 text-xs text-slate-600">{record.items.flatMap((item) => item.inspections.map((inspection) => <li key={inspection.id}>{item.product.name}: {inspection.quantity} {inspection.disposition} · {inspection.reason}</li>))}</ul>}
    </article>)}</div>}
  </div>;
}
