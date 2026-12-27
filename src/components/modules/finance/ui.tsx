"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { IconSearch } from "./icons";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 border-b border-[#e5eae5] pb-5 dark:border-[#24352e] sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#438263] dark:text-[#5cb88a]">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#17231f] dark:text-[#e8f0ec] sm:text-3xl">
          {title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-[#5a6962] dark:text-[#9db0a7]">
          {description}
        </p>
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
      ) : null}
    </header>
  );
}

export function KpiCard({
  label,
  value,
  sublabel,
  tone = "neutral",
  icon,
}: {
  label: string;
  value: string;
  sublabel?: string;
  tone?: "neutral" | "primary" | "positive" | "warning" | "danger";
  icon?: ReactNode;
}) {
  const toneClasses: Record<NonNullable<typeof tone>, string> = {
    neutral: "text-[#5a6962] dark:text-[#9db0a7]",
    primary: "text-[#174d3b] dark:text-[#5cb88a]",
    positive: "text-[#1f7a4d] dark:text-[#62c794]",
    warning: "text-[#a16207] dark:text-[#f0c064]",
    danger: "text-[#b42318] dark:text-[#f48b84]",
  };

  return (
    <article className="rounded-2xl border border-[#e5eae5] bg-white p-4 shadow-[0_1px_2px_rgba(23,35,31,0.03)] transition hover:border-[#cfd8d0] dark:border-[#24352e] dark:bg-[#141f1b] dark:hover:border-[#324a40] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">{label}</p>
        {icon ? (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#edf5ef] text-[#174d3b] dark:bg-[#173329] dark:text-[#5cb88a]">
            {icon}
          </span>
        ) : null}
      </div>
      <p className="mt-2.5 text-2xl font-semibold tracking-tight text-[#17231f] tabular-nums dark:text-[#e8f0ec]">
        {value}
      </p>
      {sublabel ? (
        <p className={cn("mt-1.5 text-xs font-medium", toneClasses[tone])}>{sublabel}</p>
      ) : null}
    </article>
  );
}

export type BadgeVariant = "success" | "warning" | "danger" | "info" | "neutral" | "primary";

export function StatusBadge({
  children,
  variant = "neutral",
  className,
}: {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}) {
  const variants: Record<BadgeVariant, string> = {
    success:
      "border-[#cce5d5] bg-[#edf7f0] text-[#175e3c] dark:border-[#224d39] dark:bg-[#153125] dark:text-[#70d19e]",
    warning:
      "border-[#f0dfb8] bg-[#fef9ec] text-[#946209] dark:border-[#523f19] dark:bg-[#2c220e] dark:text-[#f2c46d]",
    danger:
      "border-[#f3cdc9] bg-[#fef1f0] text-[#a6261c] dark:border-[#572622] dark:bg-[#311614] dark:text-[#f5978f]",
    info:
      "border-[#cfe0ee] bg-[#f1f6fb] text-[#225178] dark:border-[#264157] dark:bg-[#142533] dark:text-[#86bce6]",
    primary:
      "border-[#c8ddd2] bg-[#edf5ef] text-[#174d3b] dark:border-[#284d3e] dark:bg-[#173329] dark:text-[#72cfa0]",
    neutral:
      "border-[#e5eae5] bg-[#f2f5f1] text-[#4c5b54] dark:border-[#2c3f37] dark:bg-[#1d2b25] dark:text-[#b2c2ba]",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap",
        variants[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PanelCard({
  title,
  subtitle,
  actions,
  children,
  className,
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-[#e5eae5] bg-white shadow-[0_1px_2px_rgba(23,35,31,0.03)] dark:border-[#24352e] dark:bg-[#141f1b]",
        className,
      )}
    >
      {title || actions ? (
        <div className="flex flex-col gap-3 border-b border-[#edf0ed] px-5 py-4 dark:border-[#1d2c26] sm:flex-row sm:items-center sm:justify-between">
          <div>
            {title ? (
              <h2 className="text-sm font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                {title}
              </h2>
            ) : null}
            {subtitle ? (
              <p className="mt-0.5 text-xs text-[#697870] dark:text-[#91a59b]">{subtitle}</p>
            ) : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  ariaLabel,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <label className={cn("relative block min-w-0", className)}>
      <span className="sr-only">{ariaLabel ?? placeholder}</span>
      <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#78867f] dark:text-[#788c83]" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] py-2 pl-9 pr-3 text-sm text-[#17231f] placeholder:text-[#84918a] focus:border-[#174d3b] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174d3b]/15 dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec] dark:placeholder:text-[#70857b] dark:focus:border-[#5cb88a] dark:focus:bg-[#141f1b]"
      />
    </label>
  );
}

export function FilterSelect({
  value,
  onChange,
  options,
  ariaLabel,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm text-[#17231f] focus:border-[#174d3b] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174d3b]/15 dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec] dark:focus:border-[#5cb88a] dark:focus:bg-[#141f1b]",
        className,
      )}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="grid size-12 place-items-center rounded-2xl border border-[#e5eae5] bg-[#f2f5f1] text-[#438263] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#5cb88a]">
        {icon ?? <IconSearch className="size-5" />}
      </div>
      <h3 className="mt-4 text-sm font-semibold text-[#17231f] dark:text-[#e8f0ec]">
        {title}
      </h3>
      <p className="mt-1 max-w-sm text-xs leading-5 text-[#697870] dark:text-[#91a59b]">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function SkeletonBlock({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-lg bg-[#e8ede8] dark:bg-[#1e2e27]",
        className,
      )}
    />
  );
}

export function TableSkeleton({ rows = 5, columns = 6 }: { rows?: number; columns?: number }) {
  return (
    <div className="space-y-3 p-5" aria-busy="true" aria-label="Loading table data">
      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: columns }).map((_, i) => (
          <SkeletonBlock key={`h-${i}`} className="h-3.5" />
        ))}
      </div>
      <div className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
        {Array.from({ length: rows }).map((_, r) => (
          <div
            key={`r-${r}`}
            className="grid gap-3 py-3"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((_, c) => (
              <SkeletonBlock
                key={`c-${r}-${c}`}
                className={cn("h-4", c === 0 ? "w-4/5" : "w-3/5")}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading Finance Officer dashboard">
      <div className="flex flex-col gap-3 border-b border-[#e5eae5] pb-5 dark:border-[#24352e] sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <SkeletonBlock className="h-3 w-28" />
          <SkeletonBlock className="h-8 w-64" />
          <SkeletonBlock className="h-4 w-96 max-w-full" />
        </div>
        <SkeletonBlock className="h-10 w-36 rounded-xl" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-[#e5eae5] bg-white p-5 dark:border-[#24352e] dark:bg-[#141f1b]"
          >
            <SkeletonBlock className="h-3.5 w-24" />
            <SkeletonBlock className="mt-3 h-7 w-32" />
            <SkeletonBlock className="mt-2 h-3 w-20" />
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-[#e5eae5] bg-white dark:border-[#24352e] dark:bg-[#141f1b]">
        <TableSkeleton rows={6} columns={5} />
      </div>
    </div>
  );
}

export function ComparisonBar({
  label,
  sublabel,
  primaryLabel,
  primaryValue,
  primaryText,
  secondaryLabel,
  secondaryValue,
  secondaryText,
  maxValue,
}: {
  label: string;
  sublabel?: string;
  primaryLabel: string;
  primaryValue: number;
  primaryText: string;
  secondaryLabel: string;
  secondaryValue: number;
  secondaryText: string;
  maxValue: number;
}) {
  const safeMax = maxValue > 0 ? maxValue : 1;
  const primaryPct = Math.min(100, Math.max(2, (primaryValue / safeMax) * 100));
  const secondaryPct = Math.min(100, Math.max(2, (secondaryValue / safeMax) * 100));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-[#17231f] dark:text-[#e8f0ec]">{label}</p>
          {sublabel ? (
            <p className="text-xs text-[#697870] dark:text-[#91a59b]">{sublabel}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
          <span className="font-medium text-[#174d3b] dark:text-[#5cb88a]">
            {primaryLabel}: {primaryText}
          </span>
          <span className="text-[#5a6962] dark:text-[#9db0a7]">
            {secondaryLabel}: {secondaryText}
          </span>
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#edf1ec] dark:bg-[#1d2c26]">
          <div
            className="h-full rounded-full bg-[#174d3b] transition-all duration-300 dark:bg-[#4ca478]"
            style={{ width: `${primaryPct}%` }}
          />
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#edf1ec] dark:bg-[#1d2c26]">
          <div
            className="h-full rounded-full bg-[#8ab59b] transition-all duration-300 dark:bg-[#315d4b]"
            style={{ width: `${secondaryPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
