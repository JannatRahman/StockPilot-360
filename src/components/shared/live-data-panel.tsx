"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { apiRequest } from "@/lib/api-client";

const LIVE_API_DATA_CHANGED_EVENT = "stockpilot:live-api-data-changed";

export function invalidateLiveApiQueries(organizationId: string) {
  if (typeof window === "undefined" || !organizationId) return;
  window.dispatchEvent(
    new CustomEvent(LIVE_API_DATA_CHANGED_EVENT, { detail: { organizationId } }),
  );
}

export function useLiveApiQuery<T>(url: string | null) {
  const [result, setResult] = useState<{ url: string; data: T | null; error: string | null } | null>(null);
  const [loadingUrl, setLoadingUrl] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const refetch = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!url) {
      return;
    }
    const requestUrl = url;

    const controller = new AbortController();
    const refreshForOrganization = (event: Event) => {
      const changedOrganizationId = (event as CustomEvent<{ organizationId?: string }>).detail
        ?.organizationId;
      if (!changedOrganizationId) return;

      const queryOrganizationId = new URL(requestUrl, window.location.origin).searchParams.get(
        "organizationId",
      );
      if (queryOrganizationId === changedOrganizationId) {
        setTick((current) => current + 1);
      }
    };
    window.addEventListener(LIVE_API_DATA_CHANGED_EVENT, refreshForOrganization);

    async function run() {
      setLoadingUrl(requestUrl);
      setResult({ url: requestUrl, data: null, error: null });
      try {
        const requestOrganizationId = new URL(requestUrl, window.location.origin).searchParams.get("organizationId");
        const json = await apiRequest<T>(requestUrl, {
          signal: controller.signal,
          headers: requestOrganizationId ? { "x-organization-id": requestOrganizationId } : undefined,
        });
        if (!controller.signal.aborted) {
          setResult({ url: requestUrl, data: json, error: null });
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setResult({ url: requestUrl, data: null, error: err instanceof Error ? err.message : "Unable to load live data." });
      } finally {
        if (!controller.signal.aborted) {
          setLoadingUrl((current) => current === requestUrl ? null : current);
        }
      }
    }

    void run();
    return () => {
      controller.abort();
      window.removeEventListener(LIVE_API_DATA_CHANGED_EVENT, refreshForOrganization);
    };
  }, [url, tick]);

  return {
    data: url && result?.url === url ? result.data : null,
    loading: Boolean(url && loadingUrl === url),
    error: url && result?.url === url ? result.error : null,
    refetch,
  };
}

export function LiveDataStatusStrip({
  label,
  loading,
  error,
  organizationName,
  empty,
  onRefresh,
  emptyMessage,
}: {
  label: string;
  loading: boolean;
  error: string | null;
  organizationName?: string | null;
  empty?: boolean;
  onRefresh?: () => void;
  emptyMessage?: string;
}) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-[#D5CEA3]/75 bg-[#FAF8F2] px-3.5 py-2 text-xs text-[#6B5A48] dark:border-[#4A382C] dark:bg-[#241A14] dark:text-[#D5CEA3]">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        <span>Loading live {label}…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1 rounded-md border border-amber-400 px-2 py-0.5 text-[11px] font-medium hover:bg-amber-100 dark:border-amber-700 dark:hover:bg-amber-900/40"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        )}
      </div>
    );
  }

  if (empty) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D5CEA3]/75 bg-[#FAF8F2] px-3.5 py-2 text-xs text-[#6B5A48] dark:border-[#4A382C] dark:bg-[#241A14] dark:text-[#D5CEA3]">
        <span>{emptyMessage ?? `No live ${label} records found yet for this organization.`}</span>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1 rounded-md border border-[#D5CEA3] px-2 py-0.5 text-[11px] font-medium hover:bg-white dark:border-[#4A382C]"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300/70 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-emerald-200">
      <div className="flex items-center gap-2">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>
          Live PostgreSQL {label}
          {organizationName ? ` · ${organizationName}` : ""}
        </span>
      </div>
      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1 rounded-md border border-emerald-300 px-2 py-0.5 text-[11px] font-medium hover:bg-emerald-100/70 dark:border-emerald-800"
        >
          <RefreshCw className="h-3 w-3" />
          Sync
        </button>
      )}
    </div>
  );
}
