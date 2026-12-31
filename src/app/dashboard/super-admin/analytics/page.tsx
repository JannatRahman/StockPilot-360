"use client";

import React, { useMemo, useState } from "react";
import {
  Building2,
  Clock,
  CreditCard,
  DollarSign,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { useSuperAdmin } from "@/components/dashboards/super-admin/SuperAdminContext";
import {
  KpiCard,
  PageHeader,
  formatCurrency,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import {
  ChartCard,
  OrganizationGrowthChart,
  OrganizationStatusChart,
  PlanDistributionBarChart,
  PlatformActivityChart,
  SubscriptionDistributionChart,
  TrialConversionChart,
  UserGrowthChart,
} from "@/components/dashboards/super-admin/PlatformCharts";
import { MONTHLY_PLATFORM_METRICS } from "@/data/super-admin/analytics";

type RangeFilter = "6m" | "12m" | "ytd";
type Granularity = "monthly" | "quarterly";

export default function PlatformAnalyticsPage() {
  const { organizations, plans, subscriptions, users } = useSuperAdmin();
  const [range, setRange] = useState<RangeFilter>("12m");
  const [granularity, setGranularity] = useState<Granularity>("monthly");

  const filteredSeries = useMemo(() => {
    const base =
      range === "6m"
        ? MONTHLY_PLATFORM_METRICS.slice(-6)
        : MONTHLY_PLATFORM_METRICS;

    if (granularity === "monthly") return base;

    const quarters: typeof base = [];
    for (let i = 0; i < base.length; i += 3) {
      const slice = base.slice(i, i + 3);
      if (slice.length === 0) continue;
      const last = slice[slice.length - 1];
      quarters.push({
        month: `Q${Math.floor(i / 3) + 1}`,
        organizations: last.organizations,
        newOrganizations: slice.reduce((a, b) => a + b.newOrganizations, 0),
        users: last.users,
        newUsers: slice.reduce((a, b) => a + b.newUsers, 0),
        mrr: last.mrr,
        activeOrgs: last.activeOrgs,
        suspendedOrgs: last.suspendedOrgs,
        trialConversions: slice.reduce((a, b) => a + b.trialConversions, 0),
        activityCount: slice.reduce((a, b) => a + b.activityCount, 0),
      });
    }
    return quarters;
  }, [range, granularity]);

  const kpis = useMemo(() => {
    const activeSubs = subscriptions.filter((s) => s.status === "active");
    const trialSubs = subscriptions.filter((s) => s.status === "trial");
    const mrr = activeSubs.reduce((acc, s) => acc + s.mrrContribution, 0);
    const totalUsers = organizations.reduce((acc, o) => acc + o.usersCount, 0) + users.length - 12;

    return {
      totalOrgs: organizations.length,
      totalUsers,
      activeSubs: activeSubs.length,
      trialSubs: trialSubs.length,
      mrr,
    };
  }, [organizations, subscriptions, users]);

  const planCounts = useMemo(
    () =>
      plans.map((plan) => ({
        name: plan.name,
        value: organizations.filter((o) => o.planId === plan.id).length,
        count: organizations.filter((o) => o.planId === plan.id).length,
      })),
    [organizations, plans]
  );

  const orgStatusCounts = useMemo(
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Analytics"
        description="Demo platform analytics. The implemented analytics endpoint returns limited counts for one authorized organization, not global platform metrics."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter analytics date range"
              value={range}
              onChange={(e) => setRange(e.target.value as RangeFilter)}
              className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs font-medium text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
            >
              <option value="12m">Last 12 Months</option>
              <option value="6m">Last 6 Months</option>
              <option value="ytd">Year to Date (2026)</option>
            </select>
            <select
              aria-label="Select analytics granularity"
              value={granularity}
              onChange={(e) => setGranularity(e.target.value as Granularity)}
              className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs font-medium text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
            >
              <option value="monthly">Monthly View</option>
              <option value="quarterly">Quarterly View</option>
            </select>
          </div>
        }
      />

      {/* KPI Metrics */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Organizations"
          value={formatNumber(kpis.totalOrgs)}
          icon={Building2}
          delta="+25%"
          trend="up"
          subtitle="net tenant growth"
        />
        <KpiCard
          title="Total Platform Users"
          value={formatNumber(kpis.totalUsers)}
          icon={Users}
          delta="+11.8%"
          trend="up"
          subtitle="across all workspaces"
        />
        <KpiCard
          title="Active Subscriptions"
          value={formatNumber(kpis.activeSubs)}
          icon={CreditCard}
          delta="+9.1%"
          trend="up"
          subtitle="active billing plans"
        />
        <KpiCard
          title="Trial Subscriptions"
          value={formatNumber(kpis.trialSubs)}
          icon={Clock}
          delta="2 active"
          trend="neutral"
          subtitle="evaluation pipeline"
        />
        <KpiCard
          title="Monthly Recurring Revenue"
          value={formatCurrency(kpis.mrr)}
          icon={DollarSign}
          delta="+16.7%"
          trend="up"
          subtitle="recurring platform MRR"
        />
        <KpiCard
          title="Organization Growth"
          value="+18.4%"
          icon={TrendingUp}
          delta="+3.2%"
          trend="up"
          subtitle="period-over-period"
        />
        <KpiCard
          title="User Growth"
          value="+14.6%"
          icon={UserPlus}
          delta="+2.1%"
          trend="up"
          subtitle="new user signups"
        />
      </section>

      {/* Analytics Charts */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Organization Growth"
          subtitle="New organizations registered per period"
        >
          <OrganizationGrowthChart
            data={filteredSeries}
            dataKey="newOrganizations"
            label="New Organizations"
          />
        </ChartCard>

        <ChartCard
          title="User Growth"
          subtitle="Newly registered users per period"
        >
          <UserGrowthChart
            data={filteredSeries}
            dataKey="newUsers"
            label="New Users"
          />
        </ChartCard>

        <ChartCard
          title="Subscription Distribution"
          subtitle="Share of organizations across subscription tiers"
        >
          <SubscriptionDistributionChart data={planCounts} />
        </ChartCard>

        <ChartCard
          title="Organization Status"
          subtitle="Active versus trial and suspended organizations"
        >
          <OrganizationStatusChart data={orgStatusCounts} />
        </ChartCard>

        <ChartCard
          title="Plan Distribution"
          subtitle="Number of organizations subscribed to each plan"
        >
          <PlanDistributionBarChart data={planCounts} />
        </ChartCard>

        <ChartCard
          title="Platform Activity"
          subtitle="Platform-wide operational & administrative event volume"
        >
          <PlatformActivityChart data={filteredSeries} />
        </ChartCard>

        <div className="lg:col-span-2">
          <ChartCard
            title="Trial Conversion"
            subtitle="Organizations converting from trial to paid subscriptions"
          >
            <TrialConversionChart data={filteredSeries} />
          </ChartCard>
        </div>
      </section>
    </div>
  );
}
