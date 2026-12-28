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
} from "@/components/dashboards/super-admin/ui";
import { ChartCard } from "@/components/dashboards/super-admin/PlatformCharts";
import { RoleDistributionChart } from "@/components/dashboards/admin/AdminCharts";
import { OWNER_ROLE_DEFINITIONS } from "@/data/owner/workspace";
import {
  LiveDataStatusStrip,
  useLiveApiQuery,
} from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

interface LiveRolesCountResponse {
  items: Array<{ id: string }>;
  total: number;
}

export default function AdminDashboardPage() {
  const organization = useOrganization();
  const liveRoles = useLiveApiQuery<LiveRolesCountResponse>(
    organization.organizationId
      ? `/api/v1/roles?organizationId=${encodeURIComponent(organization.organizationId)}`
      : null,
  );
  const {
    orgName,
    planLimits,
    members,
    invitations,
    activities,
    notifications,
    unreadCount,
  } = useAdmin();

  const activeMembers = members.filter((m) => m.status === "active").length;
  const pendingInvites = useMemo(
    () => invitations.filter((i) => i.status === "pending"),
    [invitations]
  );

  const roleDistribution = useMemo(() => {
    return OWNER_ROLE_DEFINITIONS.map((def) => ({
      role: def.name,
      count: members.filter((m) => m.role === def.name).length,
    })).filter((r) => r.count > 0);
  }, [members]);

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
            {liveRoles.data?.total ?? 0} live roles
          </span>
        </div>
        <LiveDataStatusStrip
          label="organization roles"
          loading={organization.loading || liveRoles.loading}
          error={organization.error || liveRoles.error}
          empty={
            !organization.loading &&
            !liveRoles.loading &&
            !organization.error &&
            !liveRoles.error &&
            (liveRoles.data?.total ?? 0) === 0
          }
          organizationName={organization.organization?.name}
          onRefresh={() => {
            organization.refetch();
            liveRoles.refetch();
          }}
          emptyMessage="No live roles were returned for this organization."
        />
      </section>

      {/* 8 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Members"
          value={members.length}
          icon={Users}
          subtitle={`of ${planLimits.maxUsers} workspace seats`}
        />
        <KpiCard
          title="Active Members"
          value={activeMembers}
          icon={UserCheck}
          subtitle={`${members.length - activeMembers} inactive`}
        />
        <KpiCard
          title="Pending Invitations"
          value={pendingInvites.length}
          icon={Mail}
          subtitle="awaiting acceptance"
        />
        <KpiCard
          title="Total Roles"
          value={OWNER_ROLE_DEFINITIONS.length}
          icon={Shield}
          subtitle="predefined organization roles"
        />
        <KpiCard
          title="Pending Approvals"
          value={planLimits.pendingApprovalsCount}
          icon={CheckSquare}
          subtitle="awaiting Owner review"
        />
        <KpiCard
          title="Low Stock Alerts"
          value={planLimits.lowStockAlertsCount}
          icon={AlertTriangle}
          subtitle="operational awareness"
        />
        <KpiCard
          title="Recent Activities"
          value={activities.length}
          icon={Activity}
          subtitle="logged admin events"
        />
        <KpiCard
          title="System Notifications"
          value={unreadCount}
          icon={Bell}
          subtitle={`${notifications.length} total alerts`}
        />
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
            <RoleDistributionChart data={roleDistribution} />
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
              No pending workspace invitations.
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
                    {inv.role} • Sent {formatDate(inv.sentAt)}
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
                Recent Member Activities
              </h2>
              <p className="text-xs text-slate-500">
                Latest administrative and membership events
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
            {activities.slice(0, 4).map((act) => (
              <div
                key={act.id}
                className="flex items-start gap-3 rounded-lg border border-[#D5CEA3]/70 bg-[#FAF8F2] p-3 text-xs"
              >
                <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3C2A21]" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[#1A120B]">{act.activity}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {act.performedBy} • {act.timestamp.slice(0, 10)}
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
            {notifications.slice(0, 4).map((not) => (
              <Link
                key={not.id}
                href={not.href}
                className={`block rounded-lg border p-3 text-xs transition-colors hover:bg-[#FAF8F2] ${
                  not.read
                    ? "border-[#D5CEA3]/70 bg-white"
                    : "border-[#D5CEA3] bg-[#D5CEA3]/25"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#1A120B]">
                    {not.title}
                  </span>
                  <StatusBadge
                    status={not.priority === "important" ? "warning" : "info"}
                    label={not.category}
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  {not.description}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
