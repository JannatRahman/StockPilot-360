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
} from "@/components/dashboards/organization-owner/OwnerUi";
import {
  MotionCard,
  PageTransition,
  StaggerSection,
} from "@/components/shared/dashboard";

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
    <PageTransition className="space-y-6">
      <PageHeader
        title="Usage & Limits"
        description={`Track resource consumption against your ${currentPlan.name} plan allowances.`}
        badge={`${currentPlan.name} Plan`}
        actions={
          <Link
            href="/dashboard/owner/subscription"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#E87A4A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#DC6A3A]"
          >
            Upgrade Plan
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        }
      />

      {/* Summary Cards */}
      <StaggerSection className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
      </StaggerSection>

      {/* Usage Bars + Warnings */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <MotionCard interactive={false} className="lg:col-span-2 p-5">
          <h2 className="mb-4 text-sm font-semibold text-[var(--foreground)]">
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
        </MotionCard>

        <MotionCard interactive={false} className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Capacity Warnings
            </h2>
            <AlertTriangle className="h-4 w-4 text-[#E87A4A]" />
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
        </MotionCard>
      </section>

      {/* Plan Features & Restrictions */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <MotionCard interactive={false} className="p-5">
          <h2 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
            Included in {currentPlan.name} Plan
          </h2>
          <ul className="space-y-2 text-xs text-[var(--foreground)]">
            {currentPlan.features.map((f) => (
              <li key={f} className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </MotionCard>

        <MotionCard interactive={false} className="p-5">
          <h2 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
            Enterprise Capabilities (Upgrade Required)
          </h2>
          <ul className="space-y-2 text-xs text-[var(--sp-text-muted)]">
            <li className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-[var(--sp-text-muted)]" />
              SAML SSO & enterprise identity provider integration
            </li>
            <li className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-[var(--sp-text-muted)]" />
              Dedicated account manager & 99.95% uptime SLA
            </li>
            <li className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-[var(--sp-text-muted)]" />
              Up to 150 users, 50 warehouses, and 500 GB storage
            </li>
          </ul>
        </MotionCard>
      </section>
    </PageTransition>
  );
}
