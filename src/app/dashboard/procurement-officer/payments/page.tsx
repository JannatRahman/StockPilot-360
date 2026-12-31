"use client";

import React, { useMemo, useState } from "react";
import { CreditCard, DollarSign, Search } from "lucide-react";
import { useProcurement } from "@/components/dashboards/procurement-officer/ProcurementContext";
import { EmptyState, KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { formatCents } from "@/lib/procurement-officer/calculations";
import type { SupplierPayment } from "@/types/procurement-officer";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

const LIVE_INVOICE_PAGE_SIZE = 7;

interface LiveSupplierInvoice {
  id: string;
  invoiceNumber: string;
  currencyCode: string;
  subtotal: string;
  totalAmount: string;
  settledAmount: string;
  outstandingAmount: string;
  invoiceDate: string;
  dueDate: string;
  status: string;
  supplier: { id: string; code: string; name: string };
  items: Array<{ id: string; description: string; quantity: string; unitPrice: string; lineTotal: string }>;
}

interface LiveSupplierInvoicesResponse {
  items: LiveSupplierInvoice[];
  total: number;
  page: number;
  pageSize: number;
}

export default function SupplierPaymentsPage() {
  const organization = useOrganization();
  const liveInvoices = useLiveApiQuery<LiveSupplierInvoicesResponse>(
    organization.organizationId
      ? `/api/v1/supplier-invoices?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=${LIVE_INVOICE_PAGE_SIZE}`
      : null,
  );
  const { payments, getSupplierName, recordSimulatedPayment } = useProcurement();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [payingItem, setPayingItem] = useState<SupplierPayment | null>(null);
  const [payDollars, setPayDollars] = useState("0");
  const [payNote, setPayNote] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (
        q &&
        !p.invoiceNumber.toLowerCase().includes(q) &&
        !p.poNumber.toLowerCase().includes(q) &&
        !getSupplierName(p.supplierId).toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [payments, search, statusFilter, getSupplierName]);

  const totalInvoicedCents = payments.reduce((s, p) => s + p.amountCents, 0);
  const totalPaidCents = payments.reduce((s, p) => s + p.paidCents, 0);
  const outstandingCents = Math.max(0, totalInvoicedCents - totalPaidCents);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Supplier Payments"
        description="Supplier invoice and payment backend services are currently unavailable; the local ledger below is demo data only."
        badge="Demo Ledger"
      />

      <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#1A120B]">Live Supplier Invoices</h2>
          <span className="text-xs text-slate-500">{liveInvoices.data?.total ?? 0} total invoices</span>
        </div>
        <LiveDataStatusStrip
          label="Supplier invoices"
          loading={organization.loading || liveInvoices.loading}
          error={organization.error || liveInvoices.error}
          empty={!organization.loading && !liveInvoices.loading && !organization.error && !liveInvoices.error && (liveInvoices.data?.total ?? 0) === 0}
          organizationName={organization.organization?.name}
          onRefresh={() => { organization.refetch(); liveInvoices.refetch(); }}
          emptyMessage="No live supplier invoices found for this organization."
        />
        {!organization.loading && !liveInvoices.loading && !organization.error && !liveInvoices.error && liveInvoices.data?.items.length ? (
          <div className="mt-3 space-y-3">
            {liveInvoices.data.items.map((invoice) => (
              <article key={invoice.id} className="rounded-lg border border-[#D5CEA3]/70 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-[#1A120B]">{invoice.invoiceNumber}</h3>
                  <span className="text-slate-600">{invoice.status} · Invoice {invoice.invoiceDate} · Due {invoice.dueDate}</span>
                </div>
                <p className="mt-1 text-slate-600">Supplier: {invoice.supplier.name} ({invoice.supplier.code}) · Currency: {invoice.currencyCode}</p>
                <p className="mt-1 text-slate-600">Total: {invoice.totalAmount} · Settled amount: {invoice.settledAmount} · Outstanding: {invoice.outstandingAmount}</p>
                <p className="mt-1 text-[11px] text-slate-500">Settled amount is an invoice field, not an individual payment record.</p>
                <ul className="mt-2 divide-y divide-[#D5CEA3]/50">
                  {invoice.items.map((item) => (
                    <li key={item.id} className="py-1.5 text-slate-600">{item.description} · Quantity {item.quantity} · Unit price {item.unitPrice} · Line total {item.lineTotal} {invoice.currencyCode}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        Supplier invoice and payment operations currently return HTTP 503 from the backend. No invoice or payment action on this page persists to the database.
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="Total Invoiced"
          value={formatCents(totalInvoicedCents)}
          icon={CreditCard}
          subtitle={`${payments.length} vendor invoices`}
        />
        <KpiCard
          title="Total Settled"
          value={formatCents(totalPaidCents)}
          icon={DollarSign}
          subtitle="Cleared payments"
        />
        <KpiCard
          title="Outstanding Balance"
          value={formatCents(outstandingCents)}
          icon={CreditCard}
          subtitle="Pending or held for discrepancies"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice #, PO #, or supplier..."
            className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pr-3 pl-9 text-xs text-[#1A120B] outline-none focus:border-[#3C2A21]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="all">All Statuses</option>
          <option value="Paid">Paid</option>
          <option value="Partial">Partial</option>
          <option value="Pending">Pending</option>
          <option value="Overdue">Overdue</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState title="No invoices found" description="Try clearing your filters." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Invoice #</th>
                  <th className="px-4 py-3 font-semibold">PO #</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Due Date</th>
                  <th className="px-4 py-3 font-semibold text-right">Amount</th>
                  <th className="px-4 py-3 font-semibold text-right">Paid</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const remaining = Math.max(0, p.amountCents - p.paidCents);
                  return (
                    <tr key={p.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3 font-semibold text-[#1A120B]">{p.invoiceNumber}</td>
                      <td className="px-4 py-3 font-medium text-[#3C2A21]">{p.poNumber}</td>
                      <td className="px-4 py-3 text-slate-700">{getSupplierName(p.supplierId)}</td>
                      <td className="px-4 py-3 text-slate-600">{p.dueDate}</td>
                      <td className="px-4 py-3 text-right font-semibold text-[#1A120B]">
                        {formatCents(p.amountCents)}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-700">
                        {formatCents(p.paidCents)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {remaining > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setPayingItem(p);
                              setPayDollars((remaining / 100).toFixed(2));
                              setPayNote(p.referenceNote);
                            }}
                            className="rounded-lg border border-[#D5CEA3] px-2.5 py-1 text-[11px] font-semibold text-[#3C2A21] hover:bg-[#FAF8F2]"
                          >
                            Log Payment
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Settled</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {payingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#D5CEA3] bg-white p-6 shadow-xl text-xs">
            <h2 className="text-base font-semibold text-[#1A120B]">
              Record Simulated Payment — {payingItem.invoiceNumber}
            </h2>
            <p className="mt-1 text-slate-500">
              Updates local prototype payment status only (no real funds transferred).
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block font-semibold text-[#1A120B]">Payment Amount ($)</label>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={payDollars}
                  onChange={(e) => setPayDollars(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#1A120B]">Reference Note</label>
                <textarea
                  rows={2}
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingItem(null)}
                  className="rounded-lg border border-[#D5CEA3] px-4 py-2 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const cents = Math.round((Number(payDollars) || 0) * 100);
                    recordSimulatedPayment(payingItem.id, cents, payNote);
                    setPayingItem(null);
                  }}
                  className="rounded-lg bg-[#1A120B] px-4 py-2 font-semibold text-white"
                >
                  Confirm Demo Payment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
