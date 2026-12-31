"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  Eye,
  Lock,
  Mail,
  RotateCcw,
  Search,
  Shield,
  Users,
  X,
} from "lucide-react";
import {
  EmptyState,
  KpiCard,
  PageHeader,
  PaginationControls,
  StatusBadge,
} from "@/components/dashboards/admin/AdminUi";
import { useAdminReadQuery } from "@/hooks/use-admin-read-query";
import { useOrganization } from "@/hooks/use-organization";
import { listAllAdminAuditLogs } from "@/lib/admin-read-api";

const PAGE_SIZE = 7;

export default function AdminActivityPage() {
  const organization = useOrganization();
  const auditQuery = useAdminReadQuery("audit-logs", listAllAdminAuditLogs);
  const auditRecords = auditQuery.data;
  const activities = useMemo(() => (auditRecords ?? []).map((record) => ({
    id: record.id,
    activity: record.action,
    performedBy: record.actor?.name || record.actor?.email || "Unknown actor",
    category: record.entityType,
    relatedEntity: record.entityId,
    timestamp: record.createdAt,
    details: record.metadata == null ? "No additional metadata was recorded." : JSON.stringify(record.metadata),
    actorId: record.actorUserId,
  })), [auditRecords]);
  const orgName = organization.organization?.name ?? "the selected organization";

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [actorFilter, setActorFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedActivity, setSelectedActivity] =
    useState<(typeof activities)[number] | null>(null);

  const uniqueActors = useMemo(
    () => Array.from(new Set(activities.map((a) => a.performedBy))),
    [activities]
  );

  const summary = useMemo(
    () => ({
      total: activities.length,
      members: activities.filter((a) => a.category.toLowerCase().includes("membership")).length,
      roles: activities.filter((a) => a.category.toLowerCase().includes("role")).length,
      invitations: activities.filter((a) => a.category.toLowerCase().includes("invitation")).length,
    }),
    [activities]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities.filter((a) => {
      const datePart = a.timestamp.slice(0, 10);
      const matchesSearch =
        !q ||
        a.activity.toLowerCase().includes(q) ||
        a.performedBy.toLowerCase().includes(q) ||
        a.relatedEntity.toLowerCase().includes(q);
      const matchesCat =
        categoryFilter === "all" || a.category === categoryFilter;
      const matchesActor =
        actorFilter === "all" || a.performedBy === actorFilter;
      const matchesFrom = !fromDate || datePart >= fromDate;
      const matchesTo = !toDate || datePart <= toDate;

      return (
        matchesSearch &&
        matchesCat &&
        matchesActor &&
        matchesFrom &&
        matchesTo
      );
    });
  }, [
    activities,
    search,
    categoryFilter,
    actorFilter,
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
    setCategoryFilter("all");
    setActorFilter("all");
    setFromDate("");
    setToDate("");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Administrative Activity"
        description={`Authorized administrative event history within ${orgName}.`}
        badge={auditQuery.loading ? "Loading events…" : `${activities.length} Events`}
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-white px-3 py-1.5 text-xs font-medium text-slate-600">
            <Lock className="h-3.5 w-3.5 text-[#3C2A21]" />
            Read-Only Ledger
          </span>
        }
      />

      {auditQuery.loading ? <p className="rounded-xl border bg-white p-4 text-xs text-slate-500">Loading audit history…</p> : auditQuery.error ? <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-200 bg-white p-4 text-xs text-rose-700">{auditQuery.error}<button type="button" onClick={auditQuery.refetch} className="rounded border px-3 py-1">Retry</button></div> : null}

      {/* Activity Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Activities"
          value={auditQuery.data ? summary.total : "—"}
          icon={Activity}
        />
        <KpiCard
          title="Member Management"
          value={auditQuery.data ? summary.members : "—"}
          icon={Users}
        />
        <KpiCard title="Role Changes" value={auditQuery.data ? summary.roles : "—"} icon={Shield} />
        <KpiCard title="Invitations" value={auditQuery.data ? summary.invitations : "—"} icon={Mail} />
      </section>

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
              placeholder="Search activity, actor, or entity..."
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pl-9 pr-3 text-xs text-[#1A120B] placeholder:text-slate-400 focus:border-[#3C2A21] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
          >
            <option value="all">All Entity Types</option>
            {Array.from(new Set(activities.map((a) => a.category))).map((category) => <option key={category} value={category}>{category}</option>)}
          </select>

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


          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2 py-2 text-xs text-[#1A120B]"
            />
            <input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2 py-2 text-xs text-[#1A120B]"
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
          title="No administrative activities found"
          description="Try clearing your search or category filters."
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
                  <th className="px-5 py-3.5 font-medium">Activity</th>
                  <th className="px-4 py-3.5 font-medium">Performed By</th>
                  <th className="px-4 py-3.5 font-medium">Category</th>
                  <th className="px-4 py-3.5 font-medium">Related Entity</th>
                  <th className="px-4 py-3.5 font-medium">Date & Time</th>
                  <th className="px-4 py-3.5 font-medium">Result</th>
                  <th className="px-5 py-3.5 text-right font-medium">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {paginated.map((act) => (
                  <tr key={act.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-5 py-3.5 font-medium text-[#1A120B]">
                      {act.activity}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {act.performedBy}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{act.category}</td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-slate-600">
                      {act.relatedEntity}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-slate-500">
                      {act.timestamp}
                    </td>
                    <td className="px-4 py-3.5"><StatusBadge status="info" label="Recorded" /></td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedActivity(act)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#D5CEA3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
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
      {selectedActivity ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
              <h2 className="text-base font-semibold text-[#1A120B]">
                Activity Details
              </h2>
              <button
                type="button"
                onClick={() => setSelectedActivity(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-xs">
              <div>
                <dt className="text-slate-500">Action</dt>
                <dd className="mt-0.5 font-semibold text-[#1A120B]">
                  {selectedActivity.activity}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Details</dt>
                <dd className="mt-0.5 text-slate-700">
                  {selectedActivity.details}
                </dd>
              </div>
              <div className="flex justify-between pt-2">
                <dt className="text-slate-500">Actor</dt>
                <dd className="font-medium text-[#1A120B]">
                  {selectedActivity.performedBy}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Category</dt>
                <dd className="text-[#1A120B]">{selectedActivity.category}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Entity</dt>
                <dd className="font-mono text-[#1A120B]">
                  {selectedActivity.relatedEntity}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Timestamp</dt>
                <dd className="font-mono text-[#1A120B]">
                  {selectedActivity.timestamp}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      ) : null}
    </div>
  );
}
