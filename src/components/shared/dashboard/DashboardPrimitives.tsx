"use client";

import React, { useEffect, useState } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { AlertTriangle, Inbox, RefreshCw } from "lucide-react";

/**
 * V22 reference easing curve: smooth deceleration without overshoot.
 */
export const V22_EASE = [0.22, 1, 0.36, 1] as const;

export const V22_SPRING = {
  type: "spring" as const,
  stiffness: 380,
  damping: 32,
};

export const v22StaggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.02,
    },
  },
};

export const v22CardItem: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.34,
      ease: V22_EASE,
    },
  },
};

/**
 * Smooth page-level entrance matching the V22 view transition.
 */
export function PageTransition({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: V22_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Staggered grid/list container for dashboard cards.
 */
export function StaggerSection({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      variants={v22StaggerContainer}
      initial={prefersReducedMotion ? "visible" : "hidden"}
      animate="visible"
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * V22 surface card with staggered entrance and subtle hover lift.
 */
export function MotionCard({
  children,
  className = "",
  interactive = true,
  tint = false,
}: {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
  tint?: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      variants={v22CardItem}
      whileHover={
        interactive && !prefersReducedMotion ? { y: -4 } : undefined
      }
      whileTap={
        interactive && !prefersReducedMotion ? { scale: 0.99 } : undefined
      }
      transition={{ duration: 0.2, ease: V22_EASE }}
      className={`rounded-2xl border border-[var(--sp-border)] ${
        tint
          ? "bg-[var(--sp-accent-soft)]"
          : "bg-[var(--sp-surface)]"
      } shadow-[var(--sp-shadow-card)] transition-shadow duration-200 ${
        interactive ? "hover:shadow-[var(--sp-shadow-card-hover)]" : ""
      } ${className}`}
    >
      {children}
    </motion.div>
  );
}

/**
 * Smooth count-up numeric display for KPIs (`tabular-nums`), respecting reduced motion.
 */
export function CountUpNumber({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  durationMs = 550,
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion) {
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(value * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, prefersReducedMotion]);

  const shown = prefersReducedMotion ? value : display;
  const formatted = shown.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span className="sp-tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * Dark pine gradient welcome banner inspired by the V22 hero block.
 */
export function HeroBanner({
  eyebrow,
  title,
  accentWord,
  subtitle,
  actions,
  meta,
}: {
  eyebrow?: string;
  title: string;
  accentWord?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.section
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: V22_EASE }}
      className="relative overflow-hidden rounded-2xl border border-[#174237] bg-gradient-to-br from-[#0B221E] via-[#0F2F28] to-[#154438] p-6 text-[#ECFDF5] shadow-md"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#10B981]/15 blur-2xl"
      />
      <div className="relative flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div className="min-w-0 space-y-1.5">
          {eyebrow ? (
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6EE7B7]">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
            {title}{" "}
            {accentWord ? (
              <span className="font-serif italic font-normal text-[#A7F3D0]">
                {accentWord}
              </span>
            ) : null}
          </h1>
          {subtitle ? (
            <p className="max-w-2xl text-sm text-[#CBE7DC]">{subtitle}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {meta}
          {actions}
        </div>
      </div>
    </motion.section>
  );
}

/**
 * V22 KPI statistics card with hover elevation, icon badge, and optional trend pill.
 */
export function KpiStatCard({
  label,
  value,
  hint,
  trend,
  trendTone = "positive",
  icon,
  tint = false,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  trend?: string;
  trendTone?: "positive" | "warning" | "neutral";
  icon?: React.ReactNode;
  tint?: boolean;
}) {
  const trendClasses =
    trendTone === "positive"
      ? "bg-[#E6F4EE] text-[#14533C] dark:bg-[#10382C] dark:text-[#6EE7B7]"
      : trendTone === "warning"
        ? "bg-[#FDF0EA] text-[#B54B22] dark:bg-[#3B1E14] dark:text-[#F6AD8F]"
        : "bg-[var(--sp-surface-muted)] text-[var(--sp-text-muted)]";

  return (
    <MotionCard tint={tint} className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--sp-text-muted)]">
            {label}
          </p>
          <div className="sp-tabular-nums mt-2 text-2xl font-bold tracking-tight text-[var(--foreground)]">
            {value}
          </div>
        </div>
        {icon ? (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--sp-accent-soft)] text-[var(--sp-primary)]">
            {icon}
          </div>
        ) : null}
      </div>

      {hint || trend ? (
        <div className="mt-3 flex items-center justify-between gap-2 text-xs">
          {hint ? (
            <span className="truncate text-[var(--sp-text-muted)]">{hint}</span>
          ) : (
            <span />
          )}
          {trend ? (
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${trendClasses}`}
            >
              {trend}
            </span>
          ) : null}
        </div>
      ) : null}
    </MotionCard>
  );
}

/**
 * V22 vertical capsule bar chart with animated bar growth and peak highlight.
 */
export interface CapsuleBarDatum {
  label: string;
  value: number;
  highlight?: boolean;
}

export function CapsuleBarChart({
  data,
  heightClass = "h-36",
}: {
  data: CapsuleBarDatum[];
  heightClass?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const max = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className={`flex items-end justify-between gap-2 pt-4 ${heightClass}`}>
      {data.map((item, idx) => {
        const pct = Math.max(10, Math.round((item.value / max) * 100));
        return (
          <div
            key={item.label}
            className="flex h-full flex-1 flex-col items-center justify-end gap-2"
          >
            <div className="relative flex w-full max-w-[26px] flex-1 items-end rounded-full bg-[var(--sp-surface-muted)] p-0.5">
              <motion.div
                initial={prefersReducedMotion ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{
                  duration: 0.45,
                  delay: prefersReducedMotion ? 0 : idx * 0.04,
                  ease: V22_EASE,
                }}
                style={{
                  height: `${pct}%`,
                  transformOrigin: "bottom",
                }}
                title={`${item.label}: ${item.value.toLocaleString()}`}
                className={`w-full rounded-full transition-colors ${
                  item.highlight
                    ? "bg-[#14533C] dark:bg-[#34D399]"
                    : "bg-[#F3B391] dark:bg-[#E87A4A]/80"
                }`}
              />
            </div>
            <span className="text-[11px] font-medium text-[var(--sp-text-muted)]">
              {item.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Segmented horizontal progress ticks matching the V22 Statistics card.
 */
export function SegmentedProgressBar({
  percent,
  segments = 24,
}: {
  percent: number;
  segments?: number;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const activeSegments = Math.round((clamped / 100) * segments);

  return (
    <div
      className="flex items-center gap-1"
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {Array.from({ length: segments }).map((_, index) => (
        <span
          key={index}
          className={`h-3 flex-1 rounded-full transition-colors duration-200 ${
            index < activeSegments
              ? "bg-[#14533C] dark:bg-[#34D399]"
              : "bg-[var(--sp-surface-muted)]"
          }`}
        />
      ))}
    </div>
  );
}

/**
 * Consistent rounded table wrapper for dashboard data tables.
 */
export function DashboardTableCard({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <MotionCard interactive={false} className="overflow-hidden">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--sp-border)] px-5 py-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-sm font-semibold text-[var(--foreground)]">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-[var(--sp-text-muted)]">
              {subtitle}
            </p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      <div className="overflow-x-auto">{children}</div>
    </MotionCard>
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
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--sp-border)] bg-[var(--sp-surface)] px-6 py-12 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--sp-accent-soft)] text-[var(--sp-primary)]">
        <Inbox className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-[var(--foreground)]">
        {title}
      </h3>
      <p className="mt-1 max-w-sm text-xs text-[var(--sp-text-muted)]">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function LoadingState({ rows = 4 }: { rows?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading dashboard content"
      className="space-y-3 rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5"
    >
      <div className="h-5 w-44 animate-pulse rounded-lg bg-[var(--sp-surface-muted)]" />
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-10 w-full animate-pulse rounded-xl bg-[var(--sp-surface-muted)]"
        />
      ))}
    </div>
  );
}

export function ErrorState({
  title = "Unable to load data",
  description = "Please check your connection or try again.",
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border border-[#F3B391] bg-[#FDF6F2] px-6 py-10 text-center dark:border-[#6B331E] dark:bg-[#2A160F]"
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FBE5D9] text-[#B54B22] dark:bg-[#492214] dark:text-[#F6AD8F]">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-[var(--foreground)]">
        {title}
      </h3>
      <p className="mt-1 max-w-sm text-xs text-[var(--sp-text-muted)]">
        {description}
      </p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#14533C] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0F3F2E]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      ) : null}
    </div>
  );
}
