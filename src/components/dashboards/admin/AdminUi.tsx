"use client";

import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import {
  CountUpNumber,
  EmptyState as DashboardEmptyState,
  HeroBanner,
  KpiStatCard,
  MotionCard,
} from "@/components/shared/dashboard";

export { formatDate, formatNumber } from "@/components/dashboards/super-admin/ui";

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
      eyebrow="Organization Admin"
      title={title}
      subtitle={description}
      actions={actions}
      meta={
        badge ? (
          <span className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-50">
            {badge}
          </span>
        ) : undefined
      }
    />
  );
}

export function KpiCard({
  title,
  value,
  icon: Icon,
  subtitle,
}: {
  title: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  subtitle?: string;
}) {
  return (
    <KpiStatCard
      label={title}
      value={typeof value === "number" ? <CountUpNumber value={value} /> : value}
      hint={subtitle}
      icon={<Icon className="h-5 w-5" />}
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
    <MotionCard interactive={false} className="p-5">
      <div className="mb-4">
        <h2 className="text-sm font-semibold text-[var(--foreground)]">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-1 text-xs text-[var(--sp-text-muted)]">{subtitle}</p>
        ) : null}
      </div>
      <div className="h-64 w-full">{children}</div>
    </MotionCard>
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
    normalized === "success" ||
    normalized === "approved" ||
    normalized === "completed" ||
    normalized === "paid"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
      : normalized === "pending" ||
          normalized === "trial" ||
          normalized === "warning" ||
          normalized === "expired"
        ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300"
        : normalized === "suspended" ||
            normalized === "failed" ||
            normalized === "cancelled" ||
            normalized === "canceled"
          ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
          : "border-[var(--sp-border)] bg-[var(--sp-surface-muted)] text-[var(--sp-text-muted)]";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${tone}`}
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
    <DashboardEmptyState
      title={title}
      description={description}
      action={action}
    />
  );
}

export function PaginationControls({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
}: {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}) {
  const start = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, totalItems);

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--sp-border)] px-4 py-3 text-xs text-[var(--sp-text-muted)] sm:flex-row">
      <span>
        Showing <strong className="text-[var(--foreground)]">{start}</strong>–
        <strong className="text-[var(--foreground)]">{end}</strong> of{" "}
        <strong className="text-[var(--foreground)]">{totalItems}</strong>{" "}
        results
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="inline-flex items-center gap-1 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] px-2.5 py-1.5 font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--sp-surface-muted)] motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>
        <span className="px-2 font-medium text-[var(--foreground)]">
          Page {currentPage} of {Math.max(1, totalPages)}
        </span>
        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="inline-flex items-center gap-1 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] px-2.5 py-1.5 font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--sp-surface-muted)] motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  confirmTone = "primary",
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  confirmTone?: "primary" | "danger";
  onConfirm: () => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#061B17]/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <h2
            id="admin-confirm-dialog-title"
            className="text-base font-semibold text-[var(--foreground)]"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-[var(--sp-text-muted)] transition-colors hover:bg-[var(--sp-surface-muted)] hover:text-[var(--foreground)] motion-reduce:transition-none"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-sm text-[var(--sp-text-muted)]">
          {description}
        </p>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] px-4 py-2 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--sp-surface-muted)] motion-reduce:transition-none"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={`rounded-xl px-4 py-2 text-xs font-semibold text-white transition-colors motion-reduce:transition-none ${
              confirmTone === "danger"
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-[#0B221E] hover:bg-[#14533C]"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
