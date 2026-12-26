"use client";

import React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Inbox,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

interface PageHeaderProps {
  title: string;
  description?: string;
  badge?: string;
  backHref?: string;
  backLabel?: string;
  actions?: React.ReactNode;
}

export function PageHeader({
  title,
  description,
  badge,
  backHref,
  backLabel = "Back",
  actions,
}: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        {backHref ? (
          <Link
            href={backHref}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#3C2A21] transition-colors hover:text-[#1A120B] dark:text-[#D5CEA3] dark:hover:text-[#F8F5ED]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {backLabel}
          </Link>
        ) : null}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-semibold tracking-tight text-[#1A120B] dark:text-[#F8F5ED] sm:text-2xl">
            {title}
          </h1>
          {badge ? (
            <span className="inline-flex items-center rounded-full border border-[#D5CEA3] bg-[#FAF8F2] px-2.5 py-0.5 text-xs font-medium text-[#3C2A21] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#D5CEA3]">
              {badge}
            </span>
          ) : null}
        </div>
        {description ? (
          <p className="mt-1 text-sm text-[#6E5D53] dark:text-[#BDB5AA]">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

type BadgeVariant =
  | "active"
  | "suspended"
  | "trial"
  | "expired"
  | "cancelled"
  | "disabled"
  | "inactive"
  | "success"
  | "warning"
  | "info"
  | "free"
  | "basic"
  | "pro"
  | "enterprise";

const BADGE_STYLES: Record<BadgeVariant, string> = {
  active:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300",
  success:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300",
  trial:
    "border-[#D5CEA3] bg-[#EFEBD6] text-[#3C2A21] dark:border-[#69533F] dark:bg-[#33261E] dark:text-[#D5CEA3]",
  info:
    "border-[#D5CEA3] bg-[#EFEBD6] text-[#3C2A21] dark:border-[#69533F] dark:bg-[#33261E] dark:text-[#D5CEA3]",
  suspended:
    "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300",
  expired:
    "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300",
  warning:
    "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300",
  cancelled:
    "border-stone-300 bg-stone-100 text-stone-700 dark:border-stone-700 dark:bg-stone-800/60 dark:text-stone-300",
  disabled:
    "border-stone-300 bg-stone-100 text-stone-600 dark:border-stone-700 dark:bg-stone-800/60 dark:text-stone-300",
  inactive:
    "border-stone-300 bg-stone-100 text-stone-600 dark:border-stone-700 dark:bg-stone-800/60 dark:text-stone-300",
  free:
    "border-stone-300 bg-stone-100 text-stone-700 dark:border-stone-700 dark:bg-stone-800/60 dark:text-stone-300",
  basic:
    "border-amber-200/80 bg-[#F4EFE0] text-[#5C4B42] dark:border-[#69533F] dark:bg-[#33261E] dark:text-[#D5CEA3]",
  pro:
    "border-[#3C2A21]/25 bg-[#D5CEA3]/45 text-[#1A120B] dark:border-[#D5CEA3]/40 dark:bg-[#3C2A21] dark:text-[#E5E5CB]",
  enterprise:
    "border-[#1A120B] bg-[#3C2A21] text-[#FAF8F2] dark:border-[#D5CEA3] dark:bg-[#D5CEA3] dark:text-[#1A120B]",
};

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const key = status.toLowerCase() as BadgeVariant;
  const style =
    BADGE_STYLES[key] ??
    "border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#3C2A21] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#D5CEA3]";
  const display =
    label ?? status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${style}`}
    >
      {display}
    </span>
  );
}

interface KpiCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  subtitle?: string;
  delta?: string;
  trend?: "up" | "down" | "neutral";
}

export function KpiCard({
  title,
  value,
  icon: Icon,
  subtitle,
  delta,
  trend = "neutral",
}: KpiCardProps) {
  return (
    <div className="sp-kpi-card group rounded-2xl border border-[#D5CEA3]/75 bg-gradient-to-b from-white to-[#FAF8F2] p-4 dark:border-[#4A382C] dark:from-[#2B2019] dark:to-[#241A14]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-[#6E5D53] dark:text-[#BDB5AA]">
            {title}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-[#1A120B] dark:text-[#F8F5ED]">
            {value}
          </p>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D5CEA3]/60 bg-[#E5E5CB]/70 text-[#3C2A21] transition-transform duration-200 group-hover:scale-105 group-hover:bg-[#D5CEA3]/70 dark:border-[#4A382C] dark:bg-[#3C2A21] dark:text-[#D5CEA3]">
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {(delta || subtitle) && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {delta ? (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium ${
                trend === "up"
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : trend === "down"
                    ? "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                    : "bg-[#EFEBD6] text-[#5C4B42] dark:bg-[#33261E] dark:text-[#D5CEA3]"
              }`}
            >
              {trend === "up" ? (
                <TrendingUp className="h-3 w-3" />
              ) : trend === "down" ? (
                <TrendingDown className="h-3 w-3" />
              ) : null}
              {delta}
            </span>
          ) : null}
          {subtitle ? (
            <span className="text-[#6E5D53] dark:text-[#BDB5AA]">{subtitle}</span>
          ) : null}
        </div>
      )}
    </div>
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
  const percentage =
    limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const barColor =
    percentage >= 90
      ? "bg-rose-600"
      : percentage >= 75
        ? "bg-amber-600"
        : "bg-[#3C2A21] dark:bg-[#D5CEA3]";

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="font-medium text-[#1A120B] dark:text-[#F8F5ED]">
          {label}
        </span>
        <span className="text-[#6E5D53] dark:text-[#BDB5AA]">
          {formatNumber(used)}
          {unit} / {formatNumber(limit)}
          {unit} ({percentage}%)
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5E5CB] dark:bg-[#33261E]">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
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
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D5CEA3] bg-[#FAF8F2] px-6 py-12 text-center dark:border-[#4A382C] dark:bg-[#241A14]">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E5E5CB] text-[#3C2A21] dark:bg-[#3C2A21] dark:text-[#D5CEA3]">
        <Inbox className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
        {title}
      </h3>
      <p className="mt-1 max-w-sm text-xs text-[#6E5D53] dark:text-[#BDB5AA]">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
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
    <div className="flex flex-col items-center justify-between gap-3 border-t border-[#D5CEA3]/60 px-4 py-3 text-xs text-[#6E5D53] dark:border-[#4A382C] dark:text-[#BDB5AA] sm:flex-row">
      <span>
        Showing <strong className="text-[#1A120B] dark:text-[#F8F5ED]">{start}</strong>–
        <strong className="text-[#1A120B] dark:text-[#F8F5ED]">{end}</strong> of{" "}
        <strong className="text-[#1A120B] dark:text-[#F8F5ED]">{totalItems}</strong>{" "}
        results
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#D5CEA3] bg-white px-2.5 py-1.5 font-medium text-[#1A120B] transition-colors hover:bg-[#EFEBD6] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#E5E5CB] dark:hover:bg-[#33261E]"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>
        <span className="px-2 font-medium text-[#1A120B] dark:text-[#F8F5ED]">
          Page {currentPage} of {Math.max(1, totalPages)}
        </span>
        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#D5CEA3] bg-white px-2.5 py-1.5 font-medium text-[#1A120B] transition-colors hover:bg-[#EFEBD6] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#E5E5CB] dark:hover:bg-[#33261E]"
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120B]/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#D5CEA3] bg-[#FAF8F2] p-6 shadow-xl dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="flex items-start justify-between gap-3">
          <h2
            id="confirm-dialog-title"
            className="text-base font-semibold text-[#1A120B] dark:text-[#F8F5ED]"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-[#6E5D53] hover:bg-[#E5E5CB] hover:text-[#1A120B] dark:text-[#BDB5AA] dark:hover:bg-[#33261E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-sm text-[#6E5D53] dark:text-[#BDB5AA]">
          {description}
        </p>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#D5CEA3] bg-white px-4 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#EFEBD6] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#E5E5CB]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={`rounded-lg px-4 py-2 text-xs font-medium text-white transition-colors ${
              confirmTone === "danger"
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-[#3C2A21] hover:bg-[#1A120B] dark:bg-[#D5CEA3] dark:text-[#1A120B] dark:hover:bg-[#E5E5CB]"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
