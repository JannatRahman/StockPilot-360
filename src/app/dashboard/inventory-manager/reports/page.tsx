"use client";

import React, { startTransition, useEffect, useRef, useState } from "react";
import { Activity, ArrowUpDown, Download, Package, RotateCcw, Warehouse } from "lucide-react";
import { useOrganization } from "@/hooks/use-organization";
import { useInventoryLive } from "@/components/dashboards/inventory-manager/InventoryLiveContext";
import { EmptyState, KpiCard, PageHeader, PaginationControls, formatDate, formatNumber } from "@/components/dashboards/super-admin/ui";
import {
  getInventoryMovementSummary,
  listAllInventoryReportBalances,
  listAllInventoryReportMovements,
  listAllInventoryReportProducts,
  listAllInventoryReportWarehouses,
  type InventoryReportBalanceRecord,
  type InventoryReportGroupRecord,
  type InventoryReportMovementRecord,
} from "@/lib/inventory-live-api";
import { exportToCsv } from "@/lib/inventory-manager/calculations";

type ReportTab = "summary" | "balances" | "products" | "warehouses" | "movements" | "valuation" | "expiry" | "aging" | "velocity";
const PAGE_SIZE = 10;
const unavailableTabs: ReportTab[] = ["valuation", "expiry", "aging", "velocity"];

export default function InventoryReportsPage() {
  const { organizationId } = useOrganization();
  return <InventoryReportsContent key={organizationId ?? "no-organization"} />;
}

function InventoryReportsContent() {
  const organization = useOrganization();
  const live = useInventoryLive();
  const [tab, setTab] = useState<ReportTab>("summary");
  const [warehouseId, setWarehouseId] = useState("all");
  const [productId, setProductId] = useState("all");
  const [dateRange, setDateRange] = useState<"3m" | "6m">("6m");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [balances, setBalances] = useState<InventoryReportBalanceRecord[]>([]);
  const [products, setProducts] = useState<InventoryReportGroupRecord[]>([]);
  const [warehouses, setWarehouses] = useState<InventoryReportGroupRecord[]>([]);
  const [movements, setMovements] = useState<InventoryReportMovementRecord[]>([]);
  const [movementSummary, setMovementSummary] = useState<{ movementCount: number; inboundQuantity: string; outboundQuantity: string; netQuantity: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dataOrganizationId, setDataOrganizationId] = useState<string | null>(null);
  const sequence = useRef(0);
  const currentOrganization = useRef(organization.organizationId);
  useEffect(() => { currentOrganization.current = organization.organizationId; }, [organization.organizationId]);

  useEffect(() => {
    const organizationId = organization.organizationId;
    if (!organizationId) return;
    const selectedOrganizationId = organizationId;
    const request = ++sequence.current;
    startTransition(() => {
      setLoading(true); setError(null); setDataOrganizationId(null); setBalances([]); setProducts([]); setWarehouses([]); setMovements([]); setMovementSummary(null);
    });
    const end = new Date();
    const start = new Date(end);
    start.setMonth(start.getMonth() - (dateRange === "3m" ? 3 : 6));
    const range = { start: start.toISOString(), end: end.toISOString() };
    async function load() {
      try {
        if (unavailableTabs.includes(tab)) {
          if (request === sequence.current && currentOrganization.current === selectedOrganizationId) {
            setBalances([]); setProducts([]); setWarehouses([]); setMovements([]); setMovementSummary(null); setDataOrganizationId(selectedOrganizationId);
          }
        } else if (tab === "summary") {
          const [nextBalances, nextProducts, nextWarehouses, nextMovements, nextSummary] = await Promise.all([
            listAllInventoryReportBalances(selectedOrganizationId, { ...(warehouseId !== "all" ? { warehouseId } : {}), ...(productId !== "all" ? { productId } : {}) }), listAllInventoryReportProducts(selectedOrganizationId, { ...(warehouseId !== "all" ? { warehouseId } : {}), ...(productId !== "all" ? { productId } : {}) }), listAllInventoryReportWarehouses(selectedOrganizationId, { ...(productId !== "all" ? { productId } : {}) }), listAllInventoryReportMovements(selectedOrganizationId, { ...range, ...(warehouseId !== "all" ? { warehouseId } : {}), ...(productId !== "all" ? { productId } : {}) }), getInventoryMovementSummary(selectedOrganizationId, { ...range, ...(warehouseId !== "all" ? { warehouseId } : {}), ...(productId !== "all" ? { productId } : {}) }),
          ]);
          if (request === sequence.current && currentOrganization.current === selectedOrganizationId) {
            setBalances(nextBalances); setProducts(nextProducts); setWarehouses(nextWarehouses); setMovements(nextMovements); setMovementSummary(nextSummary); setDataOrganizationId(selectedOrganizationId);
          }
        } else if (tab === "balances") {
          const next = await listAllInventoryReportBalances(selectedOrganizationId, { ...(warehouseId !== "all" ? { warehouseId } : {}), ...(productId !== "all" ? { productId } : {}) });
          if (request === sequence.current && currentOrganization.current === selectedOrganizationId) { setBalances(next); setDataOrganizationId(selectedOrganizationId); }
        } else if (tab === "products") {
          const next = await listAllInventoryReportProducts(selectedOrganizationId, { ...(warehouseId !== "all" ? { warehouseId } : {}) });
          if (request === sequence.current && currentOrganization.current === selectedOrganizationId) { setProducts(next); setDataOrganizationId(selectedOrganizationId); }
        } else if (tab === "warehouses") {
          const next = await listAllInventoryReportWarehouses(selectedOrganizationId, { ...(productId !== "all" ? { productId } : {}) });
          if (request === sequence.current && currentOrganization.current === selectedOrganizationId) { setWarehouses(next); setDataOrganizationId(selectedOrganizationId); }
        } else {
          const next = await listAllInventoryReportMovements(selectedOrganizationId, { ...(warehouseId !== "all" ? { warehouseId } : {}), ...(productId !== "all" ? { productId } : {}), ...range });
          const summary = await getInventoryMovementSummary(selectedOrganizationId, { ...range, ...(warehouseId !== "all" ? { warehouseId } : {}), ...(productId !== "all" ? { productId } : {}) });
          if (request === sequence.current && currentOrganization.current === selectedOrganizationId) { setMovements(next); setMovementSummary(summary); setDataOrganizationId(selectedOrganizationId); }
        }
      } catch (caught) {
        if (request === sequence.current && currentOrganization.current === selectedOrganizationId) { setError(caught instanceof Error ? caught.message : "Unable to load inventory reports."); setDataOrganizationId(selectedOrganizationId); }
      } finally {
        if (request === sequence.current && currentOrganization.current === selectedOrganizationId) setLoading(false);
      }
    }
    void load();
    return () => { sequence.current += 1; };
  }, [dateRange, organization.loading, organization.organizationId, productId, refresh, tab, warehouseId]);

  const list = tab === "balances" ? balances : tab === "products" ? products : tab === "warehouses" ? warehouses : tab === "movements" ? movements : [];
  const searched = list;
  const totalPages = Math.max(1, Math.ceil(searched.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visible = searched.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const reset = () => { setWarehouseId("all"); setProductId("all"); setDateRange("6m"); setPage(1); };
  const exportRows = () => {
    if (tab === "balances") exportToCsv("inventory-balances.csv", ["Product", "SKU", "Warehouse", "On-Hand", "Reserved", "Available", "Updated"], balances.map((row) => [row.productName, row.sku, row.warehouseName, row.quantity, row.reservedQuantity, row.availableQuantity, row.updatedAt]));
    else if (tab === "movements") exportToCsv("inventory-movements.csv", ["Product", "SKU", "Warehouse", "Type", "Direction", "Quantity", "Balance After", "Occurred", "Reference"], movements.map((row) => [row.productName, row.sku, row.warehouseName, row.type, row.direction, row.quantity, row.balanceAfter, row.occurredAt, row.reference ?? ""]));
    else if (tab === "products") exportToCsv("inventory-product-report.csv", ["Product", "SKU", "Status", "On-Hand", "Reserved", "Available"], products.map((row) => [row.name, row.code, row.status ?? "", row.quantity, row.reservedQuantity, row.availableQuantity]));
    else if (tab === "warehouses") exportToCsv("inventory-warehouse-report.csv", ["Warehouse", "Code", "Active", "On-Hand", "Reserved", "Available"], warehouses.map((row) => [row.name, row.code, String(row.isActive ?? ""), row.quantity, row.reservedQuantity, row.availableQuantity]));
  };
  const safeData = dataOrganizationId === organization.organizationId;
  const numberValue = (value: string) => formatNumber(Number(value));
  const productOptions = safeData
    ? products.length
      ? products.map((product) => ({ id: product.id, name: product.name, code: product.code }))
      : balances.map((balance) => ({ id: balance.productId, name: balance.productName, code: balance.sku }))
    : [];

  return <div className="space-y-6">
    <PageHeader title="Inventory Reports" description="Stock quantities and movement summaries returned by the organization inventory report APIs." actions={<button type="button" disabled={loading} onClick={() => setRefresh((value) => value + 1)} className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs">Refresh reports</button>} />
    <section className="grid grid-cols-2 gap-4 lg:grid-cols-4"><KpiCard title="Balance Rows" value={safeData && tab === "summary" && !error ? balances.length : "—"} icon={Package} /><KpiCard title="Warehouses" value={safeData && tab === "summary" && !error ? warehouses.length : "—"} icon={Warehouse} /><KpiCard title="Movements" value={safeData && tab === "summary" && movementSummary && !error ? movementSummary.movementCount : "—"} icon={Activity} /><KpiCard title="Net Movement" value={safeData && tab === "summary" && movementSummary && !error ? numberValue(movementSummary.netQuantity) : "—"} icon={ArrowUpDown} /></section>
    {loading ? <p className="rounded-xl border bg-white p-4 text-xs text-slate-500">Loading inventory report…</p> : error ? <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-200 bg-white p-4 text-xs text-rose-700">{error}<button type="button" onClick={() => setRefresh((value) => value + 1)} className="rounded border px-3 py-1">Retry</button></div> : null}
    <div className="flex flex-wrap gap-2">{([{ id: "summary", label: "Summary" }, { id: "balances", label: "Balances" }, { id: "products", label: "By Product" }, { id: "warehouses", label: "By Warehouse" }, { id: "movements", label: "Movements" }, { id: "valuation", label: "Valuation" }, { id: "expiry", label: "Expiry" }, { id: "aging", label: "Aging" }, { id: "velocity", label: "Velocity" }] as const).map((item) => <button key={item.id} type="button" onClick={() => { setTab(item.id); setPage(1); }} className={`rounded-lg px-3 py-2 text-xs ${tab === item.id ? "bg-[#1A120B] text-white" : "border border-[#D5CEA3] bg-white"}`}>{item.label}</button>)}</div>
    {unavailableTabs.includes(tab) ? <section className="rounded-xl border border-[#D5CEA3] bg-white p-5 text-xs text-slate-600"><h2 className="mb-2 font-semibold text-[#1A120B]">Report unavailable</h2><p>The inventory report APIs do not provide valuation, batch expiry, stock aging, or velocity statistics. This view does not use demo records or local costing estimates.</p></section> : <>
      <div className="rounded-xl border border-[#D5CEA3] bg-white p-4"><div className="grid gap-3 sm:grid-cols-4"><select aria-label="Filter by warehouse" value={warehouseId} onChange={(event) => { setWarehouseId(event.target.value); setPage(1); }} className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs"><option value="all">All warehouses</option>{live.warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select><select aria-label="Filter by product" value={productId} onChange={(event) => { setProductId(event.target.value); setPage(1); }} className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs"><option value="all">All products</option>{productOptions.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.code})</option>)}</select><select aria-label="Movement date range" value={dateRange} onChange={(event) => { setDateRange(event.target.value as "3m" | "6m"); setPage(1); }} className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs"><option value="6m">Last 6 months</option><option value="3m">Last 3 months</option></select><div className="flex gap-2"><button type="button" onClick={reset} className="rounded-lg border border-[#D5CEA3] px-3"><RotateCcw className="h-3.5 w-3.5" /></button><button type="button" disabled={loading || !["balances", "products", "warehouses", "movements"].includes(tab)} onClick={exportRows} className="inline-flex items-center gap-1 rounded-lg bg-[#1A120B] px-3 py-2 text-xs text-white disabled:opacity-50"><Download className="h-3.5 w-3.5" /> Export</button></div></div></div>
      {tab === "summary" ? safeData && !error ? <section className="grid gap-4 md:grid-cols-2"><article className="rounded-xl border border-[#D5CEA3] bg-white p-5"><h2 className="mb-3 text-sm font-semibold">Warehouse Quantity Summary</h2>{warehouses.length ? <ul className="divide-y">{warehouses.map((row) => <li key={row.id} className="flex justify-between py-2 text-xs"><span>{row.name} ({row.code})</span><span>On-hand {row.quantity} · Reserved {row.reservedQuantity} · Available {row.availableQuantity}</span></li>)}</ul> : <p className="text-xs text-slate-500">No warehouse report rows.</p>}</article><article className="rounded-xl border border-[#D5CEA3] bg-white p-5"><h2 className="mb-3 text-sm font-semibold">Movement Summary</h2>{movementSummary ? <dl className="grid grid-cols-2 gap-3 text-xs"><div>Count <strong>{movementSummary.movementCount}</strong></div><div>Inbound <strong>{movementSummary.inboundQuantity}</strong></div><div>Outbound <strong>{movementSummary.outboundQuantity}</strong></div><div>Net <strong>{movementSummary.netQuantity}</strong></div></dl> : <p className="text-xs text-slate-500">No movement summary returned.</p>}</article></section> : null : safeData && !error && visible.length === 0 ? <EmptyState title="No report rows" description="No backend report rows match these filters." /> : safeData && !error ? <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white"><div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-[#FAF8F2] text-slate-500"><tr>{tab === "balances" ? <><th className="p-3">Product</th><th className="p-3">Warehouse</th><th className="p-3">On-Hand</th><th className="p-3">Reserved</th><th className="p-3">Available</th><th className="p-3">Updated</th></> : tab === "products" || tab === "warehouses" ? <><th className="p-3">Name</th><th className="p-3">Code</th><th className="p-3">Status</th><th className="p-3">On-Hand</th><th className="p-3">Reserved</th><th className="p-3">Available</th></> : <><th className="p-3">Product</th><th className="p-3">Warehouse</th><th className="p-3">Type / Direction</th><th className="p-3">Quantity</th><th className="p-3">Balance After</th><th className="p-3">Occurred</th></>}</tr></thead><tbody className="divide-y">{visible.map((row, index) => tab === "balances" ? <tr key={`${(row as InventoryReportBalanceRecord).productId}:${(row as InventoryReportBalanceRecord).warehouseId}:${index}`}><td className="p-3">{(row as InventoryReportBalanceRecord).productName} ({(row as InventoryReportBalanceRecord).sku})</td><td className="p-3">{(row as InventoryReportBalanceRecord).warehouseName}</td><td className="p-3">{(row as InventoryReportBalanceRecord).quantity}</td><td className="p-3">{(row as InventoryReportBalanceRecord).reservedQuantity}</td><td className="p-3 font-semibold">{(row as InventoryReportBalanceRecord).availableQuantity}</td><td className="p-3">{formatDate((row as InventoryReportBalanceRecord).updatedAt)}</td></tr> : tab === "products" || tab === "warehouses" ? <tr key={(row as InventoryReportGroupRecord).id}><td className="p-3">{(row as InventoryReportGroupRecord).name}</td><td className="p-3">{(row as InventoryReportGroupRecord).code}</td><td className="p-3">{(row as InventoryReportGroupRecord).status ?? ((row as InventoryReportGroupRecord).isActive === undefined ? "—" : (row as InventoryReportGroupRecord).isActive ? "Active" : "Inactive")}</td><td className="p-3">{(row as InventoryReportGroupRecord).quantity}</td><td className="p-3">{(row as InventoryReportGroupRecord).reservedQuantity}</td><td className="p-3 font-semibold">{(row as InventoryReportGroupRecord).availableQuantity}</td></tr> : <tr key={(row as InventoryReportMovementRecord).id}><td className="p-3">{(row as InventoryReportMovementRecord).productName} ({(row as InventoryReportMovementRecord).sku})</td><td className="p-3">{(row as InventoryReportMovementRecord).warehouseName}</td><td className="p-3">{(row as InventoryReportMovementRecord).type} / {(row as InventoryReportMovementRecord).direction}</td><td className="p-3">{(row as InventoryReportMovementRecord).quantity}</td><td className="p-3">{(row as InventoryReportMovementRecord).balanceAfter}</td><td className="p-3">{formatDate((row as InventoryReportMovementRecord).occurredAt)}</td></tr>)}</tbody></table></div><PaginationControls currentPage={currentPage} totalPages={totalPages} totalItems={searched.length} pageSize={PAGE_SIZE} onPageChange={setPage} /></div> : null}
    </>}
    {live.error && <p role="alert" className="text-xs text-rose-700">Product and warehouse filter data unavailable: {live.error}</p>}
  </div>;
}
