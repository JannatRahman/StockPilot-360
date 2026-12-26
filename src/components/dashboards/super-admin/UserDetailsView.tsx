"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Building2,
  Calendar,
  Clock,
  Mail,
  UserCheck,
  UserMinus,
} from "lucide-react";
import { useSuperAdmin } from "@/components/dashboards/super-admin/SuperAdminContext";
import {
  ConfirmDialog,
  EmptyState,
  PageHeader,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/super-admin/ui";

export function UserDetailsView({ userId }: { userId: string }) {
  const { users, auditLogs, toggleUserStatus } = useSuperAdmin();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const user = users.find((u) => u.id === userId);

  const userActivities = useMemo(() => {
    if (!user) return [];
    const orgIds = new Set(user.memberships.map((m) => m.organizationId));
    return auditLogs
      .filter(
        (log) =>
          log.actorEmail === user.email ||
          (log.organizationId && orgIds.has(log.organizationId))
      )
      .slice(0, 6);
  }, [user, auditLogs]);

  if (!user) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="User Not Found"
          backHref="/dashboard/super-admin/users"
          backLabel="Back to Users"
        />
        <EmptyState
          title="Platform user not found"
          description={`No user record matched ID "${userId}".`}
          action={
            <Link
              href="/dashboard/super-admin/users"
              className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
            >
              Return to Users
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={user.name}
        description={`${user.email} • User ID: ${user.id}`}
        backHref="/dashboard/super-admin/users"
        backLabel="Back to Users"
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge status={user.status} />
            <Link
              href={`/dashboard/super-admin/organizations/${user.primaryOrgId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-white px-3.5 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
            >
              <Building2 className="h-3.5 w-3.5 text-[#3C2A21]" />
              View Organization
            </Link>
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-white ${
                user.status === "active"
                  ? "bg-rose-600 hover:bg-rose-700"
                  : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              {user.status === "active" ? (
                <>
                  <UserMinus className="h-3.5 w-3.5" />
                  Deactivate Account
                </>
              ) : (
                <>
                  <UserCheck className="h-3.5 w-3.5" />
                  Activate Account
                </>
              )}
            </button>
          </div>
        }
      />

      {/* User Information */}
      <section className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#1A120B] text-lg font-bold text-white">
            {user.avatarInitials}
          </div>
          <div className="grid flex-1 grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-slate-500">Email Address</p>
              <p className="mt-1 flex items-center gap-1.5 font-medium text-[#1A120B]">
                <Mail className="h-3.5 w-3.5 text-[#3C2A21]" />
                {user.email}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Primary Role</p>
              <p className="mt-1 font-medium text-[#1A120B]">{user.primaryRole}</p>
            </div>
            <div>
              <p className="text-slate-500">Registered Date</p>
              <p className="mt-1 flex items-center gap-1.5 font-medium text-[#1A120B]">
                <Calendar className="h-3.5 w-3.5 text-[#3C2A21]" />
                {formatDate(user.registeredAt)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Last Active</p>
              <p className="mt-1 flex items-center gap-1.5 font-medium text-[#1A120B]">
                <Clock className="h-3.5 w-3.5 text-[#3C2A21]" />
                {formatDate(user.lastActiveAt)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Organization Memberships + Activity */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="border-b border-[#D5CEA3] px-5 py-4">
            <h2 className="text-sm font-semibold text-[#1A120B]">
              Organization Memberships
            </h2>
            <p className="text-xs text-slate-500">
              All StockPilot 360 workspaces this user belongs to
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Organization</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {user.memberships.map((membership) => (
                  <tr key={membership.organizationId} className="hover:bg-[#FAF8F2]">
                    <td className="px-5 py-3 font-semibold text-[#1A120B]">
                      <Link
                        href={`/dashboard/super-admin/organizations/${membership.organizationId}`}
                        className="hover:text-[#3C2A21] hover:underline"
                      >
                        {membership.organizationName}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{membership.role}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={membership.status} />
                    </td>
                    <td className="px-5 py-3 text-slate-500">
                      {formatDate(membership.joinedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#3C2A21]" />
            <h2 className="text-sm font-semibold text-[#1A120B]">
              Activity Overview
            </h2>
          </div>
          {userActivities.length === 0 ? (
            <p className="text-xs text-slate-500">
              No recent platform activity recorded for this user.
            </p>
          ) : (
            <div className="space-y-3">
              {userActivities.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-[#D5CEA3]/70 bg-[#FAF8F2] p-3 text-xs"
                >
                  <p className="font-medium text-[#1A120B]">{item.description}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {item.organizationName ?? "Platform"} • {item.timestamp}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={confirmOpen}
        title={
          user.status === "active"
            ? `Deactivate ${user.name}?`
            : `Activate ${user.name}?`
        }
        description={
          user.status === "active"
            ? "Deactivating this user will prevent them from signing in across all organizations."
            : "Activating this user will restore their access."
        }
        confirmLabel={
          user.status === "active" ? "Deactivate Account" : "Activate Account"
        }
        confirmTone={user.status === "active" ? "danger" : "primary"}
        onConfirm={() => toggleUserStatus(user.id)}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}
