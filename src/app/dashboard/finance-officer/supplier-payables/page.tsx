"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Eye, FileSpreadsheet, Search } from "lucide-react";
import {
  KpiCard,
  PageHeader,
  StatusBadge,
} from "@/components/dashboards/super-admin/ui";
import { FinanceLiveOverview } from "../_components/FinanceLiveOverview";
import {
  MOCK_FINANCE_PAYMENTS,
  MOCK_FINANCE_SUPPLIERS,
} from "../_data/mock-finance";
import type { FinanceSupplier } from "../_data/types";
import { formatTaka, formatTakaCompact } from "../_lib/currency";
import { buildSupplierPayableRows } from "../_lib/financial-calculations";

export default function SupplierPayablesPage() {
  const rows = useMemo(() => buildSupplierPayableRows(), []);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedSupplier, setSelectedSupplier] = useState<FinanceSupplier | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (
        q &&
        !r.invoiceNumber.toLowerCase().includes(q) &&
        !r.poNumber.toLowerCase().includes(q) &&
        !r.supplierName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [rows, search, statusFilter]);

  const totalPayablesMinor = rows.reduce((s, r) => s + r.amountMinor, 0);
  const paidMinor = rows.reduce((s, r) => s + r.paidMinor, 0);
  const outstandingMinor = rows.reduce((s, r) => s + r.outstandingMinor, 0);
  const partialOutstandingMinor = rows
    .filter((r) => r.status === "Partially Paid")
    .reduce((s, r) => s + r.outstandingMinor, 0);
  const unpaidMinor = rows
    .filter((r) => r.status === "Unpaid")
    .reduce((s, r) => s + r.outstandingMinor, 0);
  const overdueMinor = rows
    .filter((r) => r.status === "Overdue")
    .reduce((s, r) => s + r.outstandingMinor, 0);
  const outstandingCount = rows.filter((r) => r.outstandingMinor > 0).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Supplier Payables"
        description="Read-only monitoring of supplier invoices, payment histories, and overdue liabilities."
        badge="Live AP API Connected"
      />

      <FinanceLiveOverview mode="payables" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Invoiced"
          value={formatTakaCompact(totalPayablesMinor)}
          icon={FileSpreadsheet}
          subtitle={`${rows.length} invoices`}
        />
        <KpiCard
          title="Outstanding Balance"
          value={formatTakaCompact(outstandingMinor)}
          icon={FileSpreadsheet}
          subtitle={`${outstandingCount} open invoices`}
        />
        <KpiCard
          title="Paid Amount"
          value={formatTakaCompact(paidMinor)}
          icon={FileSpreadsheet}
          subtitle="Cleared payments"
        />
        <KpiCard
          title="Overdue Amount"
          value={formatTakaCompact(overdueMinor)}
          icon={AlertTriangle}
          trend={overdueMinor > 0 ? "down" : "neutral"}
          delta={overdueMinor > 0 ? "Action required" : "None overdue"}
        />
        <KpiCard
          title="Partially Paid Due"
          value={formatTakaCompact(partialOutstandingMinor)}
          icon={FileSpreadsheet}
          subtitle="Remaining balance"
        />
        <KpiCard
          title="Unpaid Amount"
          value={formatTakaCompact(unpaidMinor)}
          icon={FileSpreadsheet}
          subtitle="Not yet settled"
        />
        <KpiCard
          title="Outstanding Invoices"
          value={String(outstandingCount)}
          icon={FileSpreadsheet}
          subtitle="Awaiting settlement"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="relative min-w-[210px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A735D]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice #, PO #, or supplier..."
            className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pr-3 pl-9 text-xs text-[#1A120B] outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="all">All Statuses</option>
          <option value="Paid">Paid</option>
          <option value="Partially Paid">Partially Paid</option>
          <option value="Unpaid">Unpaid</option>
          <option value="Overdue">Overdue</option>
        </select>
      </div>

      {/* Supplier Invoice Table */}
      <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="border-b border-[#D5CEA3]/70 px-5 py-3.5 dark:border-[#4A382C]">
          <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            Supplier Invoices
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019]">
              <tr>
                <th className="px-4 py-3 font-semibold">Invoice ID</th>
                <th className="px-4 py-3 font-semibold">Supplier</th>
                <th className="px-4 py-3 font-semibold">PO #</th>
                <th className="px-4 py-3 font-semibold">Invoice / Due</th>
                <th className="px-4 py-3 font-semibold text-right">Amount</th>
                <th className="px-4 py-3 font-semibold text-right">Paid</th>
                <th className="px-4 py-3 font-semibold text-right">Outstanding</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Supplier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/40">
              {filtered.map((r) => {
                const sup = MOCK_FINANCE_SUPPLIERS.find((s) => s.id === r.supplierId);
                return (
                  <tr key={r.invoiceId}>
                    <td className="px-4 py-3 font-semibold">{r.invoiceNumber}</td>
                    <td className="px-4 py-3">{r.supplierName}</td>
                    <td className="px-4 py-3 text-[#6E5D53]">{r.poNumber}</td>
                    <td className="px-4 py-3 text-[11px] text-[#6E5D53]">
                      <div>Inv: {r.invoiceDate}</div>
                      <div>Due: {r.dueDate}</div>
                    </td>
                    <td className="px-4 py-3 text-right">{formatTaka(r.amountMinor)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">
                      {formatTaka(r.paidMinor)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatTaka(r.outstandingMinor)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {sup && (
                        <button
                          type="button"
                          onClick={() => setSelectedSupplier(sup)}
                          className="rounded-md p-1.5 text-[#6E5D53] hover:bg-[#EFEBD6] hover:text-[#1A120B]"
                          title="Inspect supplier payable profile"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment History Table */}
      <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="border-b border-[#D5CEA3]/70 px-5 py-3.5 dark:border-[#4A382C]">
          <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            Recorded Payment History (Read-Only)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019]">
              <tr>
                <th className="px-4 py-3 font-semibold">Payment ID</th>
                <th className="px-4 py-3 font-semibold">Supplier</th>
                <th className="px-4 py-3 font-semibold">Invoice</th>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Method & Reference</th>
                <th className="px-4 py-3 font-semibold text-right">Amount</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/40">
              {MOCK_FINANCE_PAYMENTS.map((p) => {
                const sup = MOCK_FINANCE_SUPPLIERS.find((s) => s.id === p.supplierId);
                const inv = rows.find((r) => r.invoiceId === p.invoiceId);
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-semibold">{p.paymentNumber}</td>
                    <td className="px-4 py-3">{sup?.name ?? p.supplierId}</td>
                    <td className="px-4 py-3 text-[#6E5D53]">
                      {inv?.invoiceNumber ?? p.invoiceId}
                    </td>
                    <td className="px-4 py-3 text-[#6E5D53]">{p.paymentDate}</td>
                    <td className="px-4 py-3">
                      <div>{p.method}</div>
                      <div className="text-[11px] text-[#6E5D53]">{p.reference}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {formatTaka(p.amountMinor)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Supplier Payable Detail Modal */}
      {selectedSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120B]/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#D5CEA3] bg-[#FAF8F2] p-6 shadow-xl text-xs">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#1A120B]">
                  {selectedSupplier.name}
                </h2>
                <p className="text-[#6E5D53]">
                  {selectedSupplier.code} · {selectedSupplier.paymentTerms} ·{" "}
                  {selectedSupplier.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSupplier(null)}
                className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-1.5 font-semibold"
              >
                Close
              </button>
            </div>
            {(() => {
              const supInvoices = rows.filter(
                (r) => r.supplierId === selectedSupplier.id
              );
              const invTotal = supInvoices.reduce((s, r) => s + r.amountMinor, 0);
              const paidTotal = supInvoices.reduce((s, r) => s + r.paidMinor, 0);
              const outTotal = supInvoices.reduce((s, r) => s + r.outstandingMinor, 0);
              return (
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-[#D5CEA3] bg-white p-3">
                    <div className="text-[#6E5D53]">Invoiced</div>
                    <div className="mt-1 font-bold">{formatTaka(invTotal)}</div>
                  </div>
                  <div className="rounded-xl border border-[#D5CEA3] bg-white p-3">
                    <div className="text-[#6E5D53]">Paid</div>
                    <div className="mt-1 font-bold text-emerald-700">
                      {formatTaka(paidTotal)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#D5CEA3] bg-white p-3">
                    <div className="text-[#6E5D53]">Outstanding</div>
                    <div className="mt-1 font-bold text-amber-800">
                      {formatTaka(outTotal)}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
