"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, ClipboardCheck, Clock, Eye, Plus, RotateCcw, Search, X } from "lucide-react";
import { AdjustmentFormModal } from "@/components/dashboards/inventory-manager/AdjustmentFormModal";
import { useInventoryLive } from "@/components/dashboards/inventory-manager/InventoryLiveContext";
import { useOrganization } from "@/hooks/use-organization";
import { PersistentStockCounts } from "@/app/dashboard/warehouse-manager/stock-counts/PersistentStockCounts";
import { EmptyState, KpiCard, PageHeader, PaginationControls, formatDate } from "@/components/dashboards/super-admin/ui";
import type { InventoryMovementRecord } from "@/lib/inventory-live-api";

const PAGE_SIZE = 7;

export default function InventoryAdjustmentsPage() {
  const { organizationId } = useOrganization();
  return <InventoryAdjustmentsContent key={organizationId ?? "no-organization"} />;
}

function InventoryAdjustmentsContent() {
  const live = useInventoryLive();
  const organization = useOrganization();
  const [search, setSearch] = useState("");
  const [warehouseId, setWarehouseId] = useState("all");
  const [direction, setDirection] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState<InventoryMovementRecord | null>(null);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);
  const productMap = useMemo(() => new Map(live.balances.flatMap((balance) => balance.product ? [[balance.product.id, balance.product] as const] : [])), [live.balances]);
  const filtered = live.adjustments.filter((movement) => {
    const product = movement.product ?? productMap.get(movement.productId);
    const q = search.trim().toLowerCase();
    return (!q || `${movement.id} ${product?.name ?? ""} ${product?.sku ?? ""} ${movement.reference ?? ""} ${movement.note ?? ""}`.toLowerCase().includes(q)) &&
      (warehouseId === "all" || movement.warehouseId === warehouseId) &&
      (direction === "all" || movement.direction === direction) &&
      (!fromDate || movement.occurredAt.slice(0, 10) >= fromDate);
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const reset = () => { setSearch(""); setWarehouseId("all"); setDirection("all"); setFromDate(""); setPage(1); };
  const submitAdjustment = async (input: { productId: string; warehouseId: string; physicalQty: number; reason: string; notes: string }) => {
    const startedOrganizationId = organization.organizationId;
    if (!startedOrganizationId) throw new Error("Select an organization before adjusting stock.");
    const balance = live.balances.find((row) => row.productId === input.productId && row.warehouseId === input.warehouseId);
    if (!balance) throw new Error("The selected product and warehouse have no backend balance to reconcile.");
    const delta = input.physicalQty - Number(balance.quantity);
    if (delta === 0) throw new Error("No adjustment is needed because physical and backend quantities match.");
    await live.createAdjustment({ productId: input.productId, warehouseId: input.warehouseId, direction: delta > 0 ? "IN" : "OUT", quantity: Math.abs(delta), reference: "PHYSICAL_COUNT", note: `${input.reason}: ${input.notes}` });
    if (organization.organizationId === startedOrganizationId) setFeedback({ error: false, text: "Stock adjustment posted. Balances and movement history refreshed from the backend." });
  };

  return <div className="space-y-6">
    <PageHeader title="Stock Adjustments" description="Post physical-count corrections and review the resulting backend adjustment movements." actions={<button type="button" disabled={live.loading || live.error !== null} onClick={() => setFormOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white disabled:opacity-50"><Plus className="h-4 w-4" /> Post Adjustment</button>} />
    {live.loading ? <p className="rounded-xl border bg-white p-4 text-xs text-slate-500">Loading stock adjustments…</p> : live.error ? <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-200 bg-white p-4 text-xs text-rose-700">{live.error}<button type="button" onClick={() => void live.reload()} className="rounded border px-3 py-1">Retry</button></div> : null}
    {feedback && <div role="status" className={`rounded-xl border p-3 text-xs ${feedback.error ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}><CheckCircle2 className="mr-2 inline h-4 w-4" />{feedback.text}</div>}
    <PersistentStockCounts />
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-3"><KpiCard title="Adjustment Movements" value={live.loading || live.error ? "—" : live.adjustments.length} icon={ClipboardCheck} /><KpiCard title="Inbound Adjustments" value={live.loading || live.error ? "—" : live.adjustments.filter((row) => row.direction === "IN").length} icon={CheckCircle2} /><KpiCard title="Outbound Adjustments" value={live.loading || live.error ? "—" : live.adjustments.filter((row) => row.direction === "OUT").length} icon={Clock} /></section>
    <div className="rounded-xl border border-[#D5CEA3] bg-white p-4"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><div className="relative lg:col-span-2"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input aria-label="Search adjustments" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search ID, product, SKU, reference, or note…" className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pl-9 pr-3 text-xs" /></div><select aria-label="Filter by warehouse" value={warehouseId} onChange={(event) => { setWarehouseId(event.target.value); setPage(1); }} className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs"><option value="all">All Warehouses</option>{live.warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select><select aria-label="Filter by direction" value={direction} onChange={(event) => { setDirection(event.target.value); setPage(1); }} className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs"><option value="all">Both directions</option><option value="IN">Stock added</option><option value="OUT">Stock removed</option></select><div className="flex gap-2"><input type="date" aria-label="From date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setPage(1); }} className="w-full rounded-lg border border-[#D5CEA3] px-2 py-2 text-xs" /><button type="button" onClick={reset} title="Reset filters" className="rounded-lg border border-[#D5CEA3] p-2"><RotateCcw className="h-3.5 w-3.5" /></button></div></div></div>
    {live.loading || live.error ? null : visible.length === 0 ? <EmptyState title="No adjustment movements found" description="Try clearing filters or post a stock adjustment." /> : <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white"><div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-[#FAF8F2] text-slate-500"><tr><th className="p-3">Movement</th><th className="p-3">Product</th><th className="p-3">Warehouse</th><th className="p-3">Direction</th><th className="p-3">Quantity</th><th className="p-3">Occurred</th><th className="p-3 text-right">Details</th></tr></thead><tbody className="divide-y">{visible.map((row) => <tr key={row.id}><td className="p-3 font-mono">{row.id}</td><td className="p-3">{row.product?.name ?? productMap.get(row.productId)?.name ?? "Product unavailable"} <span className="text-slate-500">{row.product?.sku ?? productMap.get(row.productId)?.sku ?? ""}</span></td><td className="p-3">{row.warehouse?.name ?? live.warehouses.find((warehouse) => warehouse.id === row.warehouseId)?.name ?? "Warehouse unavailable"}</td><td className="p-3">{row.direction}</td><td className="p-3">{row.quantity}</td><td className="p-3">{formatDate(row.occurredAt)}</td><td className="p-3 text-right"><button type="button" onClick={() => setSelected(row)} className="rounded border px-2 py-1"><Eye className="h-3 w-3" /></button></td></tr>)}</tbody></table></div><PaginationControls currentPage={currentPage} totalPages={totalPages} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} /></div>}
    <AdjustmentFormModal open={formOpen} products={[...productMap.values()]} warehouses={live.warehouses} balances={live.balances} onClose={() => setFormOpen(false)} onSubmit={submitAdjustment} />
    {selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true"><div className="w-full max-w-md rounded-xl border border-[#D5CEA3] bg-white p-6"><div className="flex justify-between"><h2 className="font-semibold">Adjustment Movement</h2><button type="button" onClick={() => setSelected(null)} aria-label="Close"><X className="h-4 w-4" /></button></div><dl className="mt-4 space-y-2 text-xs"><div>Movement ID: {selected.id}</div><div>Type: {selected.type} ({selected.direction})</div><div>Quantity: {selected.quantity}</div><div>Balance after: {selected.balanceAfter}</div><div>Reference: {selected.reference ?? "Not provided"}</div><div>Note: {selected.note ?? "Not provided"}</div><div>Recorded: {formatDate(selected.occurredAt)}</div></dl></div></div>}
  </div>;
}
