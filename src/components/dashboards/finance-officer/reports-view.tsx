"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  IconCheckCircle,
  IconClock,
  IconDownload,
  IconFileBar,
  IconPrinter,
  IconRefresh,
  IconX,
} from "@/components/modules/finance/icons";
import { FINANCIAL_REPORT_ROWS } from "@/components/modules/finance/mock-data";
import {
  EmptyState,
  FilterSelect,
  KpiCard,
  PageHeader,
  PanelCard,
  SearchInput,
  StatusBadge,
  TableSkeleton,
} from "@/components/modules/finance/ui";
import {
  downloadCsvFile,
  formatBDT,
  formatDateShort,
  formatDateTime,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { ReportCategory } from "@/types/finance";

type CategoryFilter = "ALL" | ReportCategory;

const REPORT_TYPE_LABELS: Record<CategoryFilter, string> = {
  ALL: "Executive Financial Summary",
  summary: "Reconciliation Snapshots",
  valuation: "Inventory Valuation (FIFO vs WAC)",
  profitability: "COGS & Profitability",
  payables: "Supplier Payables Ledger",
};

export function ReportsView() {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [dateFrom, setDateFrom] = useState("2026-10-01");
  const [dateTo, setDateTo] = useState("2026-12-31");
  const [search, setSearch] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [generatedAt, setGeneratedAt] = useState<string>("25 Dec 2026, 08:00:00 am");
  const [exportToast, setExportToast] = useState<string | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, []);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return FINANCIAL_REPORT_ROWS.filter((row) => {
      const matchCat =
        categoryFilter === "ALL" || row.category === categoryFilter;
      const matchFrom = !dateFrom || row.date >= dateFrom;
      const matchTo = !dateTo || row.date <= dateTo;
      const matchQuery =
        query.length === 0 ||
        row.reference.toLowerCase().includes(query) ||
        row.entity.toLowerCase().includes(query) ||
        row.description.toLowerCase().includes(query) ||
        row.status.toLowerCase().includes(query);
      return matchCat && matchFrom && matchTo && matchQuery;
    }).sort((a, b) => b.date.localeCompare(a.date));
  }, [categoryFilter, dateFrom, dateTo, search]);

  const totals = useMemo(() => {
    const fifoTotal = filteredRows.reduce((s, r) => s + r.fifoAmount, 0);
    const wacTotal = filteredRows.reduce((s, r) => s + r.wacAmount, 0);
    const revenueOrBilled = filteredRows.reduce(
      (s, r) => s + r.revenueOrBilled,
      0,
    );
    const variance = fifoTotal - wacTotal;
    return { fifoTotal, wacTotal, revenueOrBilled, variance };
  }, [filteredRows]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(() => {
      setGeneratedAt(formatDateTime(new Date()));
      setIsRefreshing(false);
    }, 450);
  };

  const applyPreset = (preset: "30d" | "q4" | "all") => {
    if (preset === "30d") {
      setDateFrom("2026-11-25");
      setDateTo("2026-12-25");
    } else if (preset === "q4") {
      setDateFrom("2026-10-01");
      setDateTo("2026-12-31");
    } else {
      setDateFrom("");
      setDateTo("");
    }
    setGeneratedAt(formatDateTime(new Date()));
  };

  const handleExportCsv = () => {
    if (filteredRows.length === 0) return;

    const timestamp = formatDateTime(new Date());
    setGeneratedAt(timestamp);

    const headers = [
      "Date",
      "Reference",
      "Category",
      "Entity / Product",
      "Description",
      "FIFO Amount (BDT)",
      "WAC Amount (BDT)",
      "Revenue / Billed (BDT)",
      "Impact / Variance (BDT)",
      "Status",
      "Report Generated At",
    ];

    const rows = filteredRows.map((row) => [
      row.date,
      row.reference,
      REPORT_TYPE_LABELS[row.category],
      row.entity,
      row.description,
      row.fifoAmount,
      row.wacAmount,
      row.revenueOrBilled,
      row.balanceImpact,
      row.status,
      timestamp,
    ]);

    const slug = categoryFilter === "ALL" ? "executive-summary" : categoryFilter;
    const filename = `stockpilot-finance-${slug}-${dateFrom || "start"}-to-${dateTo || "all"}.csv`;

    downloadCsvFile(filename, headers, rows);
    setExportToast(`Exported ${filteredRows.length} rows to ${filename}`);
  };

  const statusVariant = (status: string) => {
    if (status === "PAID" || status === "APPROVED" || status === "RECONCILED") {
      return "success" as const;
    }
    if (status === "OVERDUE") return "danger" as const;
    if (status === "PARTIAL") return "warning" as const;
    return "info" as const;
  };

  const resetFilters = () => {
    setCategoryFilter("ALL");
    setDateFrom("2026-10-01");
    setDateTo("2026-12-31");
    setSearch("");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Audit & Export Center"
        title="Financial Summary Reports"
        description="Filter consolidated financial entries by date range and category, inspect generation timestamps, and export UTF-8 CSV statements."
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e5eae5] bg-white px-3.5 py-2.5 text-sm font-medium text-[#34453d] transition hover:bg-[#f2f5f1] dark:border-[#24352e] dark:bg-[#141f1b] dark:text-[#d5e2db] dark:hover:bg-[#192621]"
            >
              <IconRefresh
                className={cn("size-4", isRefreshing && "animate-spin")}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e5eae5] bg-white px-3.5 py-2.5 text-sm font-medium text-[#34453d] transition hover:bg-[#f2f5f1] dark:border-[#24352e] dark:bg-[#141f1b] dark:text-[#d5e2db] dark:hover:bg-[#192621]"
            >
              <IconPrinter className="size-4" />
              Print
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#174d3b] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#103d2e] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#2f8c6a] dark:hover:bg-[#3ca37c]"
            >
              <IconDownload className="size-4" />
              Export CSV
            </button>
          </div>
        }
      />

      {/* Timestamp Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5eae5] bg-white px-4 py-2.5 text-xs text-[#5a6962] dark:border-[#24352e] dark:bg-[#141f1b] dark:text-[#9db0a7]">
        <span className="inline-flex items-center gap-2">
          <IconClock className="size-3.5 text-[#174d3b] dark:text-[#5cb88a]" />
          <span>
            Report generated:{" "}
            <strong className="text-[#17231f] dark:text-[#e8f0ec]">
              {generatedAt}
            </strong>
          </span>
        </span>
        <span className="inline-flex items-center gap-2">
          <StatusBadge variant="primary">
            {REPORT_TYPE_LABELS[categoryFilter]}
          </StatusBadge>
          <span>
            Range: {dateFrom ? formatDateShort(dateFrom) : "Start"} →{" "}
            {dateTo ? formatDateShort(dateTo) : "Latest"}
          </span>
        </span>
      </div>

      {exportToast ? (
        <div
          role="status"
          className="no-print flex items-center justify-between gap-3 rounded-xl border border-[#cce5d5] bg-[#edf7f0] px-4 py-3 text-xs font-medium text-[#175e3c] dark:border-[#224d39] dark:bg-[#153125] dark:text-[#70d19e]"
        >
          <span className="inline-flex items-center gap-2">
            <IconCheckCircle className="size-4 shrink-0" />
            {exportToast}
          </span>
          <button
            type="button"
            onClick={() => setExportToast(null)}
            aria-label="Dismiss export notification"
          >
            <IconX className="size-4" />
          </button>
        </div>
      ) : null}

      {/* Summary KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Filtered Records"
          value={String(filteredRows.length)}
          sublabel={`From ${FINANCIAL_REPORT_ROWS.length} total entries`}
          tone="neutral"
          icon={<IconFileBar className="size-4" />}
        />
        <KpiCard
          label="FIFO Total"
          value={formatBDT(totals.fifoTotal)}
          sublabel="Aggregate FIFO ledger value"
          tone="primary"
        />
        <KpiCard
          label="WAC Total"
          value={formatBDT(totals.wacTotal)}
          sublabel={`Variance: ${totals.variance >= 0 ? "+" : ""}${formatBDT(totals.variance)}`}
          tone="neutral"
        />
        <KpiCard
          label="Revenue / Billed"
          value={formatBDT(totals.revenueOrBilled)}
          sublabel="Within selected date range"
          tone="positive"
        />
      </section>

      {/* Date & Category Filters */}
      <PanelCard className="no-print">
        <div className="space-y-4 p-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1.2fr_1fr_auto_auto]">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search reference, entity, or description..."
              ariaLabel="Search report rows"
            />
            <FilterSelect
              ariaLabel="Filter by report type"
              value={categoryFilter}
              onChange={(v) => setCategoryFilter(v as CategoryFilter)}
              options={[
                { value: "ALL", label: "All Categories (Executive Summary)" },
                { value: "valuation", label: "Inventory Valuation (FIFO vs WAC)" },
                { value: "profitability", label: "COGS & Profitability" },
                { value: "payables", label: "Supplier Payables Ledger" },
                { value: "summary", label: "Reconciliation Snapshots" },
              ]}
            />
            <label className="flex items-center gap-2 text-xs text-[#5a6962] dark:text-[#9db0a7]">
              <span className="shrink-0 font-medium">From</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm text-[#17231f] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-[#5a6962] dark:text-[#9db0a7]">
              <span className="shrink-0 font-medium">To</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm text-[#17231f] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#edf0ed] pt-3 dark:border-[#1d2c26]">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="mr-1 text-[#78867f] dark:text-[#788c83]">
                Quick range:
              </span>
              <button
                type="button"
                onClick={() => applyPreset("30d")}
                className="rounded-lg border border-[#e5eae5] bg-[#fbfcfa] px-2.5 py-1 font-medium text-[#42554a] hover:bg-[#edf5ef] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#b2c2ba]"
              >
                Last 30 Days
              </button>
              <button
                type="button"
                onClick={() => applyPreset("q4")}
                className="rounded-lg border border-[#e5eae5] bg-[#fbfcfa] px-2.5 py-1 font-medium text-[#42554a] hover:bg-[#edf5ef] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#b2c2ba]"
              >
                Q4 2026
              </button>
              <button
                type="button"
                onClick={() => applyPreset("all")}
                className="rounded-lg border border-[#e5eae5] bg-[#fbfcfa] px-2.5 py-1 font-medium text-[#42554a] hover:bg-[#edf5ef] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#b2c2ba]"
              >
                All Dates
              </button>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-[#174d3b] hover:underline dark:text-[#5cb88a]"
            >
              Reset filters
            </button>
          </div>
        </div>
      </PanelCard>

      {/* Report Ledger Table */}
      <PanelCard
        title={REPORT_TYPE_LABELS[categoryFilter]}
        subtitle={`UTF-8 CSV export includes all ${filteredRows.length} filtered rows with timestamp metadata.`}
      >
        {isRefreshing ? (
          <TableSkeleton rows={6} columns={6} />
        ) : filteredRows.length === 0 ? (
          <EmptyState
            title="No entries in the selected date range"
            description="Expand your date filter or switch report categories to inspect and export financial records."
            action={
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-xl border border-[#174d3b] px-4 py-2 text-xs font-semibold text-[#174d3b] hover:bg-[#edf5ef] dark:border-[#5cb88a] dark:text-[#5cb88a]"
              >
                Reset report filters
              </button>
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[920px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                    <th className="px-5 py-3">Date &amp; Ref</th>
                    <th className="px-4 py-3">Entity / Description</th>
                    <th className="px-4 py-3 text-right">FIFO (৳)</th>
                    <th className="px-4 py-3 text-right">WAC (৳)</th>
                    <th className="px-4 py-3 text-right">Revenue / Billed</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                  {filteredRows.map((row) => (
                    <tr
                      key={row.id}
                      className="transition hover:bg-[#f7f8f5]/80 dark:hover:bg-[#192621]/60"
                    >
                      <td className="px-5 py-3.5 text-xs">
                        <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                          {formatDateShort(row.date)}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#697870] dark:text-[#91a59b]">
                          {row.reference}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                          {row.entity}
                        </p>
                        <p className="mt-0.5 text-xs text-[#697870] dark:text-[#91a59b]">
                          {row.description}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#174d3b] dark:text-[#5cb88a]">
                        {formatBDT(row.fifoAmount)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#42554a] dark:text-[#b2c2ba]">
                        {formatBDT(row.wacAmount)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#17231f] dark:text-[#e8f0ec]">
                        {row.revenueOrBilled > 0
                          ? formatBDT(row.revenueOrBilled)
                          : "—"}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge variant={statusVariant(row.status)}>
                          {row.status}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[#e5eae5] bg-[#fbfcfa] text-sm font-semibold dark:border-[#24352e] dark:bg-[#192621]">
                    <td className="px-5 py-3" colSpan={2}>
                      Total ({filteredRows.length} entries)
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#174d3b] dark:text-[#5cb88a]">
                      {formatBDT(totals.fifoTotal)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatBDT(totals.wacTotal)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatBDT(totals.revenueOrBilled)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26] md:hidden">
              {filteredRows.map((row) => (
                <article key={row.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                        {row.entity}
                      </p>
                      <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                        {formatDateShort(row.date)} · {row.reference}
                      </p>
                    </div>
                    <StatusBadge variant={statusVariant(row.status)}>
                      {row.status}
                    </StatusBadge>
                  </div>
                  <p className="text-xs text-[#5a6962] dark:text-[#9db0a7]">
                    {row.description}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-[#edf5ef] p-2 dark:bg-[#173329]">
                      <span className="block text-[#436455] dark:text-[#9db0a7]">FIFO</span>
                      <span className="font-semibold tabular-nums text-[#174d3b] dark:text-[#72cfa0]">
                        {formatBDT(row.fifoAmount)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[#f7f8f5] p-2 dark:bg-[#192621]">
                      <span className="block text-[#697870] dark:text-[#91a59b]">WAC</span>
                      <span className="font-semibold tabular-nums">
                        {formatBDT(row.wacAmount)}
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </PanelCard>
    </div>
  );
}
