"use client";

import Link from "next/link";
import { useMemo } from "react";
import { daysDifference } from "@/components/modules/finance/calculations";
import {
  IconAlertTriangle,
  IconArrowRight,
  IconFileBar,
  IconLayers,
} from "@/components/modules/finance/icons";
import { INVENTORY_VALUATION_ITEMS } from "@/components/modules/finance/mock-data";
import {
  KpiCard,
  PageHeader,
  PanelCard,
  StatusBadge,
} from "@/components/modules/finance/ui";
import {
  getBatchExpiryStatus,
  SALES_REFERENCE_DATE,
} from "@/components/modules/sales/helpers";
import {
  IconClipboardList,
  IconEye,
  IconShieldCheck,
} from "@/components/modules/sales/icons";
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_PRODUCT_STOCK,
  INITIAL_STOCK_BATCHES,
} from "@/components/modules/sales/mock-data";
import { formatBDT, formatDateShort } from "@/lib/formatters";

export function AuditorOverviewView() {
  const stats = useMemo(() => {
    const failedEvents = INITIAL_AUDIT_LOGS.filter((e) => e.status === "FAILED").length;
    const expiredBatches = INITIAL_STOCK_BATCHES.filter(
      (b) => getBatchExpiryStatus(b.expiryDate, SALES_REFERENCE_DATE).status === "EXPIRED",
    ).length;
    const deadStockItems = INITIAL_PRODUCT_STOCK.filter(
      (s) => daysDifference(s.lastMovedDate, SALES_REFERENCE_DATE) > 90,
    ).length;
    const fifoTotal = INVENTORY_VALUATION_ITEMS.reduce((s, i) => s + i.fifoValue, 0);
    const wacTotal = INVENTORY_VALUATION_ITEMS.reduce((s, i) => s + i.wacValue, 0);
    return { failedEvents, expiredBatches, deadStockItems, fifoTotal, wacTotal };
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Compliance & Oversight · Read-Only"
        title="Auditor Overview"
        description="Inspect immutable audit logs, failed/blocked security attempts, expiry & dead stock alerts, and FIFO vs WAC financial valuations."
        actions={
          <StatusBadge variant="primary" className="px-3 py-1.5 text-xs">
            <IconEye className="size-3.5" />
            Viewing Mode Only
          </StatusBadge>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Audited Events"
          value={String(INITIAL_AUDIT_LOGS.length)}
          sublabel="Immutable activity trail"
          tone="primary"
          icon={<IconClipboardList className="size-4" />}
        />
        <KpiCard
          label="Failed / Blocked Events"
          value={String(stats.failedEvents)}
          sublabel="403 & expired-batch blocks"
          tone={stats.failedEvents > 0 ? "danger" : "positive"}
          icon={<IconShieldCheck className="size-4" />}
        />
        <KpiCard
          label="Expiry & Dead Stock Alerts"
          value={String(stats.expiredBatches + stats.deadStockItems)}
          sublabel={`${stats.expiredBatches} expired · ${stats.deadStockItems} dead (>90d)`}
          tone="warning"
          icon={<IconAlertTriangle className="size-4" />}
        />
        <KpiCard
          label="Inventory Value (FIFO)"
          value={formatBDT(stats.fifoTotal)}
          sublabel={`WAC: ${formatBDT(stats.wacTotal)}`}
          tone="neutral"
          icon={<IconLayers className="size-4" />}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <PanelCard
          title="Recent Critical Audit Events"
          subtitle="Latest recorded actions and blocked attempts across the organization"
          actions={
            <Link
              href="/dashboard/viewer-auditor/audit-logs"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#174d3b] hover:underline dark:text-[#5cb88a]"
            >
              Full Audit Trail
              <IconArrowRight className="size-3.5" />
            </Link>
          }
        >
          <div className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
            {INITIAL_AUDIT_LOGS.slice(0, 6).map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                      {entry.user}
                    </span>
                    <StatusBadge variant="neutral">{entry.role}</StatusBadge>
                    <StatusBadge variant={entry.status === "SUCCESS" ? "success" : "danger"}>
                      {entry.status}
                    </StatusBadge>
                  </div>
                  <p className="mt-1 text-xs text-[#5a6962] dark:text-[#9db0a7]">
                    <strong>{entry.action}</strong> on {entry.resource} ({entry.resourceId}) —{" "}
                    {entry.details}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-[#78867f] dark:text-[#788c83]">
                  {formatDateShort(entry.timestamp)}
                </span>
              </div>
            ))}
          </div>
        </PanelCard>

        <PanelCard
          title="Read-Only Inspection Modules"
          subtitle="All mutation endpoints return 403 Forbidden for VIEWER/AUDITOR"
        >
          <div className="space-y-3 p-5">
            {[
              {
                href: "/dashboard/viewer-auditor/audit-logs",
                title: "Audit Trail Table",
                desc: "Searchable log with User, Role, Action, Resource, Status & Details.",
                icon: IconClipboardList,
              },
              {
                href: "/dashboard/viewer-auditor/inventory",
                title: "Expiry & Dead Stock Alerts",
                desc: "Inspect expired batches, near-expiry lots, and idle inventory.",
                icon: IconAlertTriangle,
              },
              {
                href: "/dashboard/viewer-auditor/reports",
                title: "Reports Overview",
                desc: "Read-only Inventory Summary & FIFO/WAC valuation comparison.",
                icon: IconFileBar,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-start gap-3 rounded-xl border border-[#e5eae5] bg-[#fbfcfa] p-3.5 transition hover:border-[#174d3b]/40 dark:border-[#24352e] dark:bg-[#192621]"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#edf5ef] text-[#174d3b] dark:bg-[#173329] dark:text-[#5cb88a]">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#697870] dark:text-[#91a59b]">
                      {item.desc}
                    </p>
                  </div>
                  <IconArrowRight className="mt-1 size-4 shrink-0 text-[#78867f]" />
                </Link>
              );
            })}
          </div>
        </PanelCard>
      </section>
    </div>
  );
}
