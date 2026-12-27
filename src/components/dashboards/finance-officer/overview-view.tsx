"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  aggregateValuationByWarehouse,
  calculateFifoVsWac,
  computeProfitability,
} from "@/components/modules/finance/calculations";
import {
  IconArrowRight,
  IconCalculator,
  IconFileBar,
  IconLayers,
  IconReceipt,
  IconTrendingUp,
} from "@/components/modules/finance/icons";
import {
  COGS_PRODUCT_PRESETS,
  INITIAL_SUPPLIER_PAYABLES,
  INVENTORY_VALUATION_ITEMS,
  PROFITABILITY_ITEMS,
  WAREHOUSE_CITIES,
} from "@/components/modules/finance/mock-data";
import {
  ComparisonBar,
  KpiCard,
  PageHeader,
  PanelCard,
  StatusBadge,
} from "@/components/modules/finance/ui";
import {
  formatBDT,
  formatBDTAuto,
  formatPercent,
} from "@/lib/formatters";

export function OverviewView() {
  const stats = useMemo(() => {
    const fifoInventoryTotal = INVENTORY_VALUATION_ITEMS.reduce(
      (sum, item) => sum + item.fifoValue,
      0,
    );
    const wacInventoryTotal = INVENTORY_VALUATION_ITEMS.reduce(
      (sum, item) => sum + item.wacValue,
      0,
    );
    const warehouseSummaries = aggregateValuationByWarehouse(
      INVENTORY_VALUATION_ITEMS,
      WAREHOUSE_CITIES,
    );

    const profMetrics = PROFITABILITY_ITEMS.map((item) =>
      computeProfitability(item, "FIFO"),
    );
    const totalRevenue = profMetrics.reduce((s, m) => s + m.revenue, 0);
    const totalGrossProfit = profMetrics.reduce((s, m) => s + m.grossProfit, 0);
    const grossMarginPct =
      totalRevenue > 0 ? (totalGrossProfit / totalRevenue) * 100 : 0;

    const outstandingPayables = INITIAL_SUPPLIER_PAYABLES.reduce(
      (sum, p) => sum + Math.max(0, p.totalAmount - p.paidAmount),
      0,
    );
    const overdueCount = INITIAL_SUPPLIER_PAYABLES.filter(
      (p) => p.status === "OVERDUE",
    ).length;

    const benchmark = COGS_PRODUCT_PRESETS[0];
    const cogsPreview = calculateFifoVsWac(
      benchmark.layers,
      benchmark.defaultIssuedQty,
    );

    return {
      fifoInventoryTotal,
      wacInventoryTotal,
      valuationVariance: fifoInventoryTotal - wacInventoryTotal,
      warehouseSummaries,
      totalRevenue,
      totalGrossProfit,
      grossMarginPct,
      outstandingPayables,
      overdueCount,
      cogsPreview,
      benchmark,
    };
  }, []);

  const maxWarehouseVal = Math.max(
    ...stats.warehouseSummaries.map((w) => Math.max(w.fifoValue, w.wacValue)),
    1,
  );

  const quickModules = [
    {
      href: "/dashboard/finance-officer/cogs",
      title: "COGS Calculator",
      description: "Interactive FIFO vs WAC layer simulation and batch breakdown.",
      metric: `FIFO ${formatBDT(stats.cogsPreview.fifoCogs)} vs WAC ${formatBDT(stats.cogsPreview.wacCogs)}`,
      icon: IconCalculator,
    },
    {
      href: "/dashboard/finance-officer/valuation",
      title: "Inventory Valuation",
      description: "Product-wise and warehouse-wise closing stock comparison.",
      metric: `${stats.warehouseSummaries.length} warehouses reconciled`,
      icon: IconLayers,
    },
    {
      href: "/dashboard/finance-officer/profitability",
      title: "Profitability Analysis",
      description: "Purchase cost vs selling price, gross profit, and margin %.",
      metric: `${formatPercent(stats.grossMarginPct)} blended margin`,
      icon: IconTrendingUp,
    },
    {
      href: "/dashboard/finance-officer/supplier-payables",
      title: "Supplier Payables",
      description: "Track outstanding invoices, due dates, and payment history.",
      metric: `${stats.overdueCount} overdue invoices`,
      icon: IconReceipt,
    },
    {
      href: "/dashboard/finance-officer/reports",
      title: "Financial Reports",
      description: "Filter by date range, refresh timestamps, and export CSV.",
      metric: "CSV export ready (UTF-8)",
      icon: IconFileBar,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance Officer · FY 2026"
        title="Financial Overview"
        description="Monitor inventory valuation across FIFO and WAC, track gross profitability, reconcile supplier payables, and export audit-ready reports."
        actions={
          <Link
            href="/dashboard/finance-officer/reports"
            className="inline-flex items-center gap-2 rounded-xl bg-[#174d3b] px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-[#103d2e] dark:bg-[#2f8c6a] dark:hover:bg-[#3ca37c]"
          >
            <IconFileBar className="size-4" />
            Export Reports
          </Link>
        }
      />

      {/* Primary KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Inventory Value (FIFO)"
          value={formatBDT(stats.fifoInventoryTotal)}
          sublabel={`${stats.valuationVariance >= 0 ? "+" : ""}${formatBDT(stats.valuationVariance)} vs WAC`}
          tone="primary"
          icon={<IconLayers className="size-4" />}
        />
        <KpiCard
          label="Inventory Value (WAC)"
          value={formatBDT(stats.wacInventoryTotal)}
          sublabel="Weighted average across 4 hubs"
          tone="neutral"
          icon={<IconCalculator className="size-4" />}
        />
        <KpiCard
          label="Gross Profit (FIFO)"
          value={formatBDT(stats.totalGrossProfit)}
          sublabel={`Margin ${formatPercent(stats.grossMarginPct)} on ${formatBDT(stats.totalRevenue)}`}
          tone="positive"
          icon={<IconTrendingUp className="size-4" />}
        />
        <KpiCard
          label="Outstanding Payables"
          value={formatBDT(stats.outstandingPayables)}
          sublabel={`${stats.overdueCount} invoices overdue`}
          tone={stats.overdueCount > 0 ? "danger" : "positive"}
          icon={<IconReceipt className="size-4" />}
        />
      </section>

      {/* Visual Snapshot Row */}
      <section className="grid gap-6 xl:grid-cols-[1.25fr_0.95fr]">
        <PanelCard
          title="Warehouse Valuation: FIFO vs WAC"
          subtitle="Closing inventory balance by warehouse hub (BDT)"
          actions={
            <Link
              href="/dashboard/finance-officer/valuation"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#174d3b] hover:underline dark:text-[#5cb88a]"
            >
              View full breakdown
              <IconArrowRight className="size-3.5" />
            </Link>
          }
        >
          <div className="space-y-5 p-5">
            {stats.warehouseSummaries.map((wh) => (
              <ComparisonBar
                key={wh.warehouseId}
                label={wh.warehouseName}
                sublabel={`${wh.warehouseCode} · ${wh.skuCount} SKUs · ${wh.totalUnits.toLocaleString("en-US")} units`}
                primaryLabel="FIFO"
                primaryValue={wh.fifoValue}
                primaryText={formatBDT(wh.fifoValue)}
                secondaryLabel="WAC"
                secondaryValue={wh.wacValue}
                secondaryText={formatBDT(wh.wacValue)}
                maxValue={maxWarehouseVal}
              />
            ))}
            <div className="flex flex-wrap items-center gap-4 border-t border-[#edf0ed] pt-3 text-xs text-[#697870] dark:border-[#1d2c26] dark:text-[#91a59b]">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-[#174d3b] dark:bg-[#4ca478]" />
                FIFO valuation
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-[#8ab59b] dark:bg-[#315d4b]" />
                WAC valuation
              </span>
            </div>
          </div>
        </PanelCard>

        <PanelCard
          title="FIFO vs WAC Benchmark Example"
          subtitle={`${stats.benchmark.name} · ${stats.cogsPreview.issuedQty} units issued`}
          actions={<StatusBadge variant="primary">Interactive</StatusBadge>}
        >
          <div className="space-y-4 p-5">
            <div className="rounded-xl border border-[#edf0ed] bg-[#fbfcfa] p-4 dark:border-[#1d2c26] dark:bg-[#192621]">
              <p className="text-xs font-medium text-[#697870] dark:text-[#91a59b]">
                Receipt Layers
              </p>
              <div className="mt-2.5 space-y-2 text-sm">
                {stats.benchmark.layers.map((layer, index) => (
                  <div
                    key={layer.id}
                    className="flex items-center justify-between gap-2 tabular-nums"
                  >
                    <span className="text-[#42554a] dark:text-[#b2c2ba]">
                      Layer {index + 1}: {layer.quantity} units @ {formatBDT(layer.unitCost)}
                    </span>
                    <span className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                      {formatBDT(layer.quantity * layer.unitCost)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#c8ddd2] bg-[#edf5ef] p-3.5 dark:border-[#284d3e] dark:bg-[#173329]">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#174d3b] dark:text-[#72cfa0]">
                  FIFO COGS
                </p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-[#17231f] dark:text-[#e8f0ec]">
                  {formatBDT(stats.cogsPreview.fifoCogs)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#436455] dark:text-[#9db0a7]">
                  Avg {formatBDTAuto(stats.cogsPreview.fifoAverageUnitCost)}/unit
                </p>
              </div>
              <div className="rounded-xl border border-[#e5eae5] bg-[#f7f8f5] p-3.5 dark:border-[#24352e] dark:bg-[#192621]">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6962] dark:text-[#9db0a7]">
                  WAC COGS
                </p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-[#17231f] dark:text-[#e8f0ec]">
                  {formatBDT(stats.cogsPreview.wacCogs)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#697870] dark:text-[#91a59b]">
                  Unit cost {formatBDTAuto(stats.cogsPreview.wacUnitCost)}
                </p>
              </div>
            </div>

            <Link
              href="/dashboard/finance-officer/cogs"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#174d3b] px-4 py-2.5 text-sm font-semibold text-[#174d3b] transition hover:bg-[#174d3b] hover:text-white dark:border-[#5cb88a] dark:text-[#5cb88a] dark:hover:bg-[#2f8c6a] dark:hover:text-white"
            >
              Open Interactive COGS Calculator
              <IconArrowRight className="size-4" />
            </Link>
          </div>
        </PanelCard>
      </section>

      {/* Module Directory */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#17231f] dark:text-[#e8f0ec]">
          Finance Officer Modules
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quickModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.href}
                href={mod.href}
                className="group flex flex-col justify-between rounded-2xl border border-[#e5eae5] bg-white p-5 transition hover:-translate-y-0.5 hover:border-[#174d3b]/40 hover:shadow-md dark:border-[#24352e] dark:bg-[#141f1b] dark:hover:border-[#5cb88a]/40"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="grid size-10 place-items-center rounded-xl bg-[#edf5ef] text-[#174d3b] dark:bg-[#173329] dark:text-[#5cb88a]">
                      <Icon className="size-5" />
                    </span>
                    <IconArrowRight className="size-4 text-[#84918a] transition group-hover:translate-x-0.5 group-hover:text-[#174d3b] dark:group-hover:text-[#5cb88a]" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                    {mod.title}
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-[#697870] dark:text-[#91a59b]">
                    {mod.description}
                  </p>
                </div>
                <p className="mt-4 border-t border-[#edf0ed] pt-3 text-xs font-medium text-[#174d3b] dark:border-[#1d2c26] dark:text-[#72cfa0]">
                  {mod.metric}
                </p>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
