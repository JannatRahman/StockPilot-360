"use client";

import React from "react";
import { ViewerAuditorDashboard } from "@/components/dashboards/viewer-auditor/ViewerAuditorDashboard";
import { CheckCircle2, FileSearch, History, ShieldCheck } from "lucide-react";
import { KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import {
  LiveDataStatusStrip,
  useLiveApiQuery,
} from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";
import { ViewerAuditorLiveSections } from "@/components/dashboards/viewer-auditor/ViewerAuditorLiveSections";

interface ReconciliationResponse {
  asOfDate: string;
  allReconciled: boolean;
  totalLedgerEntriesInspected: number;
  rows: Array<{
    supplierId: string;
    supplierName: string;
    currencyCode: string;
    invoiceOutstandingTotal: string;
    ledgerNetAmount: string;
    discrepancyAmount: string;
    isReconciled: boolean;
  }>;
}

interface CostHistoryResponse {
  total: number;
  items: Array<{
    id: string;
    businessDate: string;
    eventType: string;
    productSku: string;
    warehouseCode: string;
    quantityDelta: string;
    valueDelta: string;
  }>;
}

interface RealizedFxResponse {
  asOfDate: string;
  summary: { totalGainBase: string; totalLossBase: string; netRealizedFxBase: string };
}

export default function ViewerAuditorPage() {
  const org = useOrganization();
  const q = org.organizationId
    ? `organizationId=${encodeURIComponent(org.organizationId)}`
    : null;

  const recon = useLiveApiQuery<ReconciliationResponse>(
    q ? `/api/v1/accounts-payable/reconciliation?${q}` : null,
  );
  const history = useLiveApiQuery<CostHistoryResponse>(
    q ? `/api/v1/finance/reports/fifo-cost-history?${q}&page=1&pageSize=10` : null,
  );
  const realizedFx = useLiveApiQuery<RealizedFxResponse>(
    q ? `/api/v1/finance/reports/realized-fx?${q}` : null,
  );

  const loading = org.loading || recon.loading || history.loading || realizedFx.loading;
  const error = org.error || recon.error || history.error || realizedFx.error;
  const baseCur = org.organization?.baseCurrencyCode ?? "BDT";
  const isEmpty =
    !loading &&
    !error &&
    (recon.data?.rows.length ?? 0) === 0 &&
    (history.data?.total ?? 0) === 0;

  return (
    <div className="space-y-6">
      <ViewerAuditorDashboard />
      <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
        The legacy dashboard charts and KPI cards above use demonstration fixtures. Live organization records are shown below.
      </p>
      <ViewerAuditorLiveSections />
      <main className="space-y-6">
      <PageHeader
        title="Viewer Auditor"
        description="Read-only financial reconciliation, immutable FIFO cost history, and realized FX audit view."
        badge="Read-Only Role"
      />

      <LiveDataStatusStrip
        label="Audit & Reconciliation Ledger"
        loading={loading}
        error={error}
        empty={isEmpty}
        organizationName={org.organization?.name}
        onRefresh={() => {
          org.refetch();
          recon.refetch();
          history.refetch();
          realizedFx.refetch();
        }}
        emptyMessage="No AP ledger or FIFO cost events recorded yet for this organization."
      />

      {!loading && !error && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              title="AP Reconciliation"
              value={recon.data?.allReconciled ? "Reconciled" : "Variance"}
              icon={ShieldCheck}
              subtitle={`${recon.data?.totalLedgerEntriesInspected ?? 0} ledger entries inspected`}
            />
            <KpiCard
              title="Suppliers Audited"
              value={String(recon.data?.rows.length ?? 0)}
              icon={CheckCircle2}
              subtitle={`As of ${recon.data?.asOfDate ?? "—"}`}
            />
            <KpiCard
              title="FIFO Cost Events"
              value={String(history.data?.total ?? 0)}
              icon={History}
              subtitle="Append-only audit trail"
            />
            <KpiCard
              title="Net Realized FX"
              value={`${baseCur} ${realizedFx.data?.summary.netRealizedFxBase ?? "0.0000"}`}
              icon={FileSearch}
              subtitle={`Gain ${realizedFx.data?.summary.totalGainBase ?? "0.0000"} / Loss ${realizedFx.data?.summary.totalLossBase ?? "0.0000"}`}
            />
          </div>

          {(history.data?.items.length ?? 0) > 0 && (
            <section className="rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
              <h2 className="mb-3 text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                Recent Immutable FIFO Cost Events
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#D5CEA3]/60 text-[#6E5D53] dark:border-[#4A382C] dark:text-[#BDB5AA]">
                    <tr>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Event</th>
                      <th className="py-2 pr-3">Warehouse</th>
                      <th className="py-2 pr-3">SKU</th>
                      <th className="py-2 pr-3 text-right">Qty Δ</th>
                      <th className="py-2 text-right">Value Δ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.data!.items.map((evt) => (
                      <tr
                        key={evt.id}
                        className="border-b border-[#D5CEA3]/30 last:border-0 dark:border-[#4A382C]/50"
                      >
                        <td className="py-2 pr-3">{evt.businessDate}</td>
                        <td className="py-2 pr-3">
                          <StatusBadge status={evt.eventType} />
                        </td>
                        <td className="py-2 pr-3">{evt.warehouseCode}</td>
                        <td className="py-2 pr-3 font-medium">{evt.productSku}</td>
                        <td className="py-2 pr-3 text-right font-mono">{evt.quantityDelta}</td>
                        <td className="py-2 text-right font-mono">{evt.valueDelta}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
      </main>
    </div>
  );
}
