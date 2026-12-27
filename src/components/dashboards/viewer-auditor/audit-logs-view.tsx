"use client";

import { useMemo, useState } from "react";
import { IconDownload } from "@/components/modules/finance/icons";
import {
  EmptyState,
  FilterSelect,
  KpiCard,
  PageHeader,
  PanelCard,
  SearchInput,
  StatusBadge,
} from "@/components/modules/finance/ui";
import { IconClipboardList } from "@/components/modules/sales/icons";
import { INITIAL_AUDIT_LOGS } from "@/components/modules/sales/mock-data";
import { downloadCsvFile, formatDateTime } from "@/lib/formatters";

const PAGE_SIZE = 7;

export function AuditLogsView() {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  const roles = useMemo(
    () => Array.from(new Set(INITIAL_AUDIT_LOGS.map((l) => l.role))).sort(),
    [],
  );
  const actions = useMemo(
    () => Array.from(new Set(INITIAL_AUDIT_LOGS.map((l) => l.action))).sort(),
    [],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return INITIAL_AUDIT_LOGS.filter((entry) => {
      const matchRole = roleFilter === "ALL" || entry.role === roleFilter;
      const matchStatus = statusFilter === "ALL" || entry.status === statusFilter;
      const matchAction = actionFilter === "ALL" || entry.action === actionFilter;
      const matchQuery =
        q.length === 0 ||
        entry.user.toLowerCase().includes(q) ||
        entry.role.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.resource.toLowerCase().includes(q) ||
        entry.resourceId.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q);
      return matchRole && matchStatus && matchAction && matchQuery;
    }).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [search, roleFilter, statusFilter, actionFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const successCount = filtered.filter((e) => e.status === "SUCCESS").length;
  const failedCount = filtered.filter((e) => e.status === "FAILED").length;

  const handleExportCsv = () => {
    const headers = [
      "Timestamp",
      "User",
      "Role",
      "Action",
      "Resource",
      "Resource ID",
      "Status",
      "Details",
      "IP Address",
    ];
    const rows = filtered.map((e) => [
      e.timestamp,
      e.user,
      e.role,
      e.action,
      e.resource,
      e.resourceId,
      e.status,
      e.details,
      e.ipAddress ?? "",
    ]);
    downloadCsvFile("stockpilot-audit-trail.csv", headers, rows);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Immutable Compliance Ledger"
        title="Audit Trail & Activity Logs"
        description="Read-only record of critical operations across Sales, Inventory, Finance, and Security. No entries can be modified or deleted."
        actions={
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#174d3b] bg-white px-4 py-2 text-xs font-semibold text-[#174d3b] transition hover:bg-[#edf5ef] disabled:opacity-50 dark:border-[#5cb88a] dark:bg-[#141f1b] dark:text-[#5cb88a]"
          >
            <IconDownload className="size-4" />
            Export Read-Only CSV
          </button>
        }
      />

      <section className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Matching Events"
          value={String(filtered.length)}
          sublabel={`Of ${INITIAL_AUDIT_LOGS.length} total logs`}
          tone="primary"
          icon={<IconClipboardList className="size-4" />}
        />
        <KpiCard
          label="Successful Actions"
          value={String(successCount)}
          sublabel="Verified authorized operations"
          tone="positive"
        />
        <KpiCard
          label="Failed / Blocked"
          value={String(failedCount)}
          sublabel="403 Forbidden & expiry blocks"
          tone={failedCount > 0 ? "danger" : "positive"}
        />
      </section>

      <PanelCard>
        <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-[1.4fr_repeat(3,minmax(0,1fr))]">
          <SearchInput
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder="Search user, resource, action, details..."
            ariaLabel="Search audit logs"
          />
          <FilterSelect
            ariaLabel="Filter by role"
            value={roleFilter}
            onChange={(val) => {
              setRoleFilter(val);
              setPage(1);
            }}
            options={[
              { value: "ALL", label: "All Roles" },
              ...roles.map((r) => ({ value: r, label: r })),
            ]}
          />
          <FilterSelect
            ariaLabel="Filter by action"
            value={actionFilter}
            onChange={(val) => {
              setActionFilter(val);
              setPage(1);
            }}
            options={[
              { value: "ALL", label: "All Actions" },
              ...actions.map((a) => ({ value: a, label: a })),
            ]}
          />
          <FilterSelect
            ariaLabel="Filter by status"
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            options={[
              { value: "ALL", label: "All Statuses" },
              { value: "SUCCESS", label: "Success" },
              { value: "FAILED", label: "Failed" },
            ]}
          />
        </div>
      </PanelCard>

      <PanelCard
        title="Audit Log Entries"
        subtitle="Chronological order (newest first) · Strictly read-only"
      >
        {paginated.length === 0 ? (
          <EmptyState
            title="No audit events match your filters"
            description="Adjust search or dropdown filters to view matching compliance records."
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[980px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                    <th className="px-5 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Resource</th>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                  {paginated.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#f7f8f5]/80 dark:hover:bg-[#192621]/60">
                      <td className="px-5 py-3.5 font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                        {entry.user}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge variant="neutral">{entry.role}</StatusBadge>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-mono text-xs font-semibold text-[#174d3b] dark:text-[#5cb88a]">
                          {entry.action}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-medium text-[#17231f] dark:text-[#e8f0ec]">
                          {entry.resource}
                        </p>
                        <p className="font-mono text-[11px] text-[#697870] dark:text-[#91a59b]">
                          {entry.resourceId}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs whitespace-nowrap text-[#5a6962] dark:text-[#9db0a7]">
                        {formatDateTime(new Date(entry.timestamp))}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge
                          variant={entry.status === "SUCCESS" ? "success" : "danger"}
                        >
                          {entry.status === "SUCCESS" ? "Success" : "Failed"}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3.5 text-xs leading-5 text-[#5a6962] dark:text-[#9db0a7]">
                        {entry.details}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26] md:hidden">
              {paginated.map((entry) => (
                <article key={entry.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                        {entry.user}
                      </p>
                      <p className="text-[11px] text-[#697870] dark:text-[#91a59b]">
                        {entry.role} · {entry.action} · {entry.resourceId}
                      </p>
                    </div>
                    <StatusBadge
                      variant={entry.status === "SUCCESS" ? "success" : "danger"}
                    >
                      {entry.status === "SUCCESS" ? "Success" : "Failed"}
                    </StatusBadge>
                  </div>
                  <p className="text-xs text-[#5a6962] dark:text-[#9db0a7]">{entry.details}</p>
                  <p className="text-[11px] text-[#78867f]">
                    {formatDateTime(new Date(entry.timestamp))}
                  </p>
                </article>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#edf0ed] px-5 py-3.5 text-xs text-[#5a6962] dark:border-[#1d2c26] dark:text-[#9db0a7]">
              <span>
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} events
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-[#e5eae5] px-3 py-1.5 font-medium disabled:opacity-40 dark:border-[#24352e]"
                >
                  Previous
                </button>
                <span className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-[#e5eae5] px-3 py-1.5 font-medium disabled:opacity-40 dark:border-[#24352e]"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </PanelCard>
    </div>
  );
}
