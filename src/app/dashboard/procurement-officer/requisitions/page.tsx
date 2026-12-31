"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EmptyState, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { useOrganization } from "@/hooks/use-organization";
import { apiRequest } from "@/lib/api-client";

type ProductOption = { id: string; name: string; sku: string };
type WarehouseOption = { id: string; name: string };
type SupplierOption = { id: string; name: string; defaultCurrency: string | null };
type RequisitionItem = { id: string; quantity: string; estimatedUnitPrice: string; product: ProductOption };
type Quotation = { id: string; quotationNumber: string; currencyCode: string; supplier: { id: string; name: string; defaultCurrency: string | null }; items: Array<{ requisitionItemId: string; quantity: string; unitPrice: string }> };
type Requisition = { id: string; requisitionNumber: string; title: string; status: string; requiredDate: string; notes: string | null; decisionReason: string | null; warehouse: WarehouseOption; items: RequisitionItem[]; quotations: Quotation[] };
type ListResponse<T> = { items: T[] };
type DraftLine = { key: string; productId: string; quantity: string };

export default function RequisitionsPage() {
  const organization = useOrganization();
  const organizationId = organization.organizationId;
  const currentOrganizationIdRef = useRef(organizationId);
  const requestSequenceRef = useRef(0);
  const [rows, setRows] = useState<Requisition[]>([]);
  const [rowsOrganizationId, setRowsOrganizationId] = useState<string | null>(null);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [requiredDate, setRequiredDate] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([{ key: "line-1", productId: "", quantity: "1" }]);
  const [supplierIds, setSupplierIds] = useState<Record<string, string>>({});
  const [quotationNumbers, setQuotationNumbers] = useState<Record<string, string>>({});
  const [quotationCurrencies, setQuotationCurrencies] = useState<Record<string, string>>({});
  const [quotationPrices, setQuotationPrices] = useState<Record<string, Record<string, string>>>({});
  const [decisionReason, setDecisionReason] = useState("");
  const canApprove = organization.organization?.permissions.includes("PURCHASE_REQUISITION_APPROVE") ?? false;
  const currentRows = rowsOrganizationId === organizationId ? rows : [];

  useEffect(() => {
    currentOrganizationIdRef.current = organizationId;
    requestSequenceRef.current += 1;
  }, [organizationId]);

  useEffect(() => () => {
    requestSequenceRef.current += 1;
  }, []);

  const reload = useCallback(async () => {
    if (!organizationId) return;
    const requestSequence = ++requestSequenceRef.current;
    setLoading(true);
    setError("");
    try {
      const [requisitionResponse, productResponse, warehouseResponse, supplierResponse] = await Promise.all([
        apiRequest<ListResponse<Requisition>>(`/api/v1/purchase-requisitions?organizationId=${encodeURIComponent(organizationId)}`, { headers: { "x-organization-id": organizationId } }),
        apiRequest<ListResponse<ProductOption>>(`/api/v1/products?organizationId=${encodeURIComponent(organizationId)}&pageSize=100`, { headers: { "x-organization-id": organizationId } }),
        apiRequest<ListResponse<WarehouseOption>>(`/api/v1/warehouses?organizationId=${encodeURIComponent(organizationId)}&pageSize=100`, { headers: { "x-organization-id": organizationId } }),
        apiRequest<ListResponse<SupplierOption>>(`/api/v1/suppliers?organizationId=${encodeURIComponent(organizationId)}&status=ACTIVE&pageSize=100`, { headers: { "x-organization-id": organizationId } }),
      ]);
      if (currentOrganizationIdRef.current !== organizationId || requestSequenceRef.current !== requestSequence) return;
      setRows(requisitionResponse.items);
      setRowsOrganizationId(organizationId);
      setProducts(productResponse.items);
      setWarehouses(warehouseResponse.items);
      setSuppliers(supplierResponse.items);
    } catch (caught) {
      if (currentOrganizationIdRef.current !== organizationId || requestSequenceRef.current !== requestSequence) return;
      setError(caught instanceof Error ? caught.message : "Could not load procurement data.");
    } finally {
      if (currentOrganizationIdRef.current === organizationId && requestSequenceRef.current === requestSequence) setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void reload(); }, 0);
    return () => window.clearTimeout(timer);
  }, [reload]);

  const perform = async (body: Record<string, unknown>) => {
    if (!organizationId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiRequest("/api/v1/purchase-requisitions", {
        method: body.action === "SUBMIT" || body.action === "APPROVE" || body.action === "REJECT" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", "x-organization-id": organizationId },
        body: JSON.stringify({ ...body, organizationId }),
      });
      setNotice("Saved successfully.");
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Operation failed.");
    } finally {
      setBusy(false);
    }
  };

  const addLine = () => setLines((current) => [...current, { key: `line-${Date.now()}-${current.length}`, productId: products[0]?.id ?? "", quantity: "1" }]);
  const updateLine = (key: string, patch: Partial<DraftLine>) => setLines((current) => current.map((line) => line.key === key ? { ...line, ...patch } : line));
  const selectedSupplier = (requisitionId: string) => suppliers.find((supplier) => supplier.id === supplierIds[requisitionId]);
  const currencyFor = (requisitionId: string) => {
    const supplierCurrency = selectedSupplier(requisitionId)?.defaultCurrency;
    const savedCurrency = currentRows.find((row) => row.id === requisitionId)?.quotations[0]?.currencyCode;
    return quotationCurrencies[requisitionId] ?? organization.organization?.baseCurrencyCode ?? savedCurrency ?? supplierCurrency ?? "";
  };
  const quoteTotal = (requisition: Requisition, quotation: Quotation) => requisition.items.reduce((sum, item) => {
    const price = Number(quotation.items.find((quoteItem) => quoteItem.requisitionItemId === item.id)?.unitPrice ?? 0);
    return sum + price * Number(item.quantity);
  }, 0);
  const canCreate = useMemo(() => title.trim() && warehouseId && requiredDate && lines.length > 0 && lines.every((line) => line.productId && Number(line.quantity) > 0), [title, warehouseId, requiredDate, lines]);

  return (
    <div className="space-y-5">
      <PageHeader title="Purchase Requisitions" description="Create and submit procurement requirements, record supplier quotations, compare persisted offers, and generate purchase orders." />
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      <section className="rounded-xl border border-[#D5CEA3] bg-white p-4">
        <h2 className="font-semibold">New requisition draft</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <input aria-label="Title" className="rounded border p-2" placeholder="Title" value={title} onChange={(event) => setTitle(event.target.value)} />
          <select aria-label="Warehouse" className="rounded border p-2" value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}><option value="">Select warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select>
          <input aria-label="Required date" className="rounded border p-2" type="date" value={requiredDate} onChange={(event) => setRequiredDate(event.target.value)} />
        </div>
        <div className="mt-3 space-y-2">
          {lines.map((line) => <div key={line.key} className="grid gap-2 sm:grid-cols-[1fr_10rem_auto]">
            <select aria-label="Requisition product" className="rounded border p-2" value={line.productId} onChange={(event) => updateLine(line.key, { productId: event.target.value })}><option value="">Select product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.sku} · {product.name}</option>)}</select>
            <input aria-label="Requisition quantity" className="rounded border p-2" type="number" min="0.0001" step="0.0001" value={line.quantity} onChange={(event) => updateLine(line.key, { quantity: event.target.value })} />
            <button type="button" disabled={lines.length === 1} className="rounded border px-3 py-2 text-sm disabled:opacity-40" onClick={() => setLines((current) => current.filter((candidate) => candidate.key !== line.key))}>Remove line</button>
          </div>)}
          <button type="button" className="rounded border px-3 py-2 text-sm" onClick={addLine}>Add product line</button>
        </div>
        <textarea aria-label="Requisition notes" className="mt-3 w-full rounded border p-2" rows={2} placeholder="Notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
        <button type="button" disabled={busy || !canCreate} className="mt-3 rounded bg-[#1A120B] px-3 py-2 text-white disabled:opacity-50" onClick={() => void perform({ action: "CREATE", title, notes, warehouseId, requiredDate, items: lines.map(({ productId, quantity }) => ({ productId, quantity, estimatedUnitPrice: "0" })) })}>Save draft</button>
      </section>

      {organizationId && loading ? <p aria-live="polite">Loading requisitions…</p> : !organizationId ? <EmptyState title="No organization selected" description="Select an organization to view procurement data." /> : currentRows.length === 0 ? <EmptyState title="No requisitions" description="Create a draft to start the procurement workflow." /> : (
        <div className="space-y-3">{currentRows.map((requisition) => {
          const quoteInputs = quotationPrices[requisition.id] ?? {};
          const quoteReady = Boolean(supplierIds[requisition.id] && quotationNumbers[requisition.id]?.trim() && currencyFor(requisition.id) && requisition.items.every((item) => Number(quoteInputs[item.id]) > 0));
          return <article key={requisition.id} className="rounded-xl border border-[#D5CEA3] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><strong>{requisition.requisitionNumber} · {requisition.title}</strong><div className="text-xs text-slate-500">{requisition.warehouse.name} · Required {new Date(requisition.requiredDate).toLocaleDateString()}</div></div><StatusBadge status={requisition.status} /></div>
            {requisition.notes && <p className="mt-2 text-sm text-slate-600">{requisition.notes}</p>}
            <ul className="my-3 list-inside list-disc text-sm">{requisition.items.map((item) => <li key={item.id}>{item.product.sku} · {item.product.name} — {item.quantity}</li>)}</ul>
            {requisition.decisionReason && <p className="text-sm text-red-700">Decision: {requisition.decisionReason}</p>}
            {requisition.status === "DRAFT" && <button type="button" disabled={busy} className="rounded border px-3 py-1.5 text-sm" onClick={() => void perform({ action: "SUBMIT", requisitionId: requisition.id })}>Submit for approval</button>}
            {canApprove && requisition.status === "SUBMITTED" && <div className="mt-2 flex flex-wrap gap-2"><input aria-label="Rejection reason" className="rounded border p-1.5 text-sm" placeholder="Reason if rejecting" value={decisionReason} onChange={(event) => setDecisionReason(event.target.value)} /><button type="button" disabled={busy} className="rounded border px-3 py-1.5 text-sm" onClick={() => void perform({ action: "APPROVE", requisitionId: requisition.id })}>Approve</button><button type="button" disabled={busy || !decisionReason.trim()} className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-700" onClick={() => void perform({ action: "REJECT", requisitionId: requisition.id, reason: decisionReason })}>Reject</button></div>}
            {requisition.status === "APPROVED" && <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3">
              <div className="grid gap-2 md:grid-cols-3">
                <select aria-label="Quotation supplier" className="rounded border p-2 text-sm" value={supplierIds[requisition.id] ?? ""} onChange={(event) => setSupplierIds((current) => ({ ...current, [requisition.id]: event.target.value }))}><option value="">Select supplier</option>{suppliers.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</select>
                <input aria-label="Quotation number" className="rounded border p-2 text-sm" placeholder="Quotation number" value={quotationNumbers[requisition.id] ?? ""} onChange={(event) => setQuotationNumbers((current) => ({ ...current, [requisition.id]: event.target.value }))} />
                <label className="flex items-center gap-2 text-sm"><span>Currency</span><input aria-label="Quotation currency" className="min-w-0 flex-1 rounded border p-2 uppercase" maxLength={3} readOnly={Boolean(organization.organization?.baseCurrencyCode || requisition.quotations.length || selectedSupplier(requisition.id)?.defaultCurrency)} value={currencyFor(requisition.id)} placeholder="Currency code" onChange={(event) => setQuotationCurrencies((current) => ({ ...current, [requisition.id]: event.target.value.toUpperCase() }))} /></label>
              </div>
              <div className="space-y-2">{requisition.items.map((item) => <label key={item.id} className="grid items-center gap-2 text-sm sm:grid-cols-[1fr_12rem]"><span>{item.product.sku} · {item.product.name} ({item.quantity})</span><input aria-label={`Unit price for ${item.product.name}`} className="rounded border p-2" type="number" min="0.000001" step="0.000001" placeholder={`Unit price (${currencyFor(requisition.id) || "currency"})`} value={quoteInputs[item.id] ?? ""} onChange={(event) => setQuotationPrices((current) => ({ ...current, [requisition.id]: { ...(current[requisition.id] ?? {}), [item.id]: event.target.value } }))} /></label>)}</div>
              <button type="button" disabled={busy || !quoteReady} className="rounded border px-3 py-1.5 text-sm disabled:opacity-50" onClick={() => void perform({ action: "QUOTE", requisitionId: requisition.id, supplierId: supplierIds[requisition.id], quotationNumber: quotationNumbers[requisition.id], currencyCode: currencyFor(requisition.id), items: requisition.items.map((item) => ({ requisitionItemId: item.id, quantity: item.quantity, unitPrice: quoteInputs[item.id] })) })}>Record quotation</button>
            </div>}
            {requisition.quotations.length > 0 && <ul className="mt-3 space-y-1 text-xs text-slate-700">{requisition.quotations.map((quotation) => <li key={quotation.id}>{quotation.supplier.name} · {quotation.quotationNumber} · {quotation.currencyCode} {quoteTotal(requisition, quotation).toFixed(2)}</li>)}</ul>}
            {requisition.status === "APPROVED" && requisition.quotations.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{requisition.quotations.map((quotation) => <button key={quotation.id} type="button" disabled={busy} className="rounded bg-[#1A120B] px-3 py-1.5 text-sm text-white disabled:opacity-50" onClick={() => void perform({ action: "GENERATE_PO", requisitionId: requisition.id, quotationId: quotation.id, poNumber: `PO-${Date.now()}` })}>Generate PO from {quotation.supplier.name} quotation ({quotation.currencyCode} {quoteTotal(requisition, quotation).toFixed(2)})</button>)}</div>}
          </article>;
        })}</div>
      )}
    </div>
  );
}
