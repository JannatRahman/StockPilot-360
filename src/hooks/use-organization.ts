"use client";

import { useCallback, useEffect, useState } from "react";

export interface ActiveOrganizationSummary {
  membershipId: string;
  organizationId: string;
  name: string;
  slug: string;
  status: string;
  baseCurrencyCode: string | null;
  timezone: string;
  defaultLandedCostMethod: string;
  roleKeys: string[];
  permissions: string[];
}

interface OrganizationsApiResponse {
  user: { id: string; email: string; name: string | null };
  items: ActiveOrganizationSummary[];
  total: number;
}

export function useOrganization() {
  const [organizations, setOrganizations] = useState<ActiveOrganizationSummary[]>([]);
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unauthenticated" | "empty" | "error">("loading");
  const [refreshTick, setRefreshTick] = useState(0);

  const refetch = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(null);
      setStatus("loading");
      try {
        const res = await fetch("/api/v1/organizations", {
          credentials: "include",
          signal: controller.signal,
        });
        if (res.status === 401) {
          setOrganizations([]);
          setOrganizationId(null);
          setStatus("unauthenticated");
          setError("Sign in to load live organization data.");
          return;
        }
        if (!res.ok) {
          const payload = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(payload?.error || `Failed to load organizations (${res.status})`);
        }
        const data = (await res.json()) as OrganizationsApiResponse;
        setUserEmail(data.user.email);
        setOrganizations(data.items);
        if (data.items.length === 0) {
          setOrganizationId(null);
          setStatus("empty");
        } else {
          setOrganizationId((prev) =>
            prev && data.items.some((i) => i.organizationId === prev)
              ? prev
              : data.items[0].organizationId,
          );
          setStatus("ready");
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Failed to load organization context.");
        setStatus("error");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [refreshTick]);

  const organization =
    organizations.find((o) => o.organizationId === organizationId) ?? null;

  return {
    organizations,
    organizationId,
    organization,
    userEmail,
    setOrganizationId,
    loading,
    error,
    status,
    refetch,
  };
}
