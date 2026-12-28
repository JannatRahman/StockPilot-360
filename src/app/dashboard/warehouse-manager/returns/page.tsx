"use client";
import React, { useCallback, useEffect, useState } from "react";
import { EmptyState, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { useOrganization } from "@/hooks/use-organization";
import { apiRequest } from "@/lib/api-client";

type Inspection = { id: string; disposition: "RESTOCK" | "QUARANTINE" | "DAMAGED"; quantity: string; reason: string; inspectorUserId: string; inspectedAt: string };
type ReturnItem = { id: string; requestedQty: string; product: { sku: string; name: string }; inspections: Inspection[] };
type PurchaseReturn = { id: string; returnNumber: string; status: string; reason: string; supplier: { name: string }; warehouse: { name: string }; grn: { grnNumber: string; purchaseOrder: { poNumber: string } | null }; items: ReturnItem[] };
type ListResponse = { items: PurchaseReturn[] };
type Form = { disposition: Inspection["disposition"]; quantity: string; reason: string };

export default function ReturnInspectionsPage() {
  const organization = useOrganization();
  const [returns, setReturns] = useState<PurchaseReturn[]>([]);
  const [forms, setForms] = useState<Record<string, Form>>({});
  const [loading, setLoading] = useState(true);
  const [busyItem, setBusyItem] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const orgId = organization.organizationId;
  const canInspect = organization.organization?.permissions.includes("PURCHASE_RETURN_INSPECT") ?? false;

  const reload = useCallback(async () => {
    if (!orgId) return;
    setLoading(true); setError("");
    try {
      const result = await apiRequest<ListResponse>(`/api/v1/purchase-returns?organizationId=${encodeURIComponent(orgId)}&pageSize=100`);
      setReturns(result.items);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load return inspections."); }
    finally { setLoading(false); }
  }, [orgId]);
  useEffect(() => { const timer = window.setTimeout(() => { void reload(); }, 0); return () => window.clearTimeout(timer); }, [reload]);

  const remaining = (item: ReturnItem) => Math.max(0, Number(item.requestedQty) - item.inspections.reduce((sum, entry) => sum + Number(entry.quantity), 0));
  const formFor = (item: ReturnItem): Form => forms[item.id] ?? { disposition: "RESTOCK", quantity: String(remaining(item)), reason: "" };
  const updateForm = (item: ReturnItem, patch: Partial<Form>) => setForms((current) => ({ ...current, [item.id]: { ...formFor(item), ...patch } }));
  const inspect = async (returnId: string, item: ReturnItem) => {
    if (!orgId) return;
    const form = formFor(item);
    if (!(Number(form.quantity) > 0) || !form.reason.trim()) { setError("Enter a positive inspection quantity and reason."); return; }
    setBusyItem(item.id); setError(""); setNotice("");
    try {
      await apiRequest("/api/v1/purchase-returns", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "INSPECT", organizationId: orgId, returnId, items: [{ returnItemId: item.id, disposition: form.disposition, quantity: form.quantity, reason: form.reason.trim() }] }) });
      setNotice(`${item.product.sku} inspection saved as ${form.disposition}.`);
      setForms((current) => ({ ...current, [item.id]: { ...form, quantity: "", reason: "" } }));
      await reload();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Inspection failed."); }
    finally { setBusyItem(null); }
  };

  const eligible = returns.filter((record) => record.status === "APPROVED");
  return <div className="space-y-5">
    <PageHeader title="Return Inspections" description="Record inspected quantities and their final inventory disposition." badge={`${eligible.length} Awaiting Inspection`} />
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {!canInspect && !loading && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Your organization role does not have return inspection permission.</p>}
    {loading ? <p aria-live="polite">Loading approved returns…</p> : eligible.length === 0 ? <EmptyState title="No approved returns" description="Approved supplier returns will appear here for inspection." /> : <div className="space-y-4">{eligible.map((record) => <article key={record.id} className="rounded-xl border border-[#D5CEA3] bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">{record.returnNumber} · {record.supplier.name}</h2><p className="text-xs text-slate-500">{record.grn.grnNumber}{record.grn.purchaseOrder ? ` · ${record.grn.purchaseOrder.poNumber}` : ""} · {record.warehouse.name}</p></div><StatusBadge status={record.status} /></div><p className="mt-2 text-sm">Return reason: {record.reason}</p>
      <div className="mt-3 space-y-3">{record.items.map((item) => { const remainingQty = remaining(item); const form = formFor(item); return <section key={item.id} className="rounded-lg border p-3"><div className="flex flex-wrap justify-between gap-2"><strong>{item.product.sku} · {item.product.name}</strong><span className="text-sm">Requested {item.requestedQty} · Uninspected {remainingQty}</span></div>
        {item.inspections.length > 0 && <ul className="my-2 text-xs text-slate-600">{item.inspections.map((inspection) => <li key={inspection.id}>{inspection.quantity} {inspection.disposition} · {inspection.reason} · {new Date(inspection.inspectedAt).toLocaleString()}</li>)}</ul>}
        {remainingQty > 0 && canInspect && <div className="mt-2 grid gap-2 md:grid-cols-[9rem_9rem_1fr_auto]"><select aria-label={`Disposition for ${item.product.name}`} className="rounded border p-2 text-sm" value={form.disposition} onChange={(event) => updateForm(item, { disposition: event.target.value as Form["disposition"] })}><option value="RESTOCK">RESTOCK</option><option value="QUARANTINE">QUARANTINE</option><option value="DAMAGED">DAMAGED</option></select><input aria-label={`Inspection quantity for ${item.product.name}`} className="rounded border p-2 text-sm" type="number" min="0.0001" step="0.0001" max={remainingQty} value={form.quantity} onChange={(event) => updateForm(item, { quantity: event.target.value })} /><input aria-label={`Inspection reason for ${item.product.name}`} className="rounded border p-2 text-sm" placeholder="Inspection reason" value={form.reason} onChange={(event) => updateForm(item, { reason: event.target.value })} /><button type="button" disabled={busyItem === item.id || !form.reason.trim()} className="rounded bg-[#1A120B] px-3 py-2 text-sm text-white disabled:opacity-50" onClick={() => void inspect(record.id, item)}>{busyItem === item.id ? "Saving…" : "Record inspection"}</button></div>}
      </section>; })}</div></article>)}</div>}
  </div>;
}
