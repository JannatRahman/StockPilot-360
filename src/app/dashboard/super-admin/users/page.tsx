"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Eye,
  RotateCcw,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { useSuperAdmin } from "@/components/dashboards/super-admin/SuperAdminContext";
import {
  ConfirmDialog,
  EmptyState,
  KpiCard,
  PageHeader,
  PaginationControls,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/super-admin/ui";
import type { PlatformUser } from "@/types/super-admin";

const PAGE_SIZE = 7;

export default function PlatformUsersPage() {
  const { users, organizations, toggleUserStatus } = useSuperAdmin();

  const [search, setSearch] = useState("");
  const [orgFilter, setOrgFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [confirmUser, setConfirmUser] = useState<PlatformUser | null>(null);

  const summary = useMemo(() => {
    const active = users.filter((u) => u.status === "active").length;
    const inactive = users.filter((u) => u.status === "inactive").length;
    const newlyRegistered = users.filter(
      (u) => u.registeredAt >= "2026-12-01"
    ).length;
    return {
      total: users.length,
      active,
      inactive,
      newlyRegistered,
    };
  }, [users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const matchesSearch =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q);
      const matchesOrg =
        orgFilter === "all" ||
        u.memberships.some((m) => m.organizationId === orgFilter);
      const matchesStatus =
        statusFilter === "all" || u.status === statusFilter;
      const matchesDate = !dateFilter || u.registeredAt >= dateFilter;
      return matchesSearch && matchesOrg && matchesStatus && matchesDate;
    });
  }, [users, search, orgFilter, statusFilter, dateFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const resetFilters = () => {
    setSearch("");
    setOrgFilter("all");
    setStatusFilter("all");
    setDateFilter("");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Users"
        description="Demo user directory. Available user and membership APIs are organization-scoped and cannot supply a platform-wide account list."
        badge={`${users.length} Listed`}
      />

      {/* Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard title="Total Users" value={summary.total} icon={Users} />
        <KpiCard title="Active Users" value={summary.active} icon={UserCheck} />
        <KpiCard
          title="Inactive Users"
          value={summary.inactive}
          icon={UserMinus}
        />
        <KpiCard
          title="Newly Registered (Dec)"
          value={summary.newlyRegistered}
          icon={UserPlus}
        />
      </section>

      {/* Search & Filters */}
      <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by user name or email..."
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pl-9 pr-3 text-xs text-[#1A120B] placeholder:text-slate-400 focus:border-[#3C2A21] focus:bg-white focus:outline-none"
            />
          </div>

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

          <select
            aria-label="Filter by account status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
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
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D5CEA3] bg-white px-2.5 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      {paginated.length === 0 ? (
        <EmptyState
          title="No users match your filters"
          description="Try clearing or adjusting your search query or status filter."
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
                  <th className="px-5 py-3.5 font-medium">User</th>
                  <th className="px-4 py-3.5 font-medium">Organization</th>
                  <th className="px-4 py-3.5 font-medium">Role</th>
                  <th className="px-4 py-3.5 font-medium">Status</th>
                  <th className="px-4 py-3.5 font-medium">Registered</th>
                  <th className="px-4 py-3.5 font-medium">Last Active</th>
                  <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {paginated.map((user) => (
                  <tr key={user.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#D5CEA3] text-xs font-semibold text-[#1A120B]">
                          {user.avatarInitials}
                        </span>
                        <div>
                          <Link
                            href={`/dashboard/super-admin/users/${user.id}`}
                            className="font-semibold text-[#1A120B] hover:text-[#3C2A21] hover:underline"
                          >
                            {user.name}
                          </Link>
                          <p className="text-[11px] text-slate-500">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/dashboard/super-admin/organizations/${user.primaryOrgId}`}
                        className="inline-flex items-center gap-1 font-medium text-[#3C2A21] hover:underline"
                      >
                        <Building2 className="h-3 w-3" />
                        {user.primaryOrgName}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {user.primaryRole}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={user.status} />
                    </td>
                    <td className="px-4 py-3.5 text-slate-500">
                      {formatDate(user.registeredAt)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-500">
                      {formatDate(user.lastActiveAt)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/dashboard/super-admin/users/${user.id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D5CEA3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
                        >
                          <Eye className="h-3 w-3" />
                          Details
                        </Link>
                        <button
                          type="button"
                          onClick={() => setConfirmUser(user)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                            user.status === "active"
                              ? "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                              : "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          }`}
                        >
                          {user.status === "active" ? "Deactivate" : "Activate"}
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
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmUser)}
        title={
          confirmUser?.status === "active"
            ? `Deactivate ${confirmUser.name}?`
            : `Activate ${confirmUser?.name}?`
        }
        description={
          confirmUser?.status === "active"
            ? "Deactivating this account revokes platform sign-in access across associated organizations."
            : "Activating this account restores platform sign-in access."
        }
        confirmLabel={
          confirmUser?.status === "active"
            ? "Deactivate User"
            : "Activate User"
        }
        confirmTone={confirmUser?.status === "active" ? "danger" : "primary"}
        onConfirm={() => {
          if (confirmUser) toggleUserStatus(confirmUser.id);
        }}
        onClose={() => setConfirmUser(null)}
      />
    </div>
  );
}
