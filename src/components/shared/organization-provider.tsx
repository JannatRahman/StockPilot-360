"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import {
  OrganizationContext,
  type ActiveOrganizationSummary,
  type OrganizationContextStatus,
  useOrganization,
} from "@/hooks/use-organization";

const SELECTED_ORGANIZATION_KEY = "stockpilot-selected-organization";

interface OrganizationsApiResponse {
  user: { id: string; email: string; name: string | null };
  items: ActiveOrganizationSummary[];
  total: number;
}

export function resolveOrganizationSelection(
  organizations: ActiveOrganizationSummary[],
  currentId: string | null,
  storedId: string | null,
): string | null {
  if (organizations.length === 0) return null;

  if (currentId && organizations.some((item) => item.organizationId === currentId)) {
    return currentId;
  }

  if (storedId && organizations.some((item) => item.organizationId === storedId)) {
    return storedId;
  }

  return organizations[0].organizationId;
}

export function OrganizationProvider({ children }: { children: ReactNode }) {
  const [organizations, setOrganizations] = useState<ActiveOrganizationSummary[]>([]);
  const [organizationId, setOrganizationIdState] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<OrganizationContextStatus>("loading");
  const [refreshTick, setRefreshTick] = useState(0);
  const organizationsRef = useRef(organizations);
  const selectedIdRef = useRef(organizationId);

  const refetch = useCallback(() => setRefreshTick((tick) => tick + 1), []);

  const setOrganizationId = useCallback<Dispatch<SetStateAction<string | null>>>(
    (nextValue) => {
      const requestedId =
        typeof nextValue === "function" ? nextValue(selectedIdRef.current) : nextValue;

      if (
        requestedId !== null &&
        !organizationsRef.current.some((item) => item.organizationId === requestedId)
      ) {
        return;
      }

      selectedIdRef.current = requestedId;
      setOrganizationIdState(requestedId);
      try {
        if (requestedId) {
          window.localStorage.setItem(SELECTED_ORGANIZATION_KEY, requestedId);
        } else {
          window.localStorage.removeItem(SELECTED_ORGANIZATION_KEY);
        }
      } catch {
        // The in-memory selection still works when browser storage is unavailable.
      }
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();

    async function loadOrganizations() {
      setLoading(true);
      setError(null);
      setStatus("loading");

      try {
        const response = await fetch("/api/v1/organizations", {
          credentials: "include",
          signal: controller.signal,
          cache: "no-store",
        });

        if (response.status === 401) {
          organizationsRef.current = [];
          selectedIdRef.current = null;
          setOrganizations([]);
          setOrganizationIdState(null);
          setUserEmail(null);
          setStatus("unauthenticated");
          setError("Sign in to load your organizations.");
          return;
        }

        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as
            | { error?: string }
            | null;
          throw new Error(payload?.error || `Failed to load organizations (${response.status})`);
        }

        const data = (await response.json()) as OrganizationsApiResponse;
        if (controller.signal.aborted) return;
        if (!Array.isArray(data.items)) {
          throw new Error("The organization response was not in the expected format.");
        }

        organizationsRef.current = data.items;
        setOrganizations(data.items);
        setUserEmail(data.user?.email ?? null);

        let storedId: string | null = null;
        try {
          storedId = window.localStorage.getItem(SELECTED_ORGANIZATION_KEY);
        } catch {
          // The active membership list remains sufficient to choose a default.
        }

        const nextId = resolveOrganizationSelection(
          data.items,
          selectedIdRef.current,
          storedId,
        );
        selectedIdRef.current = nextId;
        setOrganizationIdState(nextId);

        if (nextId) {
          try {
            window.localStorage.setItem(SELECTED_ORGANIZATION_KEY, nextId);
          } catch {
            // Keep the selection in memory if browser storage is unavailable.
          }
          setStatus("ready");
        } else {
          setStatus("empty");
          try {
            window.localStorage.removeItem(SELECTED_ORGANIZATION_KEY);
          } catch {
            // No storage cleanup is required for the in-memory empty state.
          }
        }
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Failed to load organization context.",
        );
        setStatus("error");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadOrganizations();
    return () => controller.abort();
  }, [refreshTick]);

  const organization =
    organizations.find((item) => item.organizationId === organizationId) ?? null;

  const contextValue = useMemo(
    () => ({
      organizations,
      organizationId,
      organization,
      userEmail,
      setOrganizationId,
      loading,
      error,
      status,
      refetch,
    }),
    [
      organizations,
      organizationId,
      organization,
      userEmail,
      setOrganizationId,
      loading,
      error,
      status,
      refetch,
    ],
  );

  return (
    <OrganizationContext.Provider value={contextValue}>
      {children}
    </OrganizationContext.Provider>
  );
}

export function OrganizationSelector({
  variant = "default",
}: {
  variant?: "default" | "finance";
}) {
  const {
    organizations,
    organizationId,
    setOrganizationId,
    loading,
    error,
    status,
  } = useOrganization();
  const selectId = useId();
  const finance = variant === "finance";

  const shellClass = finance
    ? "border-[#e5eae5] bg-white dark:border-[#24352e] dark:bg-[#141f1b]"
    : "border-[#D5CEA3]/70 bg-white dark:border-[#4A382C] dark:bg-[#2B2019]";
  const textClass = finance
    ? "text-[#34453d] dark:text-[#d5e2db]"
    : "text-[#6E5D53] dark:text-[#BDB5AA]";

  return (
    <div className={`rounded-xl border px-3 py-2 ${shellClass}`}>
      <label
        htmlFor={selectId}
        className={`mb-1 block text-[10px] font-semibold uppercase tracking-wide ${textClass}`}
      >
        Active organization
      </label>
      <select
        id={selectId}
        aria-label="Active organization"
        value={organizationId ?? ""}
        disabled={(loading && organizations.length === 0) || organizations.length < 2}
        onChange={(event) => setOrganizationId(event.target.value || null)}
        className={`w-full min-w-0 bg-transparent text-xs font-semibold outline-none disabled:cursor-default ${textClass}`}
      >
        {organizations.length === 0 ? (
          <option value="">
            {loading
              ? "Loading organizations…"
              : status === "empty"
                ? "No active organizations"
                : "Organizations unavailable"}
          </option>
        ) : null}
        {organizations.map((item) => (
          <option key={item.organizationId} value={item.organizationId}>
            {item.name}
          </option>
        ))}
      </select>
      {error ? (
        <p role="status" className="mt-1 text-[10px] text-amber-700 dark:text-amber-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}
