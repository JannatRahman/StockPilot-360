"use client";

import { useEffect, useState } from "react";

interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  actor: { name: string | null; email: string } | null;
}

interface AuditResponse {
  ok: boolean;
  data?: AuditLog[];
  meta?: { page: number; totalPages: number; total: number };
  error?: { message?: string };
}

const PAGE_SIZE = 25;

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadLogs() {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (action) params.set("action", action);
      try {
        const response = await fetch(`/api/v1/audit-logs?${params}`, { cache: "no-store" });
        const result = (await response.json()) as AuditResponse;
        if (!response.ok || !result.ok || !result.data || !result.meta) {
          throw new Error(
            response.status === 401 || response.status === 403
              ? "You do not have permission to view audit logs."
              : result.error?.message ?? "Audit logs could not be loaded.",
          );
        }
        if (active) {
          setLogs(result.data);
          setTotal(result.meta.total);
          setTotalPages(result.meta.totalPages);
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Audit logs could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadLogs();
    return () => {
      active = false;
    };
  }, [action, page]);

  return (
    <main className="h-full overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header>
          <h1 className="text-2xl font-semibold">Audit logs</h1>
          <p className="mt-1 text-sm text-default-500">Read-only records returned by the permission-checked audit API.</p>
        </header>
        <label className="flex max-w-sm flex-col gap-1 text-sm font-medium">
          Filter by action
          <input
            className="min-h-10 rounded-xl border border-default-200 bg-background px-3"
            maxLength={100}
            onChange={(event) => {
              setAction(event.target.value.trim());
              setPage(1);
            }}
            placeholder="All actions"
            value={action}
          />
        </label>
        <section aria-live="polite" className="overflow-hidden rounded-2xl border border-default-200 bg-background">
          {loading ? (
            <p className="p-5 text-sm text-default-500">Loading audit logs…</p>
          ) : error ? (
            <p className="p-5 text-sm text-danger">{error}</p>
          ) : logs.length === 0 ? (
            <p className="p-5 text-sm text-default-500">No audit records match this filter.</p>
          ) : (
            <>
              <ul className="divide-y divide-default-200">
                {logs.map((log) => (
                  <li className="grid gap-2 p-4 sm:grid-cols-[1fr_auto]" key={log.id}>
                    <div>
                      <p className="font-medium">{log.action} · {log.entityType}</p>
                      <p className="mt-1 text-sm text-default-500">
                        {log.entityId} · {log.actor?.name ?? log.actor?.email ?? "System"}
                      </p>
                    </div>
                    <time className="text-sm text-default-500" dateTime={log.createdAt}>
                      {new Date(log.createdAt).toLocaleString()}
                    </time>
                  </li>
                ))}
              </ul>
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-default-200 p-4 text-sm">
                <span className="text-default-500">{total} records · Page {page} of {Math.max(1, totalPages)}</span>
                <div className="flex gap-2">
                  <button className="rounded-lg border border-default-200 px-3 py-2 disabled:opacity-50" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} type="button">Previous</button>
                  <button className="rounded-lg border border-default-200 px-3 py-2 disabled:opacity-50" disabled={page >= totalPages || loading} onClick={() => setPage((value) => value + 1)} type="button">Next</button>
                </div>
              </footer>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
