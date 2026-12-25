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
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#3F72AF] transition-colors hover:text-[#112D4E]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {backLabel}
          </Link>
        ) : null}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-semibold tracking-tight text-[#112D4E] sm:text-2xl">
            {title}
          </h1>
          {badge ? (
            <span className="inline-flex items-center rounded-full border border-[#DBE2EF] bg-white px-2.5 py-0.5 text-xs font-medium text-[#112D4E]">
              {badge}
            </span>
          ) : null}
        </div>
        {description ? (
          <p className="mt-1 text-sm text-slate-600">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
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
  active: "border-emerald-200 bg-emerald-50 text-emerald-700",
  success: "border-emerald-200 bg-emerald-50 text-emerald-700",
  trial: "border-[#8DB7EB]/60 bg-[#DBE2EF]/50 text-[#112D4E]",
  info: "border-[#8DB7EB]/60 bg-[#DBE2EF]/50 text-[#112D4E]",
  suspended: "border-rose-200 bg-rose-50 text-rose-700",
  expired: "border-amber-200 bg-amber-50 text-amber-800",
  warning: "border-amber-200 bg-amber-50 text-amber-800",
  cancelled: "border-slate-200 bg-slate-100 text-slate-700",
  disabled: "border-slate-200 bg-slate-100 text-slate-600",
  inactive: "border-slate-200 bg-slate-100 text-slate-600",
  free: "border-slate-200 bg-slate-100 text-slate-700",
  basic: "border-sky-200 bg-sky-50 text-sky-700",
  pro: "border-[#3F72AF]/30 bg-[#DBE2EF]/70 text-[#112D4E]",
  enterprise: "border-[#112D4E]/20 bg-[#112D4E] text-white",
};

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const key = status.toLowerCase() as BadgeVariant;
  const style = BADGE_STYLES[key] ?? "border-slate-200 bg-slate-100 text-slate-700";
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
    <div className="rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs transition-shadow hover:shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium uppercase tracking-wider text-slate-500">
            {title}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-[#112D4E]">
            {value}
          </p>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#DBE2EF]/60 text-[#3F72AF]">
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {(delta || subtitle) && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {delta ? (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium ${
                trend === "up"
                  ? "bg-emerald-50 text-emerald-700"
                  : trend === "down"
                  ? "bg-rose-50 text-rose-700"
                  : "bg-slate-100 text-slate-600"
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
          {subtitle ? <span className="text-slate-500">{subtitle}</span> : null}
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
  const percentage = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const barColor =
    percentage >= 90
      ? "bg-rose-500"
      : percentage >= 75
      ? "bg-amber-500"
      : "bg-[#3F72AF]";

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="font-medium text-[#112D4E]">{label}</span>
        <span className="text-slate-600">
          {formatNumber(used)}
          {unit} / {formatNumber(limit)}
          {unit} ({percentage}%)
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#DBE2EF]/70">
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
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#DBE2EF] bg-white px-6 py-12 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#DBE2EF]/60 text-[#3F72AF]">
        <Inbox className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-[#112D4E]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-slate-500">{description}</p>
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
    <div className="flex flex-col items-center justify-between gap-3 border-t border-[#DBE2EF] px-4 py-3 text-xs text-slate-600 sm:flex-row">
      <span>
        Showing <strong className="text-[#112D4E]">{start}</strong>–
        <strong className="text-[#112D4E]">{end}</strong> of{" "}
        <strong className="text-[#112D4E]">{totalItems}</strong> results
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#DBE2EF] bg-white px-2.5 py-1.5 font-medium text-[#112D4E] transition-colors hover:bg-[#F8FAFD] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>
        <span className="px-2 font-medium text-[#112D4E]">
          Page {currentPage} of {Math.max(1, totalPages)}
        </span>
        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#DBE2EF] bg-white px-2.5 py-1.5 font-medium text-[#112D4E] transition-colors hover:bg-[#F8FAFD] disabled:cursor-not-allowed disabled:opacity-40"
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#DBE2EF] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <h2
            id="confirm-dialog-title"
            className="text-base font-semibold text-[#112D4E]"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-sm text-slate-600">{description}</p>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#DBE2EF] bg-white px-4 py-2 text-xs font-medium text-[#112D4E] hover:bg-[#F8FAFD]"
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
                : "bg-[#112D4E] hover:bg-[#3F72AF]"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
