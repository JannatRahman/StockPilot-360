"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Activity, Boxes, Package, Plus, Warehouse } from "lucide-react";
import { useInventoryLive } from "@/components/dashboards/inventory-manager/InventoryLiveContext";
import { useOrganization } from "@/hooks/use-organization";
import { KpiCard, PageHeader, formatDate, formatNumber } from "@/components/dashboards/super-admin/ui";

export default function InventoryDashboardPage() {
  const { organizationId } = useOrganization();
  return <InventoryDashboardContent key={organizationId ?? "no-organization"} />;
}

function InventoryDashboardContent() {
  const live = useInventoryLive();
  const [warehouseId, setWarehouseId] = useState("all");
  const [dateRange, setDateRange] = useState<"3m" | "6m">("6m");
  const cutoff = useMemo(() => {
    const value = new Date();
    value.setMonth(value.getMonth() - (dateRange === "3m" ? 3 : 6));
    return value;
  }, [dateRange]);
  const balances = live.balances.filter((row) => warehouseId === "all" || row.warehouseId === warehouseId);
  const movements = useMemo(() => live.movements.filter((row) => new Date(row.occurredAt) >= cutoff && (warehouseId === "all" || row.warehouseId === warehouseId)), [live.movements, warehouseId, cutoff]);
  const metrics = {
    onHand: balances.reduce((sum, row) => sum + Number(row.quantity), 0),
    reserved: balances.reduce((sum, row) => sum + Number(row.reservedQuantity), 0),
    available: balances.reduce((sum, row) => sum + Number(row.availableQuantity), 0),
  };

  return <div className="space-y-6">
    <PageHeader title="Inventory Dashboard" description="Organization inventory balances, warehouse coverage, and recorded stock movements." actions={<div className="flex flex-wrap gap-2"><select aria-label="Filter by date range" value={dateRange} onChange={(event) => setDateRange(event.target.value as "3m" | "6m")} className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs"><option value="6m">Last 6 Months</option><option value="3m">Last 3 Months</option></select><select aria-label="Filter by warehouse" value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)} className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs"><option value="all">All Warehouses</option>{live.warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name} ({warehouse.code})</option>)}</select></div>} />
    {live.loading ? <p className="rounded-xl border bg-white p-4 text-xs text-slate-500">Loading organization inventory…</p> : live.error ? <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-200 bg-white p-4 text-xs text-rose-700">{live.error}<button type="button" onClick={() => { void live.reload(); }} className="rounded border px-3 py-1">Retry inventory</button></div> : null}
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"><KpiCard title="On-Hand Units" value={live.loading || live.error ? "—" : formatNumber(metrics.onHand)} icon={Boxes} /><KpiCard title="Reserved Units" value={live.loading || live.error ? "—" : formatNumber(metrics.reserved)} icon={Package} /><KpiCard title="Available Units" value={live.loading || live.error ? "—" : formatNumber(metrics.available)} icon={Boxes} subtitle="Backend-reported availability" /><KpiCard title="Warehouse Locations" value={live.loading || live.error ? "—" : live.warehouses.filter((warehouse) => warehouse.isActive).length} icon={Warehouse} /></section>
    <section className="grid gap-6 lg:grid-cols-2"><article className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs"><div className="mb-4 flex items-center justify-between"><div><h2 className="text-sm font-semibold">Recent Stock Movements</h2><p className="text-xs text-slate-500">Backend movement records in the selected date range</p></div><Link href="/dashboard/inventory-manager/stock?tab=movements" className="text-xs text-[#3C2A21]">View history</Link></div>{live.loading ? <p className="text-xs text-slate-500">Loading movements…</p> : movements.length === 0 ? <p className="text-xs text-slate-500">No movements were returned for this range and warehouse.</p> : <ul className="divide-y divide-[#D5CEA3]/70">{movements.slice(0, 6).map((movement) => <li key={movement.id} className="py-3 text-xs"><div className="flex justify-between gap-2"><span className="font-semibold">{movement.product?.name ?? movement.productId}</span><span>{movement.direction === "IN" ? "+" : "−"}{movement.quantity}</span></div><p className="mt-1 text-slate-500">{movement.type} · {movement.warehouse?.name ?? movement.warehouseId} · {formatDate(movement.occurredAt)}</p></li>)}</ul>}</article>
      <article className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs"><div className="mb-4 flex items-center justify-between"><div><h2 className="text-sm font-semibold">Warehouse Balances</h2><p className="text-xs text-slate-500">On-hand, reserved, and available values from inventory API</p></div><Link href="/dashboard/inventory-manager/stock" className="text-xs text-[#3C2A21]">View stock</Link></div>{live.loading ? <p className="text-xs text-slate-500">Loading warehouses…</p> : live.warehouses.length === 0 ? <p className="text-xs text-slate-500">No warehouses were returned.</p> : <ul className="divide-y divide-[#D5CEA3]/70">{live.warehouses.filter((warehouse) => warehouseId === "all" || warehouse.id === warehouseId).map((warehouse) => { const rows = balances.filter((row) => row.warehouseId === warehouse.id); const onHand = rows.reduce((sum, row) => sum + Number(row.quantity), 0); const available = rows.reduce((sum, row) => sum + Number(row.availableQuantity), 0); return <li key={warehouse.id} className="flex justify-between gap-3 py-3 text-xs"><div><strong>{warehouse.name}</strong><p className="text-slate-500">{warehouse.code} · {warehouse.isActive ? "Active" : "Inactive"}</p></div><div className="text-right">On-hand {formatNumber(onHand)}<p className="text-slate-500">Available {formatNumber(available)}</p></div></li>; })}</ul>}</article></section>
    <section className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs"><div className="mb-3 flex items-center gap-2"><Activity className="h-4 w-4" /><h2 className="text-sm font-semibold">Catalog and Reports</h2></div><p className="text-xs text-slate-600">Inventory valuation, batch expiry, and reorder intelligence are not shown because these inventory read APIs do not return the required costing or batch-threshold data.</p><div className="mt-4 flex gap-2"><Link href="/dashboard/inventory-manager/products" className="inline-flex items-center gap-1 rounded-lg bg-[#1A120B] px-3 py-2 text-xs text-white"><Plus className="h-3.5 w-3.5" /> Catalog</Link><Link href="/dashboard/inventory-manager/reports" className="rounded-lg border border-[#D5CEA3] px-3 py-2 text-xs">Inventory Reports</Link></div></section>
  </div>;
}
