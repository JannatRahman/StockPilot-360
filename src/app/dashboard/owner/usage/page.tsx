"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  HardDrive,
  Lock,
  Package,
  Users,
  Warehouse,
} from "lucide-react";
import { useOwner } from "@/components/dashboards/organization-owner/OwnerContext";
import {
  KpiCard,
  PageHeader,
  UsageProgressBar,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";

export default function OwnerUsagePage() {
  const { currentPlan, usage } = useOwner();

  const items = [
    {
      label: "Registered Users",
      used: usage.usersUsed,
      limit: currentPlan.maxUsers,
      unit: "",
    },
    {
      label: "Warehouses",
      used: usage.warehousesUsed,
      limit: currentPlan.maxWarehouses,
      unit: "",
    },
    {
      label: "Products",
      used: usage.productsUsed,
      limit: currentPlan.maxProducts,
      unit: "",
    },
    {
      label: "Storage",
      used: Math.round(usage.storageUsedGb),
      limit: currentPlan.maxStorageGb,
      unit: " GB",
    },
  ];

  const warnings = items.filter(
    (item) => item.limit > 0 && item.used / item.limit >= 0.75
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Usage & Limits"
        description={`Track resource consumption against your ${currentPlan.name} plan allowances.`}
        badge={`${currentPlan.name} Plan`}
        actions={
          <Link
            href="/dashboard/owner/subscription"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#112D4E] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3F72AF]"
          >
            Upgrade Plan
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        }
      />

      {/* Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Users"
          value={`${usage.usersUsed} / ${currentPlan.maxUsers}`}
          icon={Users}
          subtitle={`${Math.max(0, currentPlan.maxUsers - usage.usersUsed)} seats remaining`}
        />
        <KpiCard
          title="Warehouses"
          value={`${usage.warehousesUsed} / ${currentPlan.maxWarehouses}`}
          icon={Warehouse}
          subtitle={`${Math.max(0, currentPlan.maxWarehouses - usage.warehousesUsed)} hubs remaining`}
        />
        <KpiCard
          title="Products"
          value={`${formatNumber(usage.productsUsed)} / ${formatNumber(currentPlan.maxProducts)}`}
          icon={Package}
          subtitle={`${formatNumber(Math.max(0, currentPlan.maxProducts - usage.productsUsed))} SKUs remaining`}
        />
        <KpiCard
          title="Storage"
          value={`${usage.storageUsedGb} / ${currentPlan.maxStorageGb} GB`}
          icon={HardDrive}
          subtitle={`${Math.max(0, currentPlan.maxStorageGb - usage.storageUsedGb).toFixed(1)} GB remaining`}
        />
      </section>

      {/* Usage Bars + Warnings */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <h2 className="mb-4 text-sm font-semibold text-[#112D4E]">
            Resource Utilization
          </h2>
          <div className="space-y-5">
            {items.map((item) => (
              <UsageProgressBar
                key={item.label}
                label={item.label}
                used={item.used}
                limit={item.limit}
                unit={item.unit}
              />
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#112D4E]">
              Capacity Warnings
            </h2>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          {warnings.length === 0 ? (
            <p className="text-xs text-slate-500">
              All organization resources are comfortably within plan limits.
            </p>
          ) : (
            <div className="space-y-3">
              {warnings.map((w) => {
                const pct = Math.round((w.used / w.limit) * 100);
                return (
                  <div
                    key={w.label}
                    className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs"
                  >
                    <p className="font-semibold text-amber-900">
                      {w.label} at {pct}% capacity
                    </p>
                    <p className="mt-0.5 text-[11px] text-amber-800">
                      {formatNumber(w.used)}
                      {w.unit} used of {formatNumber(w.limit)}
                      {w.unit} allowed.
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Plan Features & Restrictions */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-sm font-semibold text-[#112D4E]">
            Included in {currentPlan.name} Plan
          </h2>
          <ul className="space-y-2 text-xs text-slate-700">
            {currentPlan.features.map((f) => (
              <li key={f} className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-sm font-semibold text-[#112D4E]">
            Enterprise Capabilities (Upgrade Required)
          </h2>
          <ul className="space-y-2 text-xs text-slate-500">
            <li className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-slate-400" />
              SAML SSO & enterprise identity provider integration
            </li>
            <li className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-slate-400" />
              Dedicated account manager & 99.95% uptime SLA
            </li>
            <li className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-slate-400" />
              Up to 150 users, 50 warehouses, and 500 GB storage
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
