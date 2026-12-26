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
  KpiCard,
  PageHeader,
  StatusBadge,
  formatCurrency,
  formatDate,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import { ChartCard } from "@/components/dashboards/super-admin/PlatformCharts";
import {
  PurchasePerformanceChart,
  SalesPerformanceChart,
  WarehouseStockChart,
} from "@/components/dashboards/organization-owner/OwnerCharts";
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

    return {
      totalStockValue,
      totalSales,
      totalPurchases,
      pendingApprovals,
    };
  }, [approvals]);

  const pendingApprovalItems = useMemo(
    () => approvals.filter((a) => a.status === "pending").slice(0, 3),
    [approvals]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organization Overview"
        description={`Workspace performance and operational summary for ${organization.name}.`}
        badge={`${subscription.planName} Plan`}
      />

      {/* 8 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Products"
          value={formatNumber(usage.productsUsed)}
          icon={Package}
          subtitle={`of ${formatNumber(currentPlan.maxProducts)} plan limit`}
        />
        <KpiCard
          title="Total Warehouses"
          value={formatNumber(usage.warehousesUsed)}
          icon={Warehouse}
          subtitle={`of ${formatNumber(currentPlan.maxWarehouses)} active hubs`}
        />
        <KpiCard
          title="Total Members"
          value={formatNumber(members.length)}
          icon={Users}
          subtitle={`${members.filter((m) => m.status === "active").length} active members`}
        />
        <KpiCard
          title="Total Stock Value"
          value={formatCurrency(metrics.totalStockValue)}
          icon={DollarSign}
          subtitle="across all warehouses"
        />
        <KpiCard
          title="Total Sales (6M)"
          value={formatCurrency(metrics.totalSales)}
          icon={ShoppingBag}
          subtitle="demo 6-month cumulative"
        />
        <KpiCard
          title="Total Purchases (6M)"
          value={formatCurrency(metrics.totalPurchases)}
          icon={ShoppingCart}
          subtitle="demo 6-month procurement"
        />
        <KpiCard
          title="Low Stock Items"
          value={OWNER_LOW_STOCK_ALERTS.length}
          icon={AlertTriangle}
          subtitle="below minimum threshold"
        />
        <KpiCard
          title="Pending Approvals"
          value={metrics.pendingApprovals}
          icon={CheckSquare}
          subtitle="awaiting owner review"
        />
      </section>

      {/* Quick Actions */}
      <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#1A120B]">Quick Actions</h2>
            <p className="text-xs text-slate-500">
              Navigate directly to key organization management workflows.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/owner/members"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3C2A21]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Invite a Member
            </Link>
            <Link
              href="/dashboard/owner/approvals"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] transition-colors hover:bg-[#D5CEA3]/50"
            >
              <CheckSquare className="h-3.5 w-3.5 text-[#3C2A21]" />
              Pending Approvals ({metrics.pendingApprovals})
            </Link>
            <Link
              href="/dashboard/owner/organization"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] transition-colors hover:bg-[#D5CEA3]/50"
            >
              <Building2 className="h-3.5 w-3.5 text-[#3C2A21]" />
              Organization Settings
            </Link>
            <Link
              href="/dashboard/owner/subscription"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] transition-colors hover:bg-[#D5CEA3]/50"
            >
              <CreditCard className="h-3.5 w-3.5 text-[#3C2A21]" />
              Subscription
            </Link>
            <Link
              href="/dashboard/owner/reports"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] transition-colors hover:bg-[#D5CEA3]/50"
            >
              <BarChart3 className="h-3.5 w-3.5 text-[#3C2A21]" />
              View Reports
            </Link>
          </div>
        </div>
      </section>

      {/* Charts */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard
          title="Sales Performance"
          subtitle="Monthly organization sales (demo data)"
        >
          <SalesPerformanceChart data={OWNER_MONTHLY_PERFORMANCE} />
        </ChartCard>
        <ChartCard
          title="Purchase Performance"
          subtitle="Monthly procurement spend (demo data)"
        >
          <PurchasePerformanceChart data={OWNER_MONTHLY_PERFORMANCE} />
        </ChartCard>
        <ChartCard
          title="Warehouse Stock Overview"
          subtitle="Current inventory valuation by warehouse"
        >
          <WarehouseStockChart data={OWNER_WAREHOUSE_SUMMARIES} />
        </ChartCard>
      </section>

      {/* Low Stock Alerts + Pending Approvals + Subscription Status */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Low-Stock Alerts
              </h2>
              <p className="text-xs text-slate-500">SKUs requiring replenishment</p>
            </div>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <div className="space-y-2.5">
            {OWNER_LOW_STOCK_ALERTS.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#1A120B]">
                    {item.productName}
                  </span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    {item.currentQty} / {item.minQty}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {item.sku} • {item.warehouseName}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Pending Approval Summary
              </h2>
              <p className="text-xs text-slate-500">
                Requests requiring Owner decision
              </p>
            </div>
            <Link
              href="/dashboard/owner/approvals"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#3C2A21] hover:underline"
            >
              Review <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {pendingApprovalItems.length === 0 ? (
            <p className="text-xs text-slate-500">
              All approval requests have been reviewed.
            </p>
          ) : (
            <div className="space-y-2.5">
              {pendingApprovalItems.map((req) => (
                <div
                  key={req.id}
                  className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#1A120B]">
                      {req.id}
                    </span>
                    <StatusBadge status={req.status} />
                  </div>
                  <p className="mt-1 font-medium text-slate-700">{req.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {req.submittedBy} • {req.amountOrImpact}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#1A120B]">
                  Subscription Status
                </h2>
                <p className="text-xs text-slate-500">Current organization plan</p>
              </div>
              <StatusBadge status={subscription.status} />
            </div>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Active Plan</dt>
                <dd className="font-semibold text-[#1A120B]">
                  {subscription.planName}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Billing Cycle</dt>
                <dd className="capitalize text-[#1A120B]">
                  {subscription.billingCycle}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Renewal Date</dt>
                <dd className="text-[#1A120B]">
                  {formatDate(subscription.renewalDate)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Users Capacity</dt>
                <dd className="font-medium text-[#1A120B]">
                  {usage.usersUsed} / {currentPlan.maxUsers}
                </dd>
              </div>
            </dl>
          </div>
          <div className="mt-4 flex gap-2 border-t border-[#D5CEA3] pt-4">
            <Link
              href="/dashboard/owner/usage"
              className="flex-1 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-center text-xs font-medium text-[#1A120B] hover:bg-[#D5CEA3]/50"
            >
              Usage & Limits
            </Link>
            <Link
              href="/dashboard/owner/subscription"
              className="flex-1 rounded-lg bg-[#1A120B] px-3 py-2 text-center text-xs font-medium text-white hover:bg-[#3C2A21]"
            >
              Manage Plan
            </Link>
          </div>
        </div>
      </section>

      {/* Warehouse Overview + Recent Member & Organization Activity */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#D5CEA3] px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Warehouse Overview
              </h2>
              <p className="text-xs text-slate-500">
                Inventory distribution across organization facilities
              </p>
            </div>
            <Link
              href="/dashboard/owner/reports"
              className="text-xs font-medium text-[#3C2A21] hover:underline"
            >
              Full Report
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Warehouse</th>
                  <th className="px-4 py-3 font-medium">SKUs</th>
                  <th className="px-4 py-3 font-medium">Stock Value</th>
                  <th className="px-5 py-3 font-medium">Utilization</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {OWNER_WAREHOUSE_SUMMARIES.map((wh) => (
                  <tr key={wh.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-[#1A120B]">{wh.name}</p>
                      <p className="text-[11px] text-slate-500">{wh.location}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {formatNumber(wh.skuCount)}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#1A120B]">
                      {formatCurrency(wh.stockValue)}
                    </td>
                    <td className="px-5 py-3 font-medium text-[#3C2A21]">
                      {wh.utilizationPct}%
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
                Recent Organization & Member Activity
              </h2>
              <p className="text-xs text-slate-500">
                Latest logged events inside {organization.name}
              </p>
            </div>
            <Link
              href="/dashboard/owner/audit-logs"
              className="text-xs font-medium text-[#3C2A21] hover:underline"
            >
              Audit Logs
            </Link>
          </div>
          <div className="space-y-3">
            {auditLogs.slice(0, 5).map((log) => (
              <div
                key={log.id}
                className="flex items-start gap-3 rounded-lg border border-[#D5CEA3]/70 bg-[#FAF8F2] p-3"
              >
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#3C2A21] shadow-2xs">
                  <Activity className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#1A120B]">
                      {log.activity}
                    </p>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {log.timestamp.slice(0, 10)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {log.performedBy} • {log.category}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
