"use client";

import React from "react";
import {
  ConfirmDialog as BaseConfirmDialog,
  PaginationControls as BasePaginationControls,
  formatCurrency,
  formatDate,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import {
  CountUpNumber,
  EmptyState as V22EmptyState,
  HeroBanner,
  KpiStatCard,
  MotionCard,
  SegmentedProgressBar,
} from "@/components/shared/dashboard";

export { formatCurrency, formatDate, formatNumber };
export const ConfirmDialog = BaseConfirmDialog;
export const PaginationControls = BasePaginationControls;

export function PageHeader({
  title,
  description,
  badge,
  actions,
}: {
  title: string;
  description?: string;
  badge?: string;
  actions?: React.ReactNode;
}) {
  return (
    <HeroBanner
      eyebrow={badge ?? "Organization Owner"}
      title={title}
      subtitle={description}
      actions={actions}
    />
  );
}

export function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  tint = false,
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  trend?: string;
  tint?: boolean;
}) {
  const renderedValue =
    typeof value === "number" ? <CountUpNumber value={value} /> : value;

  return (
    <KpiStatCard
      label={title}
      value={renderedValue}
      hint={subtitle}
      trend={trend}
      icon={<Icon className="h-5 w-5" />}
      tint={tint}
    />
  );
}

export function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <MotionCard className="p-5">
      <div className="mb-3">
        <h2 className="text-sm font-semibold text-[var(--foreground)]">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-0.5 text-xs text-[var(--sp-text-muted)]">
            {subtitle}
          </p>
        ) : null}
      </div>
      <div className="h-60 w-full">{children}</div>
    </MotionCard>
  );
}

export function UsageProgressBar({
  label,
  used,
  limit,
  unit = "",
}: {
  label: string;
  used: number;
  limit: number;
  unit?: string;
}) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[var(--foreground)]">{label}</span>
        <span className="sp-tabular-nums text-[var(--sp-text-muted)]">
          {formatNumber(used)}
          {unit} / {formatNumber(limit)}
          {unit} ({pct}%)
        </span>
      </div>
      <SegmentedProgressBar percent={pct} segments={24} />
    </div>
  );
}

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const normalized = status.toLowerCase();
  const tone =
    normalized === "active" ||
    normalized === "approved" ||
    normalized === "paid" ||
    normalized === "succeeded" ||
    normalized === "completed"
      ? "bg-[#E6F4EE] text-[#14533C] dark:bg-[#10382C] dark:text-[#6EE7B7]"
      : normalized === "pending" ||
          normalized === "trialing" ||
          normalized === "past_due" ||
          normalized === "warning"
        ? "bg-[#FDF0EA] text-[#B54B22] dark:bg-[#3B1E14] dark:text-[#F6AD8F]"
        : normalized === "suspended" ||
            normalized === "rejected" ||
            normalized === "canceled" ||
            normalized === "cancelled" ||
            normalized === "failed"
          ? "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
          : "bg-[var(--sp-surface-muted)] text-[var(--sp-text-muted)]";

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${tone}`}
    >
      {label ?? status.replace(/_/g, " ")}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <V22EmptyState
      title={title}
      description={description}
      action={action}
    />
  );
}
