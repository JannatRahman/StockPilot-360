"use client";

import { startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useOrganization } from "@/hooks/use-organization";

export function useAdminReadQuery<T>(
  key: string,
  load: (organizationId: string) => Promise<T>,
) {
  const { organizationId, loading: organizationLoading, error: organizationError } = useOrganization();
  const scope = useMemo(() => ({ id: organizationId }), [organizationId]);
  const currentScope = useRef<typeof scope | null>(null);
  useLayoutEffect(() => {
    currentScope.current = scope;
    return () => { if (currentScope.current === scope) currentScope.current = null; };
  }, [scope]);
  const sequence = useRef(0);
  const [result, setResult] = useState<{ organizationId: string; data: T } | null>(null);
  const [errorResult, setErrorResult] = useState<{ organizationId: string; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [settledOrganizationId, setSettledOrganizationId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const id = organizationId;
    if (!id) {
      startTransition(() => setLoading(organizationLoading));
      return;
    }
    const request = ++sequence.current;
    startTransition(() => {
      setLoading(true);
      setSettledOrganizationId(null);
      setErrorResult(null);
    });
    void load(id).then((data) => {
      if (sequence.current === request && currentScope.current === scope) {
        setResult({ organizationId: id, data });
        setSettledOrganizationId(id);
      }
    }).catch((error: unknown) => {
      if (sequence.current === request && currentScope.current === scope) {
        setErrorResult({ organizationId: id, message: error instanceof Error ? error.message : "Unable to load organization data." });
        setSettledOrganizationId(id);
      }
    }).finally(() => {
      if (sequence.current === request && currentScope.current === scope) setLoading(false);
    });
    return () => { sequence.current += 1; };
  }, [key, load, organizationId, organizationLoading, refreshKey, scope]);

  const data = result?.organizationId === organizationId ? result.data : null;
  const error = organizationError ?? (errorResult?.organizationId === organizationId ? errorResult.message : null);
  return {
    data,
    loading: organizationLoading || (!!organizationId && (loading || settledOrganizationId !== organizationId)),
    error,
    refetch: () => setRefreshKey((value) => value + 1),
  };
}
