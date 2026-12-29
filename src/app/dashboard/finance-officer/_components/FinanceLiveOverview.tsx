"use client";

import React from "react";
import { Calculator, FileSpreadsheet, TrendingUp, Wallet } from "lucide-react";
import { KpiCard } from "@/components/dashboards/super-admin/ui";
import {
  LiveDataStatusStrip,
  useLiveApiQuery,
} from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

interface CurrencyApSummary {
  currencyCode: string;
  invoicedTotal: string;
  settledTotal: string;
  outstandingTotal: string;
  overdueTotal: string;
  unallocatedCreditTotal: string;
  netPayableTotal: string;
  invoiceCount: number;
  overdueInvoiceCount: number;
}

interface CurrencyValSummary {
  currencyCode: string;
  totalQuantity: string;
  totalValuation: string;
  poolCount: number;
}

interface CurrencyCogsSummary {
  currencyCode: string;
  totalQuantitySold: string;
  totalCogs: string;
  consumptionLines: number;
}

interface GeneralSummaryResponse {
  asOfDate: string;
  organization: {
    id: string;
    name: string | null;
    baseCurrencyCode: string | null;
    defaultLandedCostMethod: string;
  };
  accountsPayableByCurrency: CurrencyApSummary[];
  inventoryValuationByCurrency: CurrencyValSummary[];
  cogsByCurrency: CurrencyCogsSummary[];
  realizedFxSummaryBase: { netRealizedFxBase: string };
  unrealizedFxSummaryBase: { netUnrealizedFxBase: string };
  landedCostSummaryBase: { totalBaseAmount: string };
}

export function FinanceLiveOverview({
  mode = "summary",
}: {
  mode?: "summary" | "payables";
}) {
  const org = useOrganization();
  const summaryUrl = org.organizationId
    ? `/api/v1/finance/reports/summary?organizationId=${encodeURIComponent(org.organizationId)}`
    : null;
  const apUrl =
    mode === "payables" && org.organizationId
      ? `/api/v1/accounts-payable?organizationId=${encodeURIComponent(org.organizationId)}&pageSize=25`
      : null;

  const summary = useLiveApiQuery<GeneralSummaryResponse>(summaryUrl);
  const ap = useLiveApiQuery<{
    asOfDate: string;
    total: number;
    currencySummaries: CurrencyApSummary[];
  }>(apUrl);

  const loading = org.loading || summary.loading || (mode === "payables" && ap.loading);
  const error = org.error || summary.error || (mode === "payables" ? ap.error : null);
  const baseCur = summary.data?.organization.baseCurrencyCode ?? "BDT";
  const apCurrencies =
    mode === "payables"
      ? (ap.data?.currencySummaries ?? [])
      : (summary.data?.accountsPayableByCurrency ?? []);
  const valCurrencies = summary.data?.inventoryValuationByCurrency ?? [];
  const cogsCurrencies = summary.data?.cogsByCurrency ?? [];
  const isEmpty =
    !loading &&
    !error &&
    apCurrencies.length === 0 &&
    valCurrencies.length === 0 &&
    cogsCurrencies.length === 0;

  return (
    <section className="space-y-3">
      <LiveDataStatusStrip
        label={mode === "payables" ? "Accounts Payable" : "Financial Summary"}
        loading={loading}
        error={error}
        empty={isEmpty}
        organizationName={org.organization?.name}
        onRefresh={() => {
          org.refetch();
          summary.refetch();
          if (mode === "payables") ap.refetch();
        }}
        emptyMessage="Live PostgreSQL connected — no approved invoices, cost layers, or COGS recorded yet for this organization."
      />

      {!loading && !error && summary.data && !isEmpty && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            title="Live Open AP"
            value={
              apCurrencies[0]
                ? `${apCurrencies[0].currencyCode} ${apCurrencies[0].outstandingTotal}`
                : `${baseCur} 0.0000`
            }
            icon={FileSpreadsheet}
            subtitle={
              apCurrencies.length > 1
                ? `${apCurrencies.length} active currencies (segregated)`
                : `${apCurrencies[0]?.overdueInvoiceCount ?? 0} overdue`
            }
          />
          <KpiCard
            title="Live FIFO Valuation"
            value={
              valCurrencies[0]
                ? `${valCurrencies[0].currencyCode} ${valCurrencies[0].totalValuation}`
                : `${baseCur} 0.0000`
            }
            icon={Wallet}
            subtitle={`${valCurrencies[0]?.totalQuantity ?? "0.0000"} units on hand`}
          />
          <KpiCard
            title="Live COGS"
            value={
              cogsCurrencies[0]
                ? `${cogsCurrencies[0].currencyCode} ${cogsCurrencies[0].totalCogs}`
                : `${baseCur} 0.0000`
            }
            icon={Calculator}
            subtitle={`${cogsCurrencies[0]?.consumptionLines ?? 0} FIFO consumption lines`}
          />
          <KpiCard
            title="Net FX (Realized / Unreal.)"
            value={`${baseCur} ${summary.data.realizedFxSummaryBase.netRealizedFxBase}`}
            icon={TrendingUp}
            subtitle={`Unrealized: ${baseCur} ${summary.data.unrealizedFxSummaryBase.netUnrealizedFxBase}`}
          />
        </div>
      )}
    </section>
  );
}
