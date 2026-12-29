"use client";

import React, { useMemo, useState } from "react";
import { Eye, Lock, RotateCcw, Search, X } from "lucide-react";
import { useOwner } from "@/components/dashboards/organization-owner/OwnerContext";
import {
  EmptyState,
  PageHeader,
  PaginationControls,
  StatusBadge,
} from "@/components/dashboards/organization-owner/OwnerUi";
import type { OrgAuditLog } from "@/types/owner";

const PAGE_SIZE = 7;

export default function OwnerAuditLogsPage() {
  const { organization, auditLogs } = useOwner();

  const [search, setSearch] = useState("");
  const [userFilter, setUserFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<OrgAuditLog | null>(null);

  const uniqueUsers = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.performedBy))),
    [auditLogs]
  );

  const uniqueCategories = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.category))),
    [auditLogs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((log) => {
      const logDate = log.timestamp.slice(0, 10);
      const matchesSearch =
        !q ||
        log.activity.toLowerCase().includes(q) ||
        log.performedBy.toLowerCase().includes(q) ||
        log.relatedEntity.toLowerCase().includes(q);
      const matchesUser =
        userFilter === "all" || log.performedBy === userFilter;
      const matchesCategory =
        categoryFilter === "all" || log.category === categoryFilter;
      const matchesStatus =
        statusFilter === "all" || log.status === statusFilter;
      const matchesFrom = !fromDate || logDate >= fromDate;
      const matchesTo = !toDate || logDate <= toDate;

      return (
        matchesSearch &&
        matchesUser &&
        matchesCategory &&
        matchesStatus &&
        matchesFrom &&
        matchesTo
      );
    });
  }, [
    auditLogs,
    search,
    userFilter,
    categoryFilter,
    statusFilter,
    fromDate,
    toDate,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const resetFilters = () => {
    setSearch("");
    setUserFilter("all");
    setCategoryFilter("all");
    setStatusFilter("all");
    setFromDate("");
    setToDate("");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organization Audit Logs"
        description={`Historical activity ledger scoped exclusively to ${organization.name}.`}
        badge={`${auditLogs.length} Records`}
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-white px-3 py-1.5 text-xs font-medium text-slate-600">
            <Lock className="h-3.5 w-3.5 text-[var(--sp-primary)]" />
            Read-Only History
          </span>
        }
      />

      {/* Filters */}
      <div className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search activity, user, or entity..."
              className="w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] py-2 pl-9 pr-3 text-xs text-[var(--foreground)] placeholder:text-slate-400 focus:border-[var(--sp-primary)] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by user"
            value={userFilter}
            onChange={(e) => {
              setUserFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2 text-xs text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
          >
            <option value="all">All Users</option>
            {uniqueUsers.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2 text-xs text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
          >
            <option value="all">All Categories</option>
            {uniqueCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2 text-xs text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
          >
            <option value="all">All Outcomes</option>
            <option value="success">Success</option>
            <option value="info">Info</option>
            <option value="warning">Warning</option>
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-2 py-2 text-xs text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
            />
            <input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-2 py-2 text-xs text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
            />
            <button
              type="button"
              onClick={resetFilters}
              title="Reset filters"
              className="inline-flex shrink-0 items-center rounded-lg border border-[var(--sp-border)] bg-white p-2 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--sp-surface-muted)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      {paginated.length === 0 ? (
        <EmptyState
          title="No organization audit logs found"
          description="Try clearing or adjusting your active filters."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg bg-[#0B221E] px-4 py-2 text-xs font-medium text-white hover:bg-[#14533C]"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--sp-border)] bg-[var(--sp-surface-muted)] text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Activity</th>
                  <th className="px-4 py-3.5 font-medium">Performed By</th>
                  <th className="px-4 py-3.5 font-medium">Category</th>
                  <th className="px-4 py-3.5 font-medium">Related Entity</th>
                  <th className="px-4 py-3.5 font-medium">Date & Time</th>
                  <th className="px-4 py-3.5 font-medium">Outcome</th>
                  <th className="px-5 py-3.5 text-right font-medium">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sp-border)]">
                {paginated.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--sp-surface-muted)]">
                    <td className="px-5 py-3.5 font-medium text-[var(--foreground)]">
                      {log.activity}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {log.performedBy}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{log.category}</td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-slate-600">
                      {log.relatedEntity}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-slate-500">
                      {log.timestamp}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={log.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedLog(log)}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--sp-border)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--foreground)] hover:bg-[var(--sp-surface-muted)]"
                      >
                        <Eye className="h-3 w-3" />
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationControls
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      {/* Detail Modal */}
      {selectedLog ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--sp-border)] pb-3">
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                Audit Event Details
              </h2>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-xs">
              <div>
                <dt className="text-slate-500">Activity</dt>
                <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                  {selectedLog.activity}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Metadata</dt>
                <dd className="mt-0.5 text-slate-700">{selectedLog.details}</dd>
              </div>
              <div className="flex justify-between pt-2">
                <dt className="text-slate-500">Performed By</dt>
                <dd className="font-medium text-[var(--foreground)]">
                  {selectedLog.performedBy}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Category</dt>
                <dd className="text-[var(--foreground)]">{selectedLog.category}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Entity</dt>
                <dd className="font-mono text-[var(--foreground)]">
                  {selectedLog.relatedEntity}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Timestamp</dt>
                <dd className="font-mono text-[var(--foreground)]">
                  {selectedLog.timestamp}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      ) : null}
    </div>
  );
}
