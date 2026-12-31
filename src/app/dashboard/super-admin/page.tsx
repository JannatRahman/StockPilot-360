"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  DollarSign,
  Layers,
  PauseCircle,
  ScrollText,
  TrendingUp,
  Users,
} from "lucide-react";
import { useSuperAdmin } from "@/components/dashboards/super-admin/SuperAdminContext";
import {
  KpiCard,
  PageHeader,
  StatusBadge,
  formatCurrency,
  formatDate,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import {
  ChartCard,
  OrganizationGrowthChart,
  OrganizationStatusChart,
  SubscriptionDistributionChart,
  UserGrowthChart,
} from "@/components/dashboards/super-admin/PlatformCharts";
import { MONTHLY_PLATFORM_METRICS } from "@/data/super-admin/analytics";
import { RECENT_SUBSCRIPTION_ACTIVITIES } from "@/data/super-admin/subscriptions";
import { RECENT_PLATFORM_ACTIVITY } from "@/data/super-admin/audit-logs";

type DateRangeOption = "6m" | "12m" | "q4";

export default function SuperAdminDashboardPage() {
  const { organizations, plans, subscriptions, users } = useSuperAdmin();
  const [dateRange, setDateRange] = useState<DateRangeOption>("12m");

  const todayFormatted = useMemo(
    () =>
      new Date("2026-12-25T00:00:00").toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
    []
  );

  const metrics = useMemo(() => {
    const totalOrgs = organizations.length;
    const activeOrgs = organizations.filter((o) => o.status === "active").length;
    const suspendedOrgs = organizations.filter((o) => o.status === "suspended").length;
    const trialOrgs = organizations.filter((o) => o.status === "trial").length;
    const totalUsers = organizations.reduce((acc, o) => acc + o.usersCount, 0) + users.length - 12;
    const activeSubscriptions = subscriptions.filter((s) => s.status === "active").length;
    const mrr = subscriptions
      .filter((s) => s.status === "active")
      .reduce((acc, s) => acc + s.mrrContribution, 0);

    return {
      totalOrgs,
      activeOrgs,
      suspendedOrgs,
      trialOrgs,
      totalUsers,
      activeSubscriptions,
      mrr,
    };
  }, [organizations, subscriptions, users]);

  const chartData = useMemo(() => {
    if (dateRange === "6m") return MONTHLY_PLATFORM_METRICS.slice(-6);
    if (dateRange === "q4") return MONTHLY_PLATFORM_METRICS.slice(-3);
    return MONTHLY_PLATFORM_METRICS;
  }, [dateRange]);

  const subscriptionDistribution = useMemo(() => {
    return plans.map((plan) => ({
      name: plan.name,
      value: organizations.filter((o) => o.planId === plan.id).length,
    }));
  }, [organizations, plans]);

  const organizationStatusData = useMemo(
    () => [
      {
        name: "Active",
        count: organizations.filter((o) => o.status === "active").length,
        fill: "#10B981",
      },
      {
        name: "Trial",
        count: organizations.filter((o) => o.status === "trial").length,
        fill: "#3C2A21",
      },
      {
        name: "Suspended",
        count: organizations.filter((o) => o.status === "suspended").length,
        fill: "#F43F5E",
      },
    ],
    [organizations]
  );

  const recentOrganizations = useMemo(
    () =>
      [...organizations]
        .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt))
        .slice(0, 5),
    [organizations]
  );

  const orgsNearingLimits = useMemo(() => {
    return organizations
      .map((org) => {
        const plan = plans.find((p) => p.id === org.planId);
        if (!plan) return null;

        const checks = [
          {
            metric: "Users",
            used: org.usersCount,
            limit: plan.maxUsers,
            pct: Math.round((org.usersCount / plan.maxUsers) * 100),
          },
          {
            metric: "Products",
            used: org.productsCount,
            limit: plan.maxProducts,
            pct: Math.round((org.productsCount / plan.maxProducts) * 100),
          },
          {
            metric: "Warehouses",
            used: org.warehousesCount,
            limit: plan.maxWarehouses,
            pct: Math.round((org.warehousesCount / plan.maxWarehouses) * 100),
          },
          {
            metric: "Storage (GB)",
            used: Math.round(org.storageUsedGb),
            limit: plan.maxStorageGb,
            pct: Math.round((org.storageUsedGb / plan.maxStorageGb) * 100),
          },
        ];

        const highest = checks.sort((a, b) => b.pct - a.pct)[0];
        if (!highest || highest.pct < 80) return null;
        return { org, highest };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => b.highest.pct - a.highest.pct);
  }, [organizations, plans]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Demo overview of platform organizations, users, subscriptions, and activity. No platform-wide live data API is available."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-white px-3 py-1.5 text-xs font-medium text-slate-600">
              <Calendar className="h-3.5 w-3.5 text-[#3C2A21]" />
              {todayFormatted}
            </span>
            <select
              aria-label="Select dashboard date range"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRangeOption)}
              className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-1.5 text-xs font-medium text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
            >
              <option value="12m">Last 12 Months</option>
              <option value="6m">Last 6 Months</option>
              <option value="q4">Q4 2026</option>
            </select>
          </div>
        }
      />

      {/* 8 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Organizations"
          value={formatNumber(metrics.totalOrgs)}
          icon={Building2}
          delta="+25%"
          trend="up"
          subtitle="vs previous quarter"
        />
        <KpiCard
          title="Active Organizations"
          value={formatNumber(metrics.activeOrgs)}
          icon={CheckCircle2}
          delta="+14.2%"
          trend="up"
          subtitle="operating workspaces"
        />
        <KpiCard
          title="Suspended Organizations"
          value={formatNumber(metrics.suspendedOrgs)}
          icon={PauseCircle}
          delta="+1"
          trend="down"
          subtitle="requires billing review"
        />
        <KpiCard
          title="Total Platform Users"
          value={formatNumber(metrics.totalUsers)}
          icon={Users}
          delta="+11.8%"
          trend="up"
          subtitle="across all tenants"
        />
        <KpiCard
          title="Active Subscriptions"
          value={formatNumber(metrics.activeSubscriptions)}
          icon={CreditCard}
          delta="+9.1%"
          trend="up"
          subtitle="paid & free active"
        />
        <KpiCard
          title="Trial Organizations"
          value={formatNumber(metrics.trialOrgs)}
          icon={Clock}
          delta="2 active"
          trend="neutral"
          subtitle="14-day evaluation"
        />
        <KpiCard
          title="Monthly Recurring Revenue"
          value={formatCurrency(metrics.mrr)}
          icon={DollarSign}
          delta="+16.7%"
          trend="up"
          subtitle="vs last month"
        />
        <KpiCard
          title="Platform Growth"
          value="+18.4%"
          icon={TrendingUp}
          delta="+3.2%"
          trend="up"
          subtitle="net tenant expansion"
        />
      </section>

      {/* Quick Actions */}
      <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#1A120B]">Quick Actions</h2>
            <p className="text-xs text-slate-500">
              Jump directly to core platform administration workflows.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/super-admin/organizations"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3C2A21]"
            >
              <Building2 className="h-3.5 w-3.5" />
              View Organizations
            </Link>
            <Link
              href="/dashboard/super-admin/subscriptions"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] transition-colors hover:bg-[#D5CEA3]/50"
            >
              <CreditCard className="h-3.5 w-3.5 text-[#3C2A21]" />
              Manage Subscriptions
            </Link>
            <Link
              href="/dashboard/super-admin/plans"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] transition-colors hover:bg-[#D5CEA3]/50"
            >
              <Layers className="h-3.5 w-3.5 text-[#3C2A21]" />
              Manage Plans
            </Link>
            <Link
              href="/dashboard/super-admin/users"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] transition-colors hover:bg-[#D5CEA3]/50"
            >
              <Users className="h-3.5 w-3.5 text-[#3C2A21]" />
              View Platform Users
            </Link>
            <Link
              href="/dashboard/super-admin/audit-logs"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] transition-colors hover:bg-[#D5CEA3]/50"
            >
              <ScrollText className="h-3.5 w-3.5 text-[#3C2A21]" />
              View Audit Logs
            </Link>
          </div>
        </div>
      </section>

      {/* 4 Charts */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Organization Growth"
          subtitle="Cumulative registered organizations over time"
        >
          <OrganizationGrowthChart data={chartData} />
        </ChartCard>
        <ChartCard
          title="Subscription Distribution"
          subtitle="Active organizations segmented by plan tier"
        >
          <SubscriptionDistributionChart data={subscriptionDistribution} />
        </ChartCard>
        <ChartCard
          title="Platform User Growth"
          subtitle="Monthly cumulative registered platform users"
        >
          <UserGrowthChart data={chartData} />
        </ChartCard>
        <ChartCard
          title="Organization Status"
          subtitle="Active, trial, and suspended organization breakdown"
        >
          <OrganizationStatusChart data={organizationStatusData} />
        </ChartCard>
      </section>

      {/* Recent Organizations + Organizations Nearing Limits */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2 rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#D5CEA3] px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Recent Organizations
              </h2>
              <p className="text-xs text-slate-500">
                Latest workspaces registered on StockPilot 360
              </p>
            </div>
            <Link
              href="/dashboard/super-admin/organizations"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#3C2A21] hover:text-[#1A120B]"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Organization</th>
                  <th className="px-4 py-3 font-medium">Owner</th>
                  <th className="px-4 py-3 font-medium">Registered</th>
                  <th className="px-4 py-3 font-medium">Plan</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {recentOrganizations.map((org) => (
                  <tr key={org.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-5 py-3 font-medium text-[#1A120B]">
                      {org.name}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{org.ownerName}</td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatDate(org.registeredAt)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={org.planName} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={org.status} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        href={`/dashboard/super-admin/organizations/${org.id}`}
                        className="font-medium text-[#3C2A21] hover:text-[#1A120B] hover:underline"
                      >
                        Details
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Organizations Nearing Limits
              </h2>
              <p className="text-xs text-slate-500">
                Tenants at 80%+ of plan capacity
              </p>
            </div>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <div className="space-y-3">
            {orgsNearingLimits.map(({ org, highest }) => (
              <div
                key={org.id}
                className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href={`/dashboard/super-admin/organizations/${org.id}`}
                    className="text-xs font-semibold text-[#1A120B] hover:text-[#3C2A21] hover:underline"
                  >
                    {org.name}
                  </Link>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      highest.pct >= 95
                        ? "bg-rose-100 text-rose-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {highest.pct}% {highest.metric}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {formatNumber(highest.used)} of {formatNumber(highest.limit)}{" "}
                  {highest.metric.toLowerCase()} used ({org.planName} plan)
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recent Subscription Activities + Recent Platform Activity */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#D5CEA3] px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Recent Subscription Activities
              </h2>
              <p className="text-xs text-slate-500">
                Upgrades, renewals, and trial starts
              </p>
            </div>
            <Link
              href="/dashboard/super-admin/subscriptions"
              className="text-xs font-medium text-[#3C2A21] hover:text-[#1A120B]"
            >
              Manage
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Organization</th>
                  <th className="px-4 py-3 font-medium">Previous</th>
                  <th className="px-4 py-3 font-medium">Current</th>
                  <th className="px-4 py-3 font-medium">Activity</th>
                  <th className="px-5 py-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {RECENT_SUBSCRIPTION_ACTIVITIES.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-5 py-3 font-medium text-[#1A120B]">
                      <Link
                        href={`/dashboard/super-admin/organizations/${item.organizationId}`}
                        className="hover:text-[#3C2A21] hover:underline"
                      >
                        {item.organizationName}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{item.previousPlan}</td>
                    <td className="px-4 py-3 font-medium text-[#1A120B]">
                      {item.currentPlan}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={
                          item.activityType === "Cancelled"
                            ? "cancelled"
                            : item.activityType === "Trial Started"
                            ? "trial"
                            : "active"
                        }
                        label={item.activityType}
                      />
                    </td>
                    <td className="px-5 py-3 text-slate-500">
                      {formatDate(item.date)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Recent Platform Activity
              </h2>
              <p className="text-xs text-slate-500">
                Latest administrative and tenant lifecycle events
              </p>
            </div>
            <Link
              href="/dashboard/super-admin/audit-logs"
              className="text-xs font-medium text-[#3C2A21] hover:text-[#1A120B]"
            >
              Audit Logs
            </Link>
          </div>
          <div className="space-y-3">
            {RECENT_PLATFORM_ACTIVITY.map((event) => (
              <div
                key={event.id}
                className="flex items-start gap-3 rounded-lg border border-[#D5CEA3]/70 bg-[#FAF8F2] p-3"
              >
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#3C2A21] shadow-2xs">
                  <Activity className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#1A120B]">
                      {event.title}
                    </p>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {event.timestamp}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{event.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
