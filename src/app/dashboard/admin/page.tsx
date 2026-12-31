"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckSquare,
  Mail,
  Settings,
  Shield,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useAdmin } from "@/components/dashboards/admin/AdminContext";
import {
  KpiCard,
  PageHeader,
  StatusBadge,
  formatDate,
  ChartCard,
} from "@/components/dashboards/admin/AdminUi";
import { RoleDistributionChart } from "@/components/dashboards/admin/AdminCharts";
import { useOrganization } from "@/hooks/use-organization";
import { useAdminReadQuery } from "@/hooks/use-admin-read-query";
import { getAdminAnalytics, listAdminNotifications, listAllAdminAuditLogs } from "@/lib/admin-read-api";

export default function AdminDashboardPage() {
  const organization = useOrganization();
  const analyticsQuery = useAdminReadQuery("dashboard-analytics", getAdminAnalytics);
  const auditQuery = useAdminReadQuery("dashboard-audit", listAllAdminAuditLogs);
  const notificationQuery = useAdminReadQuery("dashboard-notifications", listAdminNotifications);
  const { apiMembers: members, apiInvitations: invitations, apiRoles, apiLoading, apiError, reloadApiData } = useAdmin();
  const membershipReady = !apiLoading && !apiError;
  const orgName = organization.organization?.name ?? "the selected organization";
  const activities = auditQuery.data ?? [];
  const notifications = notificationQuery.data?.items ?? [];

  const activeMembers = members.filter((m) => m.apiStatus === "ACTIVE").length;
  const pendingInvites = useMemo(
    () => invitations.filter((i) => i.apiStatus === "PENDING"),
    [invitations]
  );

  const roleDistribution = useMemo(() => {
    return apiRoles.map((role) => ({ role: role.name, count: members.filter((member) => member.roles.some((assigned) => assigned.id === role.id)).length })).filter((role) => role.count > 0);
  }, [apiRoles, members]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organization Administration"
        description={`Day-to-day user, role, invitation, and administrative overview for ${orgName}.`}
        badge="Admin Workspace"
      />

      <section className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            Live Organization Snapshot
          </h2>
          <span className="text-xs text-slate-500 dark:text-[#BDB5AA]">
            {apiRoles.length} live roles
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 text-xs"><span className="text-slate-500">Organization-scoped API data</span><button type="button" onClick={() => { organization.refetch(); reloadApiData(); analyticsQuery.refetch(); auditQuery.refetch(); notificationQuery.refetch(); }} className="rounded border px-3 py-1">Refresh overview</button></div>
        {(organization.error || apiError || analyticsQuery.error || auditQuery.error || notificationQuery.error) && <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{organization.error || apiError || analyticsQuery.error || auditQuery.error || notificationQuery.error}</p>}
        {(organization.loading || apiLoading || analyticsQuery.loading || auditQuery.loading || notificationQuery.loading) && <p className="mt-3 text-xs text-slate-500">Loading organization overview…</p>}
      </section>

      {/* 8 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Members"
          value={membershipReady ? members.length : "—"}
          icon={Users}
          subtitle="organization memberships"
        />
        <KpiCard
          title="Active Members"
          value={membershipReady ? activeMembers : "—"}
          icon={UserCheck}
          subtitle={`${members.filter((member) => member.apiStatus === "SUSPENDED").length} suspended`}
        />
        <KpiCard
          title="Pending Invitations"
          value={membershipReady ? pendingInvites.length : "—"}
          icon={Mail}
          subtitle="awaiting acceptance"
        />
        <KpiCard
          title="Total Roles"
          value={membershipReady ? apiRoles.length : "—"}
          icon={Shield}
          subtitle="organization roles"
        />
        <KpiCard
          title="Products"
          value={analyticsQuery.data?.counts.products ?? "—"}
          icon={CheckSquare}
          subtitle="organization product records"
        />
        <KpiCard
          title="Warehouses"
          value={analyticsQuery.data?.counts.warehouses ?? "—"}
          icon={AlertTriangle}
          subtitle="organization warehouse records"
        />
        <KpiCard
          title="Open Purchase Orders"
          value={analyticsQuery.data?.counts.openPurchaseOrders ?? "—"}
          icon={Activity}
          subtitle="backend-reported count"
        />
        <KpiCard
          title="Suppliers"
          value={analyticsQuery.data?.counts.suppliers ?? "—"}
          icon={Bell}
          subtitle="organization supplier records"
        />
        <KpiCard title="Open Sales Orders" value={analyticsQuery.data?.counts.openSalesOrders ?? "—"} icon={Mail} subtitle="backend-reported count" />
      </section>

      {/* Quick Actions */}
      <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#1A120B]">Quick Actions</h2>
            <p className="text-xs text-slate-500">
              Jump directly to core administrative workflows.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/admin/invitations"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3C2A21]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Invite a Member
            </Link>
            <Link
              href="/dashboard/admin/users"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#D5CEA3]/50"
            >
              <Users className="h-3.5 w-3.5 text-[#3C2A21]" />
              View All Users
            </Link>
            <Link
              href="/dashboard/admin/roles"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#D5CEA3]/50"
            >
              <Shield className="h-3.5 w-3.5 text-[#3C2A21]" />
              Manage Roles
            </Link>
            <Link
              href="/dashboard/admin/activity"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#D5CEA3]/50"
            >
              <Activity className="h-3.5 w-3.5 text-[#3C2A21]" />
              Review Activity
            </Link>
            <Link
              href="/dashboard/admin/notifications"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#D5CEA3]/50"
            >
              <Bell className="h-3.5 w-3.5 text-[#3C2A21]" />
              Notifications
            </Link>
            <Link
              href="/dashboard/admin/settings"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#D5CEA3]/50"
            >
              <Settings className="h-3.5 w-3.5 text-[#3C2A21]" />
              Operational Settings
            </Link>
          </div>
        </div>
      </section>

      {/* Role Distribution Chart + Pending Invitations */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ChartCard
            title="User Role Distribution"
            subtitle="Current organization members grouped by assigned role"
          >
            {roleDistribution.length ? <RoleDistributionChart data={roleDistribution} /> : <p className="p-8 text-center text-xs text-slate-500">{membershipReady ? "No role assignments were returned." : "Role distribution is unavailable until organization data loads."}</p>}
          </ChartCard>
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Pending Invitations
              </h2>
              <p className="text-xs text-slate-500">Newly invited members</p>
            </div>
            <Link
              href="/dashboard/admin/invitations"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#3C2A21] hover:underline"
            >
              Manage <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {pendingInvites.length === 0 ? (
            <p className="text-xs text-slate-500">
              {membershipReady ? "No pending organization invitations." : "Invitation data is unavailable."}
            </p>
          ) : (
            <div className="space-y-2.5">
              {pendingInvites.slice(0, 4).map((inv) => (
                <div
                  key={inv.id}
                  className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold text-[#1A120B]">
                      {inv.email}
                    </span>
                    <StatusBadge status="trial" label="Pending" />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {inv.role?.name ?? "Role unavailable"} · Created {formatDate(inv.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Recent Member Activities + Administrative Notifications */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Recent Audit Events
              </h2>
              <p className="text-xs text-slate-500">
                Latest organization audit records
              </p>
            </div>
            <Link
              href="/dashboard/admin/activity"
              className="text-xs font-medium text-[#3C2A21] hover:underline"
            >
              View all
            </Link>
          </div>
          <div className="space-y-3">
            {activities.length === 0 ? <p className="text-xs text-slate-500">{auditQuery.loading ? "Loading audit history…" : auditQuery.error ? "Audit history is unavailable." : "No audit events were returned."}</p> : activities.slice(0, 4).map((act) => (
              <div
                key={act.id}
                className="flex items-start gap-3 rounded-lg border border-[#D5CEA3]/70 bg-[#FAF8F2] p-3 text-xs"
              >
                <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3C2A21]" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[#1A120B]">{act.action}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {act.actor?.name || act.actor?.email || "Unknown actor"} · {act.createdAt.slice(0, 10)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Administrative Notifications
              </h2>
              <p className="text-xs text-slate-500">
                Important alerts for organization administrators
              </p>
            </div>
            <Link
              href="/dashboard/admin/notifications"
              className="text-xs font-medium text-[#3C2A21] hover:underline"
            >
              Open Center
            </Link>
          </div>
          <div className="space-y-2.5">
            {notifications.length === 0 ? <p className="text-xs text-slate-500">{notificationQuery.loading ? "Loading notification summaries…" : notificationQuery.error ? "Notification summaries are unavailable." : "No notification summaries were returned."}</p> : notifications.slice(0, 4).map((not) => (
              <div key={not.id} className="block rounded-lg border border-[#D5CEA3]/70 bg-white p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#1A120B]">
                    {not.title}
                  </span>
                  <StatusBadge
                    status={not.severity === "WARNING" ? "warning" : "info"}
                    label={not.category}
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  {not.message}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
