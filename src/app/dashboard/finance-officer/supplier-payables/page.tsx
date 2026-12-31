"use client";

import React from "react";
import { CreditCard } from "lucide-react";
import { KpiCard, PageHeader } from "@/components/dashboards/super-admin/ui";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

type AgingBuckets = {
  CURRENT: string;
  DAYS_1_30: string;
  DAYS_31_60: string;
  DAYS_61_90: string;
  DAYS_90_PLUS: string;
};

type ApAgingRow = {
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  currencyCode: string;
  buckets: AgingBuckets;
  totalOutstanding: string;
  openInvoiceCount: number;
};

type ApAgingResponse = {
  asOfDate: string;
  rows: ApAgingRow[];
  total: number;
  page: number;
  pageSize: number;
  currencySummaries: Array<{
    currencyCode: string;
    buckets: AgingBuckets;
    totalOutstanding: string;
    openInvoiceCount: number;
  }>;
};

export default function SupplierPayablesPage() {
  const organization = useOrganization();
  const url = organization.organizationId
    ? `/api/v1/finance/reports/ap-aging?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=100`
    : null;
  const aging = useLiveApiQuery<ApAgingResponse>(url);
  const rows = aging.data?.rows ?? [];
  const summary = aging.data?.currencySummaries ?? [];

  return (
    <main className="space-y-6">
      <PageHeader
        title="Supplier Payables"
        description="Organization-scoped accounts payable aging from the finance report service."
        badge="Live AP Aging · Read only"
      />

      <LiveDataStatusStrip
        label="accounts payable aging"
        loading={organization.loading || aging.loading}
        error={organization.error || aging.error}
        empty={!organization.loading && !aging.loading && !organization.error && !aging.error && (aging.data?.total ?? 0) === 0}
        organizationName={organization.organization?.name}
        onRefresh={() => {
          organization.refetch();
          aging.refetch();
        }}
        emptyMessage="No open supplier balances were returned for this organization."
      />

      {!organization.loading && !aging.loading && !organization.error && !aging.error && summary.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {summary.map((currency) => (
            <KpiCard
              key={currency.currencyCode}
              title={`Open AP · ${currency.currencyCode}`}
              value={currency.totalOutstanding}
              icon={CreditCard}
              subtitle={`${currency.openInvoiceCount} open invoice${currency.openInvoiceCount === 1 ? "" : "s"}`}
            />
          ))}
        </div>
      )}

      {!organization.loading && !aging.loading && !organization.error && !aging.error && rows.length > 0 && (
        <section className="overflow-x-auto rounded-xl border border-[#D5CEA3] bg-white p-4 dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">Supplier aging by currency</h2>
            <p className="text-xs text-slate-500 dark:text-[#BDB5AA]">As of {aging.data?.asOfDate}</p>
          </div>
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-[#D5CEA3] text-slate-500 dark:border-[#4A382C] dark:text-[#BDB5AA]">
              <tr>
                <th className="px-2 py-2">Supplier</th><th className="px-2 py-2">Currency</th>
                <th className="px-2 py-2 text-right">Current</th><th className="px-2 py-2 text-right">1–30</th>
                <th className="px-2 py-2 text-right">31–60</th><th className="px-2 py-2 text-right">61–90</th>
                <th className="px-2 py-2 text-right">90+</th><th className="px-2 py-2 text-right">Outstanding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/60 dark:divide-[#4A382C]">
              {rows.map((row) => (
                <tr key={`${row.supplierId}:${row.currencyCode}`}>
                  <td className="px-2 py-2 text-[#1A120B] dark:text-[#F8F5ED]">{row.supplierName} ({row.supplierCode})</td>
                  <td className="px-2 py-2">{row.currencyCode}</td>
                  <td className="px-2 py-2 text-right">{row.buckets.CURRENT}</td>
                  <td className="px-2 py-2 text-right">{row.buckets.DAYS_1_30}</td>
                  <td className="px-2 py-2 text-right">{row.buckets.DAYS_31_60}</td>
                  <td className="px-2 py-2 text-right">{row.buckets.DAYS_61_90}</td>
                  <td className="px-2 py-2 text-right">{row.buckets.DAYS_90_PLUS}</td>
                  <td className="px-2 py-2 text-right font-medium">{row.totalOutstanding}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
        Supplier invoice detail, payment history, and payment recording are unavailable because the corresponding backend services are not implemented. This page displays only the verified AP aging report and does not claim payment persistence.
      </section>
    </main>
  );
}
