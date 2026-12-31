"use client";

import { useState } from "react";
import { useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  actor: { name: string | null; email: string } | null;
}

const PAGE_SIZE = 25;

export default function AuditLogsPage() {
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const org = useOrganization();
  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (action) params.set("action", action);
  const url = org.organizationId ? `/api/v1/audit-logs?organizationId=${encodeURIComponent(org.organizationId)}&${params}` : null;
  const query = useLiveApiQuery<{ items: AuditLog[]; total: number; totalPages: number }>(url);
  const logs = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = query.data?.totalPages ?? 0;
  const loading = org.loading || query.loading;
  const error = org.error || query.error;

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
            <div className="flex items-center justify-between gap-3 p-5 text-sm text-danger"><p>{error}</p><button type="button" className="rounded-lg border border-default-200 px-3 py-2" onClick={() => query.refetch()}>Retry</button></div>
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
