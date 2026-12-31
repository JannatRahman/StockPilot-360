"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Lock, RotateCcw, Search } from "lucide-react";
import { useSuperAdmin } from "@/components/dashboards/super-admin/SuperAdminContext";
import {
  EmptyState,
  PageHeader,
  PaginationControls,
  StatusBadge,
} from "@/components/dashboards/super-admin/ui";

const PAGE_SIZE = 8;

const ACTION_LABELS: Record<string, string> = {
  organization_registered: "Organization Registered",
  organization_suspended: "Organization Suspended",
  organization_reactivated: "Organization Reactivated",
  subscription_upgraded: "Subscription Upgraded",
  subscription_downgraded: "Subscription Downgraded",
  plan_created: "Plan Created",
  plan_modified: "Plan Modified",
  plan_disabled: "Plan Disabled",
  plan_enabled: "Plan Enabled",
  user_activated: "User Activated",
  user_deactivated: "User Deactivated",
  settings_updated: "Settings Updated",
};

export default function AuditLogsPage() {
  const { auditLogs, organizations } = useSuperAdmin();

  const [search, setSearch] = useState("");
  const [actorFilter, setActorFilter] = useState("all");
  const [actionFilter, setActionFilter] = useState("all");
  const [orgFilter, setOrgFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const uniqueActors = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.actorName))),
    [auditLogs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((log) => {
      const logDate = log.timestamp.slice(0, 10);
      const matchesSearch =
        !q ||
        log.description.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        (log.organizationName ?? "").toLowerCase().includes(q);
      const matchesActor =
        actorFilter === "all" || log.actorName === actorFilter;
      const matchesAction =
        actionFilter === "all" || log.actionType === actionFilter;
      const matchesOrg =
        orgFilter === "all" || log.organizationId === orgFilter;
      const matchesFrom = !fromDate || logDate >= fromDate;
      const matchesTo = !toDate || logDate <= toDate;

      return (
        matchesSearch &&
        matchesActor &&
        matchesAction &&
        matchesOrg &&
        matchesFrom &&
        matchesTo
      );
    });
  }, [auditLogs, search, actorFilter, actionFilter, orgFilter, fromDate, toDate]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const resetFilters = () => {
    setSearch("");
    setActorFilter("all");
    setActionFilter("all");
    setOrgFilter("all");
    setFromDate("");
    setToDate("");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Demo audit history. The audit API is scoped to an authorized organization and does not provide a platform-wide administrative log."
        badge={`${auditLogs.length} Events`}
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-white px-3 py-1.5 text-xs font-medium text-slate-600">
            <Lock className="h-3.5 w-3.5 text-[#3C2A21]" />
            Read-Only Ledger
          </span>
        }
      />

      {/* Filters */}
      <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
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
              placeholder="Search activity, actor, or organization..."
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pl-9 pr-3 text-xs text-[#1A120B] placeholder:text-slate-400 focus:border-[#3C2A21] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by actor"
            value={actorFilter}
            onChange={(e) => {
              setActorFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
          >
            <option value="all">All Actors</option>
            {uniqueActors.map((actor) => (
              <option key={actor} value={actor}>
                {actor}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by action type"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
          >
            <option value="all">All Action Types</option>
            {Object.entries(ACTION_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by organization"
            value={orgFilter}
            onChange={(e) => {
              setOrgFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
          >
            <option value="all">All Organizations</option>
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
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
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
            />
            <input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
            />
            <button
              type="button"
              onClick={resetFilters}
              title="Reset filters"
              className="inline-flex shrink-0 items-center rounded-lg border border-[#D5CEA3] bg-white p-2 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      {paginated.length === 0 ? (
        <EmptyState
          title="No audit events found"
          description="Try broadening your date range or clearing active filters."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Activity Description</th>
                  <th className="px-4 py-3.5 font-medium">Actor</th>
                  <th className="px-4 py-3.5 font-medium">Role</th>
                  <th className="px-4 py-3.5 font-medium">Action Type</th>
                  <th className="px-4 py-3.5 font-medium">Organization</th>
                  <th className="px-4 py-3.5 font-medium">Date & Time</th>
                  <th className="px-5 py-3.5 font-medium">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {paginated.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-5 py-3.5 font-medium text-[#1A120B]">
                      {log.description}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-[#1A120B]">{log.actorName}</p>
                      <p className="text-[11px] text-slate-500">{log.actorEmail}</p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{log.actorRole}</td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {ACTION_LABELS[log.actionType] ?? log.actionType}
                    </td>
                    <td className="px-4 py-3.5">
                      {log.organizationId && log.organizationName ? (
                        <Link
                          href={`/dashboard/super-admin/organizations/${log.organizationId}`}
                          className="font-medium text-[#3C2A21] hover:underline"
                        >
                          {log.organizationName}
                        </Link>
                      ) : (
                        <span className="text-slate-400">Platform-wide</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-slate-500">
                      {log.timestamp}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={log.result} />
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
    </div>
  );
}
