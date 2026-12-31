"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpDown,
  Eye,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  ScrollText,
  Search,
} from "lucide-react";
import { useSuperAdmin } from "@/components/dashboards/super-admin/SuperAdminContext";
import {
  ConfirmDialog,
  EmptyState,
  PageHeader,
  PaginationControls,
  StatusBadge,
  formatDate,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import type { Organization } from "@/types/super-admin";

const PAGE_SIZE = 6;

export default function OrganizationsManagementPage() {
  const { organizations, plans, toggleOrganizationStatus } = useSuperAdmin();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [planFilter, setPlanFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("");
  const [sortBy, setSortBy] = useState<"name" | "registeredAt" | "usersCount">("registeredAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [currentPage, setCurrentPage] = useState(1);
  const [confirmOrg, setConfirmOrg] = useState<Organization | null>(null);

  const filteredOrgs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return organizations
      .filter((org) => {
        const matchesSearch =
          !query ||
          org.name.toLowerCase().includes(query) ||
          org.ownerEmail.toLowerCase().includes(query) ||
          org.ownerName.toLowerCase().includes(query);
        const matchesStatus = statusFilter === "all" || org.status === statusFilter;
        const matchesPlan = planFilter === "all" || org.planId === planFilter;
        const matchesDate = !dateFilter || org.registeredAt >= dateFilter;
        return matchesSearch && matchesStatus && matchesPlan && matchesDate;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === "name") cmp = a.name.localeCompare(b.name);
        else if (sortBy === "usersCount") cmp = a.usersCount - b.usersCount;
        else cmp = a.registeredAt.localeCompare(b.registeredAt);
        return sortDir === "asc" ? cmp : -cmp;
      });
  }, [organizations, search, statusFilter, planFilter, dateFilter, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredOrgs.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrgs = filteredOrgs.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleSort = (column: "name" | "registeredAt" | "usersCount") => {
    if (sortBy === column) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortDir("asc");
    }
  };

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setPlanFilter("all");
    setDateFilter("");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organizations"
        description="Demo organization directory and controls. The available organization API returns only the authenticated user’s organizations, not a platform-wide tenant list."
        badge={`${organizations.length} Total`}
      />

      {/* Search & Filters */}
      <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by organization name or owner email..."
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pl-9 pr-3 text-xs text-[#1A120B] placeholder:text-slate-400 focus:border-[#3C2A21] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by organization status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="trial">Trial</option>
            <option value="suspended">Suspended</option>
          </select>

          <select
            aria-label="Filter by subscription plan"
            value={planFilter}
            onChange={(e) => {
              setPlanFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
          >
            <option value="all">All Plans</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Registered after date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2.5 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
            />
            <button
              type="button"
              onClick={resetFilters}
              title="Reset filters"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D5CEA3] bg-white px-2.5 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      {paginatedOrgs.length === 0 ? (
        <EmptyState
          title="No organizations match your filters"
          description="Try adjusting your search query, status, or plan filter."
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
                  <th className="px-5 py-3.5 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("name")}
                      className="inline-flex items-center gap-1 hover:text-[#1A120B]"
                    >
                      Organization <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3.5 font-medium">Owner</th>
                  <th className="px-4 py-3.5 font-medium">Plan</th>
                  <th className="px-4 py-3.5 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("usersCount")}
                      className="inline-flex items-center gap-1 hover:text-[#1A120B]"
                    >
                      Users <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3.5 font-medium">Products</th>
                  <th className="px-4 py-3.5 font-medium">Warehouses</th>
                  <th className="px-4 py-3.5 font-medium">Status</th>
                  <th className="px-4 py-3.5 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("registeredAt")}
                      className="inline-flex items-center gap-1 hover:text-[#1A120B]"
                    >
                      Registered <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {paginatedOrgs.map((org) => (
                  <tr key={org.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1A120B] text-xs font-semibold text-white">
                          {org.initials}
                        </span>
                        <div>
                          <Link
                            href={`/dashboard/super-admin/organizations/${org.id}`}
                            className="font-semibold text-[#1A120B] hover:text-[#3C2A21] hover:underline"
                          >
                            {org.name}
                          </Link>
                          <p className="text-[11px] text-slate-400">{org.industry}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-[#1A120B]">{org.ownerName}</p>
                      <p className="text-[11px] text-slate-500">{org.ownerEmail}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={org.planName} />
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-700">
                      {formatNumber(org.usersCount)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {formatNumber(org.productsCount)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {formatNumber(org.warehousesCount)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={org.status} />
                    </td>
                    <td className="px-4 py-3.5 text-slate-500">
                      {formatDate(org.registeredAt)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/dashboard/super-admin/organizations/${org.id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D5CEA3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
                        >
                          <Eye className="h-3 w-3" />
                          View
                        </Link>
                        <Link
                          href={`/dashboard/super-admin/audit-logs?org=${encodeURIComponent(org.name)}`}
                          title="View activity"
                          className="inline-flex items-center gap-1 rounded-md border border-[#D5CEA3] bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-[#FAF8F2]"
                        >
                          <ScrollText className="h-3 w-3" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setConfirmOrg(org)}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            org.status === "suspended"
                              ? "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                          }`}
                        >
                          {org.status === "suspended" ? (
                            <>
                              <PlayCircle className="h-3 w-3" />
                              Reactivate
                            </>
                          ) : (
                            <>
                              <PauseCircle className="h-3 w-3" />
                              Suspend
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PaginationControls
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={filteredOrgs.length}
            pageSize={PAGE_SIZE}
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmOrg)}
        title={
          confirmOrg?.status === "suspended"
            ? `Reactivate ${confirmOrg.name}?`
            : `Suspend ${confirmOrg?.name}?`
        }
        description={
          confirmOrg?.status === "suspended"
            ? "Restoring this organization will re-enable workspace access for all active members."
            : "Suspending this organization will temporarily block tenant access until reactivated."
        }
        confirmLabel={
          confirmOrg?.status === "suspended"
            ? "Reactivate Organization"
            : "Suspend Organization"
        }
        confirmTone={confirmOrg?.status === "suspended" ? "primary" : "danger"}
        onConfirm={() => {
          if (confirmOrg) toggleOrganizationStatus(confirmOrg.id);
        }}
        onClose={() => setConfirmOrg(null)}
      />
    </div>
  );
}
