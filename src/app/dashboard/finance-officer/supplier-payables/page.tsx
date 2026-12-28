"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CreditCard, Search } from "lucide-react";
import { KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { useOrganization } from "@/hooks/use-organization";
import { apiRequest } from "@/lib/api-client";

type Invoice = { id: string; invoiceNumber: string; supplierId: string; supplierName: string; supplierCode: string; currencyCode: string; dueDate: string; totalAmount: string; settledAmount: string; outstandingAmount: string; paymentStatus: string; isOverdue: boolean };
type Payment = { id: string; paymentNumber: string; supplierId: string; currencyCode: string; amount: string; paymentMethod: string; paymentReference: string; paymentDate: string; status: string; supplier: { name: string }; allocations: Array<{ invoice: { invoiceNumber: string }; invoiceCurrencyAmount: string; paymentCurrencyAmount: string; allocatedAt: string }> };
type Page<T> = { items: T[]; total: number };

export default function SupplierPayablesPage() {
  const org = useOrganization();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("BANK_TRANSFER");
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const orgId = org.organizationId;
  const canWrite = org.organization?.permissions.includes("SUPPLIER_PAYMENT_WRITE") && org.organization?.permissions.includes("SUPPLIER_PAYMENT_POST");

  const reload = useCallback(async () => {
    if (!orgId) return;
    setLoading(true); setError("");
    try {
      const [ap, paymentPage] = await Promise.all([
        apiRequest<Page<Invoice>>(`/api/v1/accounts-payable/invoices?organizationId=${encodeURIComponent(orgId)}&openOnly=true&pageSize=100`),
        apiRequest<Page<Payment>>(`/api/v1/supplier-payments?organizationId=${encodeURIComponent(orgId)}&pageSize=100`),
      ]);
      setInvoices(ap.items); setPayments(paymentPage.items);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load supplier payables."); }
    finally { setLoading(false); }
  }, [orgId]);
  useEffect(() => { const timer = window.setTimeout(() => { void reload(); }, 0); return () => window.clearTimeout(timer); }, [reload]);

  const selected = invoices.find((item) => item.id === invoiceId);
  const filtered = useMemo(() => invoices.filter((item) => `${item.invoiceNumber} ${item.supplierName} ${item.supplierCode}`.toLowerCase().includes(search.toLowerCase())), [invoices, search]);
  const outstanding = invoices.reduce((sum, item) => sum + Number(item.outstandingAmount), 0);
  const submitPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!orgId || !selected) return;
    setBusy(true); setError(""); setNotice("");
    const requestKey = globalThis.crypto.randomUUID();
    let paymentId: string | undefined;
    try {
      const created = await apiRequest<{ data: { id: string } }>("/api/v1/supplier-payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId: orgId, supplierId: selected.supplierId, paymentNumber: `PAY-${Date.now()}-${requestKey.slice(0, 8)}`, currencyCode: selected.currencyCode, amount, paymentMethod: method, paymentReference: reference.trim(), paymentDate: date, idempotencyKey: requestKey }) });
      paymentId = created.data.id;
      await apiRequest(`/api/v1/supplier-payments/${paymentId}/post`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId: orgId }) });
      await apiRequest(`/api/v1/supplier-payments/${paymentId}/allocations`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId: orgId, idempotencyKey: requestKey, allocations: [{ invoiceId: selected.id, paymentCurrencyAmount: amount }] }) });
      setNotice(`Payment recorded and allocated to ${selected.invoiceNumber}.`); setInvoiceId(""); setAmount(""); setReference(""); await reload();
    } catch (caught) {
      setError(`${caught instanceof Error ? caught.message : "Payment could not be completed."}${paymentId ? ` Payment ${paymentId} may be posted; review payment history before retrying.` : ""}`);
    } finally { setBusy(false); }
  };

  return <main className="space-y-6">
    <PageHeader title="Supplier Payables" description="Review open supplier invoices, record payments, and inspect persisted payment allocations." badge="Live Accounts Payable" />
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <div className="grid gap-4 sm:grid-cols-2"><KpiCard title="Open invoices" value={String(invoices.length)} icon={CreditCard} /><KpiCard title="Outstanding total" value={`${invoices[0]?.currencyCode ?? ""} ${outstanding.toFixed(2)}`} icon={CreditCard} subtitle="Shown in the first listed currency; invoice rows retain their own currency." /></div>
    <section className="rounded-xl border border-[#D5CEA3] bg-white p-4"><h2 className="font-semibold">Record supplier payment</h2>
      {!canWrite && <p className="mt-2 text-sm text-slate-600">Your role can view payables but does not have both payment write and post permissions.</p>}
      {canWrite && <form onSubmit={(event) => void submitPayment(event)} className="mt-3 grid gap-3 md:grid-cols-3">
        <select aria-label="Open supplier invoice" required className="rounded border p-2" value={invoiceId} onChange={(event) => { setInvoiceId(event.target.value); const invoice = invoices.find((item) => item.id === event.target.value); setAmount(invoice?.outstandingAmount ?? ""); }}><option value="">Select open invoice</option>{invoices.map((item) => <option key={item.id} value={item.id}>{item.invoiceNumber} · {item.supplierName} · due {item.currencyCode} {item.outstandingAmount}</option>)}</select>
        <input aria-label="Payment amount" required type="number" min="0.0001" step="0.0001" max={selected?.outstandingAmount} className="rounded border p-2" placeholder="Payment amount" value={amount} onChange={(event) => setAmount(event.target.value)} />
        <select aria-label="Payment method" className="rounded border p-2" value={method} onChange={(event) => setMethod(event.target.value)}><option value="BANK_TRANSFER">Bank transfer</option><option value="CASH">Cash</option><option value="CHEQUE">Cheque</option><option value="MOBILE_FINANCIAL_SERVICE">Mobile financial service</option></select>
        <input aria-label="Payment reference" required className="rounded border p-2" placeholder="Payment reference" value={reference} onChange={(event) => setReference(event.target.value)} />
        <input aria-label="Payment date" required type="date" className="rounded border p-2" value={date} onChange={(event) => setDate(event.target.value)} />
        <button disabled={busy || !selected} className="rounded bg-[#1A120B] px-3 py-2 text-white disabled:opacity-50">{busy ? "Recording…" : "Record and allocate"}</button>
      </form>}
      <p className="mt-2 text-xs text-slate-500">Payment amount cannot exceed the invoice balance. The server validates the current balance when allocating.</p>
    </section>
    <label className="relative block"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input aria-label="Search invoices" className="w-full rounded border bg-white p-2 pl-9" placeholder="Search invoice or supplier" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    <section className="rounded-xl border border-[#D5CEA3] bg-white p-4"><h2 className="font-semibold">Outstanding invoices</h2>{loading ? <p className="mt-3" aria-live="polite">Loading payables…</p> : filtered.length === 0 ? <p className="mt-3 text-sm text-slate-600">No outstanding invoices found.</p> : <div className="mt-3 space-y-2">{filtered.map((item) => <article key={item.id} className="rounded border p-3"><div className="flex justify-between gap-2"><strong>{item.invoiceNumber} · {item.supplierName}</strong><StatusBadge status={item.paymentStatus} /></div><p className="text-xs text-slate-600">Due {item.dueDate}{item.isOverdue ? " · Overdue" : ""} · {item.currencyCode}</p><p className="mt-1 text-sm">Invoice {item.totalAmount} · Settled {item.settledAmount} · Outstanding {item.outstandingAmount}</p></article>)}</div>}</section>
    <section className="rounded-xl border border-[#D5CEA3] bg-white p-4"><h2 className="font-semibold">Payment history</h2>{loading ? <p className="mt-3">Loading payment history…</p> : payments.length === 0 ? <p className="mt-3 text-sm text-slate-600">No supplier payments recorded.</p> : <div className="mt-3 space-y-2">{payments.map((payment) => <article key={payment.id} className="rounded border p-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong>{payment.paymentNumber} · {payment.supplier.name}</strong><StatusBadge status={payment.status} /></div><p>{payment.paymentDate} · {payment.paymentMethod} · {payment.paymentReference} · {payment.currencyCode} {payment.amount}</p><ul className="text-xs text-slate-600">{payment.allocations.map((allocation, index) => <li key={`${payment.id}-${index}`}>{allocation.invoice.invoiceNumber}: {allocation.invoiceCurrencyAmount} {payment.currencyCode}</li>)}</ul></article>)}</div>}</section>
  </main>;
}
