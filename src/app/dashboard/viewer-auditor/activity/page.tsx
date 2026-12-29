"use client";

import { useEffect, useState } from "react";

interface AuditEvent {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  actor: { name: string | null; email: string } | null;
}

interface AuditResponse {
  ok: boolean;
  data?: AuditEvent[];
  error?: { message?: string };
}

export default function AuditorActivityPage() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadActivity() {
      try {
        const response = await fetch("/api/v1/audit-logs?page=1&pageSize=25", {
          cache: "no-store",
        });
        const result = (await response.json()) as AuditResponse;
        if (!response.ok || !result.ok || !result.data) {
          throw new Error(
            response.status === 401 || response.status === 403
              ? "You do not have permission to view organizational activity."
              : result.error?.message ?? "Activity could not be loaded.",
          );
        }
        if (active) setEvents(result.data);
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Activity could not be loaded.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadActivity();
    return () => {
      active = false;
    };
  }, []);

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
            <p className="p-5 text-sm text-danger">{error}</p>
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
