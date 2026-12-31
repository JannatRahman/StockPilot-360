"use client";

import { useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

interface AuditEvent {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  actor: { name: string | null; email: string } | null;
}

export default function AuditorActivityPage() {
  const org = useOrganization();
  const query = useLiveApiQuery<{ items: AuditEvent[]; total: number }>(
    org.organizationId
      ? `/api/v1/audit-logs?organizationId=${encodeURIComponent(org.organizationId)}&page=1&pageSize=25`
      : null,
  );
  const events = query.data?.items ?? [];
  const loading = org.loading || query.loading;
  const error = org.error || query.error;

  return (
    <main className="h-full overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header>
          <h1 className="text-2xl font-semibold">Organizational activity</h1>
          <p className="mt-1 text-sm text-default-500">
            Recent recorded events available to your authenticated account.
          </p>
        </header>
        <section aria-live="polite" className="overflow-hidden rounded-2xl border border-default-200 bg-background">
          {loading ? (
            <p className="p-5 text-sm text-default-500">Loading activity…</p>
          ) : error ? (
            <div className="flex items-center justify-between gap-3 p-5 text-sm text-danger"><p>{error}</p><button type="button" className="rounded-lg border border-default-200 px-3 py-2" onClick={() => query.refetch()}>Retry</button></div>
          ) : events.length === 0 ? (
            <p className="p-5 text-sm text-default-500">No activity records are available.</p>
          ) : (
            <ol className="divide-y divide-default-200">
              {events.map((event) => (
                <li className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between" key={event.id}>
                  <div>
                    <p className="font-medium">{event.action} · {event.entityType}</p>
                    <p className="mt-1 text-sm text-default-500">
                      Record {event.entityId} · {event.actor?.name ?? event.actor?.email ?? "System"}
                    </p>
                  </div>
                  <time className="shrink-0 text-sm text-default-500" dateTime={event.createdAt}>
                    {new Date(event.createdAt).toLocaleString()}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </main>
  );
}
