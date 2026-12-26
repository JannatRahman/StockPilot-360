"use client";

import { useMemo, useState } from "react";
import {
  FilterSelect,
  PageHeader,
  PanelCard,
  SearchInput,
  StatusBadge,
} from "@/components/modules/finance/ui";
import { INITIAL_AUDIT_LOGS } from "@/components/modules/sales/mock-data";
import { formatDateTime } from "@/lib/formatters";

export function AuditorActivityView() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return INITIAL_AUDIT_LOGS.filter((e) => {
      const matchStatus = statusFilter === "ALL" || e.status === statusFilter;
      const matchQ =
        q.length === 0 ||
        e.details.toLowerCase().includes(q) ||
        e.user.toLowerCase().includes(q) ||
        e.resource.toLowerCase().includes(q);
      return matchStatus && matchQ;
    }).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [search, statusFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Live Compliance Stream"
        title="Activity Log"
        description="Chronological stream of system events, access denials, stock movements, and financial exports (read-only)."
      />

      <PanelCard>
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Filter activity stream..."
            ariaLabel="Search activity stream"
            className="w-full sm:max-w-sm"
          />
          <FilterSelect
            ariaLabel="Filter activity by status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "ALL", label: "All Events" },
              { value: "SUCCESS", label: "Success Only" },
              { value: "FAILED", label: "Failed / Blocked Only" },
            ]}
          />
        </div>
      </PanelCard>

      <PanelCard title={`Event Feed (${items.length})`}>
        <ol className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
          {items.map((event) => (
            <li key={event.id} className="flex flex-col gap-2 p-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm text-[#17231f] dark:text-[#e8f0ec]">
                    {event.user}
                  </span>
                  <StatusBadge variant="neutral">{event.role}</StatusBadge>
                  <StatusBadge variant={event.status === "SUCCESS" ? "success" : "danger"}>
                    {event.status}
                  </StatusBadge>
                </div>
                <p className="text-xs leading-5 text-[#5a6962] dark:text-[#9db0a7]">
                  <strong className="font-mono text-[#174d3b] dark:text-[#5cb88a]">
                    {event.action}
                  </strong>{" "}
                  · {event.resource} ({event.resourceId}) — {event.details}
                </p>
              </div>
              <time className="shrink-0 text-[11px] text-[#78867f] dark:text-[#788c83]">
                {formatDateTime(new Date(event.timestamp))}
              </time>
            </li>
          ))}
        </ol>
      </PanelCard>
    </div>
  );
}
