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
import { ApiError, apiRequest } from "@/lib/api-client";
import {
  OrganizationContext,
  type ActiveOrganizationSummary,
  type OrganizationContextStatus,
  useOrganization,
} from "@/hooks/use-organization";

const SELECTED_ORGANIZATION_KEY = "stockpilot-selected-organization";

export type OrganizationListLoadResult =
  | { status: "ready" | "empty"; organizations: ActiveOrganizationSummary[]; error: null }
  | { status: "unauthenticated" | "error"; organizations: []; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseOrganizationList(value: unknown): ActiveOrganizationSummary[] {
  if (
    !Array.isArray(value) ||
    !value.every(
      (item) =>
        isRecord(item) &&
        typeof item.membershipId === "string" &&
        typeof item.organizationId === "string" &&
        typeof item.name === "string" &&
        typeof item.slug === "string" &&
        typeof item.status === "string" &&
        (typeof item.baseCurrencyCode === "string" || item.baseCurrencyCode === null) &&
        typeof item.timezone === "string" &&
        typeof item.defaultLandedCostMethod === "string" &&
        Array.isArray(item.roleKeys) &&
        item.roleKeys.every((key) => typeof key === "string") &&
        Array.isArray(item.permissions) &&
        item.permissions.every((permission) => typeof permission === "string"),
    )
  ) {
    throw new Error("The organization response was not in the expected format.");
  }
  return value as ActiveOrganizationSummary[];
}

export async function loadOrganizationList(
  signal?: AbortSignal,
): Promise<OrganizationListLoadResult> {
  try {
    const response = await apiRequest<unknown>("/api/v1/organizations", {
      signal,
      cache: "no-store",
    });
    const organizations = parseOrganizationList(response);
    return {
      status: organizations.length > 0 ? "ready" : "empty",
      organizations,
      error: null,
    };
  } catch (loadError) {
    if (loadError instanceof ApiError && loadError.status === 401) {
      return {
        status: "unauthenticated",
        organizations: [],
        error: "Sign in to load your organizations.",
      };
    }
    return {
      status: "error",
      organizations: [],
      error:
        loadError instanceof Error
          ? loadError.message
          : "Failed to load organization context.",
    };
  }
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
        const result = await loadOrganizationList(controller.signal);
        if (controller.signal.aborted) return;

        if (result.status === "unauthenticated") {
          organizationsRef.current = [];
          selectedIdRef.current = null;
          setOrganizations([]);
          setOrganizationIdState(null);
          setUserEmail(null);
          setStatus("unauthenticated");
          setError(result.error);
          return;
        }

        if (result.status === "error") {
          organizationsRef.current = [];
          selectedIdRef.current = null;
          setOrganizations([]);
          setOrganizationIdState(null);
          setUserEmail(null);
          setStatus("error");
          setError(result.error);
          return;
        }

        const organizationList = result.organizations;
        organizationsRef.current = organizationList;
        setOrganizations(organizationList);
        // The organizations endpoint returns active memberships only; it does
        // not include the signed-in user's profile.
        setUserEmail(null);

        let storedId: string | null = null;
        try {
          storedId = window.localStorage.getItem(SELECTED_ORGANIZATION_KEY);
        } catch {
          // The active membership list remains sufficient to choose a default.
        }

        const nextId = resolveOrganizationSelection(
          organizationList,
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
