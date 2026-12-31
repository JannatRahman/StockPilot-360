"use client";

import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useOrganization } from "@/hooks/use-organization";
import { Boxes, Package, RotateCcw, Search, Truck } from "lucide-react";
import { useInventoryLive } from "@/components/dashboards/inventory-manager/InventoryLiveContext";
import { EmptyState, KpiCard, PageHeader, PaginationControls, formatDate, formatNumber } from "@/components/dashboards/super-admin/ui";

type StockTab = "balances" | "movements" | "batches" | "intelligence";
const PAGE_SIZE = 8;

function InventoryStockContent() {
  const searchParams = useSearchParams();
  const { organizationId } = useOrganization();
  const live = useInventoryLive();
  const initial = searchParams.get("tab");
  const [tab, setTab] = useState<StockTab>(initial === "movements" || initial === "batches" || initial === "intelligence" ? initial : "balances");
  const [search, setSearch] = useState("");
  const [warehouseId, setWarehouseId] = useState("all");
  const [movementType, setMovementType] = useState("all");
  const [page, setPage] = useState(1);
  const balances = live.balances.filter((balance) => {
    const q = search.trim().toLowerCase();
    const product = balance.product;
    return (!q || `${product?.name ?? ""} ${product?.sku ?? ""} ${balance.warehouse?.name ?? ""} ${balance.warehouse?.code ?? ""}`.toLowerCase().includes(q)) &&
      (warehouseId === "all" || balance.warehouseId === warehouseId);
  });
  const movements = live.movements.filter((movement) => {
    const q = search.trim().toLowerCase();
    return (!q || `${movement.product?.name ?? ""} ${movement.product?.sku ?? ""} ${movement.reference ?? ""} ${movement.note ?? ""}`.toLowerCase().includes(q)) &&
      (warehouseId === "all" || movement.warehouseId === warehouseId) &&
      (movementType === "all" || movement.type === movementType);
  });
  const rows = tab === "balances" ? balances : movements;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const onHand = balances.reduce((sum, row) => sum + Number(row.quantity), 0);
  const reserved = balances.reduce((sum, row) => sum + Number(row.reservedQuantity), 0);
  const available = balances.reduce((sum, row) => sum + Number(row.availableQuantity), 0);
  const reset = () => { setSearch(""); setWarehouseId("all"); setMovementType("all"); setPage(1); };

  return <div className="space-y-6">
    <PageHeader title="Stock Management" description="Organization inventory balances and immutable stock movement history." actions={<button type="button" onClick={() => void live.reload()} className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs">Refresh inventory</button>} />
    {live.loading ? <p className="rounded-xl border bg-white p-4 text-xs text-slate-500">Loading inventory balances, movements, and warehouses…</p> : live.error ? <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-200 bg-white p-4 text-xs text-rose-700">{live.error}<button type="button" onClick={() => void live.reload()} className="rounded border px-3 py-1">Retry</button></div> : null}
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-3"><KpiCard title="On-Hand" value={live.loading || live.error ? "—" : formatNumber(onHand)} icon={Boxes} /><KpiCard title="Reserved" value={live.loading || live.error ? "—" : formatNumber(reserved)} icon={Package} /><KpiCard title="Available" value={live.loading || live.error ? "—" : formatNumber(available)} icon={Truck} subtitle="Backend-reported available quantity" /></section>
    <div className="flex flex-wrap items-center gap-2 border-b border-[#D5CEA3] pb-3">{([{ id: "balances", label: "Stock Balances" }, { id: "movements", label: "Movement History" }, { id: "batches", label: "Inventory Batches" }, { id: "intelligence", label: "Inventory Intelligence" }] as const).map((item) => <button key={item.id} type="button" onClick={() => { setTab(item.id); setPage(1); }} className={`rounded-lg px-3.5 py-2 text-xs font-medium ${tab === item.id ? "bg-[#1A120B] text-white" : "border border-[#D5CEA3] bg-white text-[#1A120B]"}`}>{item.label}</button>)}</div>
    {tab === "batches" ? <section className="rounded-xl border border-[#D5CEA3] bg-white p-5 text-xs text-slate-600"><h2 className="mb-2 font-semibold text-[#1A120B]">This view is unavailable</h2><p>The current inventory APIs do not provide batch expiry, damage, quarantine, or stock-age data. No demo values are shown here.</p></section> : tab === "intelligence" ? <section className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5CEA3] p-4"><div><h2 className="font-semibold text-[#1A120B]">Low-Stock and Reorder</h2><p className="mt-1 text-xs text-slate-500">Available stock below each product&apos;s reorder level, by active warehouse.</p></div><button type="button" onClick={() => void live.reload()} disabled={live.loading || !organizationId} className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs disabled:opacity-50">{live.loading ? "Refreshing…" : "Refresh"}</button></div>{!organizationId ? <p role="status" className="p-5 text-xs text-slate-500">Select an organization to view low-stock data.</p> : live.loading ? <p role="status" className="p-5 text-xs text-slate-500">Loading low-stock data…</p> : live.error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-5 text-xs text-rose-700"><span>{live.error}</span><button type="button" onClick={() => void live.reload()} className="rounded border px-3 py-1">Retry</button></div> : live.lowStock.length === 0 ? <EmptyState title="No products below reorder level" description="All products with a configured reorder level meet or exceed it at active warehouses." /> : <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500"><tr><th className="px-4 py-3">Product</th><th className="px-3 py-3">Warehouse</th><th className="px-3 py-3">Available</th><th className="px-3 py-3">Reorder Level</th><th className="px-4 py-3">Suggested Reorder</th></tr></thead><tbody className="divide-y divide-[#D5CEA3]/70">{live.lowStock.map((item) => <tr key={`${item.productId}:${item.warehouseId}`}><td className="px-4 py-3"><span className="font-semibold">{item.productName}</span><span className="ml-2 font-mono text-slate-500">{item.sku}</span></td><td className="px-3 py-3">{item.warehouseName} ({item.warehouseCode})</td><td className="px-3 py-3 font-semibold">{item.availableQuantity}</td><td className="px-3 py-3">{item.reorderLevel}</td><td className="px-4 py-3">{item.suggestedReorderQuantity}</td></tr>)}</tbody></table></div>}</section> : <>
      <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><div className="relative lg:col-span-2"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} aria-label="Search inventory" placeholder="Search product, SKU, warehouse, or reference…" className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pl-9 pr-3 text-xs" /></div><select value={warehouseId} aria-label="Filter by warehouse" onChange={(event) => { setWarehouseId(event.target.value); setPage(1); }} className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs"><option value="all">All Warehouses</option>{live.warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name} ({warehouse.code})</option>)}</select>{tab === "movements" ? <select value={movementType} aria-label="Filter by movement type" onChange={(event) => { setMovementType(event.target.value); setPage(1); }} className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs"><option value="all">All Movement Types</option>{["OPENING", "INBOUND", "OUTBOUND", "ADJUSTMENT", "TRANSFER_IN", "TRANSFER_OUT"].map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}</select> : <div />}<button type="button" onClick={reset} title="Reset filters" className="rounded-lg border border-[#D5CEA3] bg-white p-2"><RotateCcw className="h-3.5 w-3.5" /></button></div></div>
      {live.loading || live.error ? null : rows.length === 0 ? <EmptyState title="No inventory records match your filters" description="Try clearing the search or filters." /> : <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs"><div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500"><tr>{tab === "balances" ? <><th className="px-4 py-3">Product</th><th className="px-3 py-3">Warehouse</th><th className="px-3 py-3">On-Hand</th><th className="px-3 py-3">Reserved</th><th className="px-4 py-3">Available</th><th className="px-4 py-3">Updated</th></> : <><th className="px-4 py-3">Movement</th><th className="px-3 py-3">Product</th><th className="px-3 py-3">Warehouse</th><th className="px-3 py-3">Type</th><th className="px-3 py-3">Quantity</th><th className="px-3 py-3">Balance After</th><th className="px-4 py-3">Occurred</th></>}</tr></thead><tbody className="divide-y divide-[#D5CEA3]/70">{tab === "balances" ? balances.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE).map((balance) => { const product = balance.product; return <tr key={`${balance.productId}:${balance.warehouseId}`}><td className="px-4 py-3"><span className="font-semibold">{product?.name ?? "Product unavailable"}</span><span className="ml-2 font-mono text-slate-500">{product?.sku ?? ""}</span></td><td className="px-3 py-3">{balance.warehouse?.name ?? "Warehouse unavailable"} ({balance.warehouse?.code ?? "—"})</td><td className="px-3 py-3">{balance.quantity}</td><td className="px-3 py-3">{balance.reservedQuantity}</td><td className="px-4 py-3 font-semibold">{balance.availableQuantity}</td><td className="px-4 py-3 text-slate-500">{formatDate(balance.updatedAt)}</td></tr>; }) : movements.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE).map((movement) => <tr key={movement.id}><td className="px-4 py-3 font-mono">{movement.id}</td><td className="px-3 py-3">{movement.product?.name ?? "Product unavailable"} <span className="font-mono text-slate-500">{movement.product?.sku ?? ""}</span></td><td className="px-3 py-3">{movement.warehouse?.name ?? "Warehouse unavailable"}</td><td className="px-3 py-3">{movement.type} ({movement.direction})</td><td className="px-3 py-3">{movement.quantity}</td><td className="px-3 py-3">{movement.balanceAfter}</td><td className="px-4 py-3">{formatDate(movement.occurredAt)}</td></tr>)}</tbody></table></div><PaginationControls currentPage={safePage} totalPages={pages} totalItems={rows.length} pageSize={PAGE_SIZE} onPageChange={setPage} /></div>}
    </>}
  </div>;
}

export default function InventoryStockPage() {
  const { organizationId } = useOrganization();
  return <Suspense fallback={<p className="p-6 text-xs text-slate-500">Loading stock view…</p>}><InventoryStockContent key={organizationId ?? "no-organization"} /></Suspense>;
}
