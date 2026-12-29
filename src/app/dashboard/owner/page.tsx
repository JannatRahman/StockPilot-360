"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  CheckSquare,
  CreditCard,
  DollarSign,
  Package,
  ShoppingBag,
  ShoppingCart,
  UserPlus,
  Users,
  Warehouse,
} from "lucide-react";
import { useOwner } from "@/components/dashboards/organization-owner/OwnerContext";
import {
  StatusBadge,
  formatCurrency,
  formatDate,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import {
  PurchasePerformanceChart,
  SalesPerformanceChart,
  WarehouseStockChart,
} from "@/components/dashboards/organization-owner/OwnerCharts";
import {
  CountUpNumber,
  DashboardTableCard,
  HeroBanner,
  KpiStatCard,
  MotionCard,
  PageTransition,
  SegmentedProgressBar,
  StaggerSection,
} from "@/components/shared/dashboard";
import {
  OWNER_LOW_STOCK_ALERTS,
  OWNER_MONTHLY_PERFORMANCE,
  OWNER_WAREHOUSE_SUMMARIES,
} from "@/data/owner/workspace";

export default function OwnerDashboardPage() {
  const {
    organization,
    members,
    subscription,
    currentPlan,
    approvals,
    auditLogs,
    usage,
  } = useOwner();

  const metrics = useMemo(() => {
    const totalStockValue = OWNER_WAREHOUSE_SUMMARIES.reduce(
      (sum, w) => sum + w.stockValue,
      0
    );
    const totalSales = OWNER_MONTHLY_PERFORMANCE.reduce(
      (sum, p) => sum + p.sales,
      0
    );
    const totalPurchases = OWNER_MONTHLY_PERFORMANCE.reduce(
      (sum, p) => sum + p.purchases,
      0
    );
    const pendingApprovals = approvals.filter((a) => a.status === "pending").length;
    const activeMembers = members.filter((m) => m.status === "active").length;

    return {
      totalStockValue,
      totalSales,
      totalPurchases,
      pendingApprovals,
      activeMembers,
    };
  }, [approvals, members]);

  const pendingApprovalItems = useMemo(
    () => approvals.filter((a) => a.status === "pending").slice(0, 3),
    [approvals]
  );

  const memberQuotaPct =
    currentPlan.maxUsers > 0
      ? Math.round((usage.usersUsed / currentPlan.maxUsers) * 100)
      : 0;

  return (
    <PageTransition className="space-y-6">
      <HeroBanner
        eyebrow={`${subscription.planName} Plan • Organization Owner`}
        title="Welcome back to"
        accentWord={organization.name}
        subtitle="Track inventory valuation, multi-warehouse performance, pending approvals, and team capacity in real time."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/dashboard/owner/members"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#E87A4A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-transform hover:-translate-y-0.5 hover:bg-[#DC6A3A]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Invite a Member
            </Link>
            <Link
              href="/dashboard/owner/approvals"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/20"
            >
              <CheckSquare className="h-3.5 w-3.5 text-[#6EE7B7]" />
              Approvals ({metrics.pendingApprovals})
            </Link>
          </div>
        }
      />

      {/* 8 Staggered V22 KPI Cards */}
      <StaggerSection className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiStatCard
          label="Total Products"
          value={<CountUpNumber value={usage.productsUsed} />}
          icon={<Package className="h-5 w-5" />}
          hint={`of ${formatNumber(currentPlan.maxProducts)} plan limit`}
          tint
        />
        <KpiStatCard
          label="Total Warehouses"
          value={<CountUpNumber value={usage.warehousesUsed} />}
          icon={<Warehouse className="h-5 w-5" />}
          hint={`of ${formatNumber(currentPlan.maxWarehouses)} active hubs`}
        />
        <KpiStatCard
          label="Total Members"
          value={<CountUpNumber value={members.length} />}
          icon={<Users className="h-5 w-5" />}
          hint={`${metrics.activeMembers} active members`}
        />
        <KpiStatCard
          label="Total Stock Value"
          value={<CountUpNumber value={metrics.totalStockValue} prefix="$" />}
          icon={<DollarSign className="h-5 w-5" />}
          hint="across all warehouses"
          tint
        />
        <KpiStatCard
          label="Total Sales (6M)"
          value={<CountUpNumber value={metrics.totalSales} prefix="$" />}
          icon={<ShoppingBag className="h-5 w-5" />}
          hint="6-month cumulative"
        />
        <KpiStatCard
          label="Total Purchases (6M)"
          value={<CountUpNumber value={metrics.totalPurchases} prefix="$" />}
          icon={<ShoppingCart className="h-5 w-5" />}
          hint="6-month procurement"
        />
        <KpiStatCard
          label="Low Stock Items"
          value={<CountUpNumber value={OWNER_LOW_STOCK_ALERTS.length} />}
          icon={<AlertTriangle className="h-5 w-5" />}
          hint="below minimum threshold"
          trend={OWNER_LOW_STOCK_ALERTS.length > 0 ? "Needs attention" : "Healthy"}
          trendTone={OWNER_LOW_STOCK_ALERTS.length > 0 ? "warning" : "positive"}
        />
        <KpiStatCard
          label="Pending Approvals"
          value={<CountUpNumber value={metrics.pendingApprovals} />}
          icon={<CheckSquare className="h-5 w-5" />}
          hint="awaiting owner review"
          trend={metrics.pendingApprovals > 0 ? "Action required" : "Clear"}
          trendTone={metrics.pendingApprovals > 0 ? "warning" : "positive"}
        />
      </StaggerSection>

      {/* Quick Actions Bar */}
      <MotionCard interactive={false} className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Quick Actions
            </h2>
            <p className="text-xs text-[var(--sp-text-muted)]">
              Navigate directly to key organization management workflows.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/owner/members"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B221E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#14533C]"
            >
              <UserPlus className="h-3.5 w-3.5 text-[#6EE7B7]" />
              Invite a Member
            </Link>
            <Link
              href="/dashboard/owner/approvals"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--sp-accent-soft)]"
            >
              <CheckSquare className="h-3.5 w-3.5 text-[var(--sp-primary)]" />
              Pending Approvals ({metrics.pendingApprovals})
            </Link>
            <Link
              href="/dashboard/owner/organization"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--sp-accent-soft)]"
            >
              <Building2 className="h-3.5 w-3.5 text-[var(--sp-primary)]" />
              Organization Settings
            </Link>
            <Link
              href="/dashboard/owner/subscription"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--sp-accent-soft)]"
            >
              <CreditCard className="h-3.5 w-3.5 text-[var(--sp-primary)]" />
              Subscription
            </Link>
            <Link
              href="/dashboard/owner/reports"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--sp-accent-soft)]"
            >
              <BarChart3 className="h-3.5 w-3.5 text-[var(--sp-primary)]" />
              View Reports
            </Link>
          </div>
        </div>
      </MotionCard>

      {/* Charts */}
      <StaggerSection className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MotionCard className="p-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Sales Performance
            </h2>
            <p className="text-xs text-[var(--sp-text-muted)]">
              Monthly organization sales
            </p>
          </div>
          <div className="h-60 w-full">
            <SalesPerformanceChart data={OWNER_MONTHLY_PERFORMANCE} />
          </div>
        </MotionCard>

        <MotionCard className="p-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Purchase Performance
            </h2>
            <p className="text-xs text-[var(--sp-text-muted)]">
              Monthly procurement spend
            </p>
          </div>
          <div className="h-60 w-full">
            <PurchasePerformanceChart data={OWNER_MONTHLY_PERFORMANCE} />
          </div>
        </MotionCard>

        <MotionCard className="p-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Warehouse Stock Overview
            </h2>
            <p className="text-xs text-[var(--sp-text-muted)]">
              Current inventory valuation by warehouse
            </p>
          </div>
          <div className="h-60 w-full">
            <WarehouseStockChart data={OWNER_WAREHOUSE_SUMMARIES} />
          </div>
        </MotionCard>
      </StaggerSection>

      {/* Low Stock Alerts + Pending Approvals + Subscription Status */}
      <StaggerSection className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MotionCard className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                Low-Stock Alerts
              </h2>
              <p className="text-xs text-[var(--sp-text-muted)]">
                SKUs requiring replenishment
              </p>
            </div>
            <AlertTriangle className="h-4 w-4 text-[#E87A4A]" />
          </div>
          <div className="space-y-2.5">
            {OWNER_LOW_STOCK_ALERTS.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--foreground)]">
                    {item.productName}
                  </span>
                  <span className="sp-tabular-nums rounded-full bg-[#FDF0EA] px-2 py-0.5 text-[11px] font-semibold text-[#B54B22] dark:bg-[#3B1E14] dark:text-[#F6AD8F]">
                    {item.currentQty} / {item.minQty}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--sp-text-muted)]">
                  {item.sku} • {item.warehouseName}
                </p>
              </div>
            ))}
          </div>
        </MotionCard>

        <MotionCard className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                Pending Approval Summary
              </h2>
              <p className="text-xs text-[var(--sp-text-muted)]">
                Requests requiring Owner decision
              </p>
            </div>
            <Link
              href="/dashboard/owner/approvals"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sp-primary)] hover:underline"
            >
              Review <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {pendingApprovalItems.length === 0 ? (
            <p className="text-xs text-[var(--sp-text-muted)]">
              All approval requests have been reviewed.
            </p>
          ) : (
            <div className="space-y-2.5">
              {pendingApprovalItems.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--foreground)]">
                      {req.id}
                    </span>
                    <StatusBadge status={req.status} />
                  </div>
                  <p className="mt-1 font-medium text-[var(--foreground)]">
                    {req.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--sp-text-muted)]">
                    {req.submittedBy} • {req.amountOrImpact}
                  </p>
                </div>
              ))}
            </div>
          )}
        </MotionCard>

        <MotionCard tint className="flex flex-col justify-between p-5">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[var(--foreground)]">
                  Subscription Status
                </h2>
                <p className="text-xs text-[var(--sp-text-muted)]">
                  Current organization plan
                </p>
              </div>
              <StatusBadge status={subscription.status} />
            </div>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-[var(--sp-text-muted)]">Active Plan</dt>
                <dd className="font-semibold text-[var(--foreground)]">
                  {subscription.planName}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--sp-text-muted)]">Billing Cycle</dt>
                <dd className="capitalize text-[var(--foreground)]">
                  {subscription.billingCycle}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--sp-text-muted)]">Renewal Date</dt>
                <dd className="text-[var(--foreground)]">
                  {formatDate(subscription.renewalDate)}
                </dd>
              </div>
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between">
                  <dt className="text-[var(--sp-text-muted)]">Users Capacity</dt>
                  <dd className="sp-tabular-nums font-medium text-[var(--foreground)]">
                    {usage.usersUsed} / {currentPlan.maxUsers}
                  </dd>
                </div>
                <SegmentedProgressBar percent={memberQuotaPct} segments={18} />
              </div>
            </dl>
          </div>
          <div className="mt-4 flex gap-2 border-t border-[var(--sp-border)] pt-4">
            <Link
              href="/dashboard/owner/usage"
              className="flex-1 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] px-3 py-2 text-center text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--sp-surface-muted)]"
            >
              Usage & Limits
            </Link>
            <Link
              href="/dashboard/owner/subscription"
              className="flex-1 rounded-xl bg-[#0B221E] px-3 py-2 text-center text-xs font-semibold text-white transition-colors hover:bg-[#14533C]"
            >
              Manage Plan
            </Link>
          </div>
        </MotionCard>
      </StaggerSection>

      {/* Warehouse Overview + Recent Organization & Member Activity */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DashboardTableCard
          title="Warehouse Overview"
          subtitle="Inventory distribution across organization facilities"
          actions={
            <Link
              href="/dashboard/owner/reports"
              className="text-xs font-semibold text-[var(--sp-primary)] hover:underline"
            >
              Full Report
            </Link>
          }
        >
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--sp-border)] bg-[var(--sp-surface-muted)] text-[var(--sp-text-muted)]">
              <tr>
                <th className="px-5 py-3 font-medium">Warehouse</th>
                <th className="px-4 py-3 font-medium">SKUs</th>
                <th className="px-4 py-3 font-medium">Stock Value</th>
                <th className="px-5 py-3 font-medium">Utilization</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sp-border)]">
              {OWNER_WAREHOUSE_SUMMARIES.map((wh) => (
                <tr
                  key={wh.id}
                  className="transition-colors hover:bg-[var(--sp-surface-muted)]"
                >
                  <td className="px-5 py-3">
                    <p className="font-semibold text-[var(--foreground)]">
                      {wh.name}
                    </p>
                    <p className="text-[11px] text-[var(--sp-text-muted)]">
                      {wh.location}
                    </p>
                  </td>
                  <td className="sp-tabular-nums px-4 py-3 text-[var(--foreground)]">
                    {formatNumber(wh.skuCount)}
                  </td>
                  <td className="sp-tabular-nums px-4 py-3 font-medium text-[var(--foreground)]">
                    {formatCurrency(wh.stockValue)}
                  </td>
                  <td className="sp-tabular-nums px-5 py-3 font-semibold text-[var(--sp-primary)]">
                    {wh.utilizationPct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DashboardTableCard>

        <MotionCard interactive={false} className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                Recent Organization & Member Activity
              </h2>
              <p className="text-xs text-[var(--sp-text-muted)]">
                Latest logged events inside {organization.name}
              </p>
            </div>
            <Link
              href="/dashboard/owner/audit-logs"
              className="text-xs font-semibold text-[var(--sp-primary)] hover:underline"
            >
              Audit Logs
            </Link>
          </div>
          <div className="space-y-2.5">
            {auditLogs.slice(0, 5).map((log) => (
              <div
                key={log.id}
                className="flex items-start gap-3 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] p-3"
              >
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--sp-accent-soft)] text-[var(--sp-primary)]">
                  <Activity className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--foreground)]">
                      {log.activity}
                    </p>
                    <span className="shrink-0 text-[11px] text-[var(--sp-text-muted)]">
                      {log.timestamp.slice(0, 10)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--sp-text-muted)]">
                    {log.performedBy} • {log.category}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </MotionCard>
      </section>
    </PageTransition>
  );
}
