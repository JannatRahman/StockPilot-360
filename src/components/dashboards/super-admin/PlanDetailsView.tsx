"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  HardDrive,
  Package,
  Power,
  Sparkles,
  Users,
  Warehouse,
} from "lucide-react";
import { useSuperAdmin } from "@/components/dashboards/super-admin/SuperAdminContext";
import {
  ConfirmDialog,
  EmptyState,
  KpiCard,
  PageHeader,
  StatusBadge,
  formatCurrency,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import { PlanFormModal } from "@/components/dashboards/super-admin/PlanFormModal";

export function PlanDetailsView({ planId }: { planId: string }) {
  const {
    plans,
    organizations,
    subscriptions,
    updatePlan,
    togglePlanStatus,
  } = useSuperAdmin();

  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const plan = plans.find((p) => p.id === planId);

  const stats = useMemo(() => {
    const orgCount = organizations.filter((o) => o.planId === planId).length;
    const planSubs = subscriptions.filter((s) => s.planId === planId);
    return {
      orgCount,
      activeCount: planSubs.filter((s) => s.status === "active").length,
      trialCount: planSubs.filter((s) => s.status === "trial").length,
      expiredCount: planSubs.filter((s) => s.status === "expired").length,
    };
  }, [organizations, subscriptions, planId]);

  if (!plan) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Plan Not Found"
          backHref="/dashboard/super-admin/plans"
          backLabel="Back to Plans"
        />
        <EmptyState
          title="Subscription plan not found"
          description={`No plan matched ID "${planId}".`}
          action={
            <Link
              href="/dashboard/super-admin/plans"
              className="rounded-lg bg-[#112D4E] px-4 py-2 text-xs font-medium text-white hover:bg-[#3F72AF]"
            >
              Return to Plans
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${plan.name} Plan`}
        description={`${plan.description} • Plan ID: ${plan.id}`}
        backHref="/dashboard/super-admin/plans"
        backLabel="Back to Plans"
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge status={plan.status} />
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE2EF] bg-white px-3.5 py-2 text-xs font-medium text-[#112D4E] hover:bg-[#F8FAFD]"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Plan
            </button>
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-white ${
                plan.status === "active"
                  ? "bg-amber-600 hover:bg-amber-700"
                  : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {plan.status === "active" ? "Disable Plan" : "Enable Plan"}
            </button>
          </div>
        }
      />

      {/* Subscription Statistics */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Subscribed Organizations"
          value={stats.orgCount}
          icon={CreditCard}
        />
        <KpiCard
          title="Active Subscriptions"
          value={stats.activeCount}
          icon={CheckCircle2}
        />
        <KpiCard
          title="Trial Subscriptions"
          value={stats.trialCount}
          icon={Clock}
        />
        <KpiCard
          title="Expired Subscriptions"
          value={stats.expiredCount}
          icon={Power}
        />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Plan Information */}
        <div className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <h2 className="mb-4 text-sm font-semibold text-[#112D4E]">
            Plan Information
          </h2>
          <dl className="space-y-3 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-500">Plan Name</dt>
              <dd className="font-semibold text-[#112D4E]">{plan.name}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Plan ID</dt>
              <dd className="font-mono text-slate-700">{plan.id}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Status</dt>
              <dd>
                <StatusBadge status={plan.status} />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Monthly Price</dt>
              <dd className="font-semibold text-[#112D4E]">
                {formatCurrency(plan.monthlyPrice)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Annual Price</dt>
              <dd className="font-semibold text-[#112D4E]">
                {formatCurrency(plan.annualPrice)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Trial Duration</dt>
              <dd className="font-medium text-[#112D4E]">
                {plan.trialDays} days
              </dd>
            </div>
          </dl>
        </div>

        {/* Plan Limits */}
        <div className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <h2 className="mb-4 text-sm font-semibold text-[#112D4E]">
            Plan Limits
          </h2>
          <dl className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <dt className="inline-flex items-center gap-1.5 text-slate-500">
                <Users className="h-3.5 w-3.5 text-[#3F72AF]" />
                Maximum Users
              </dt>
              <dd className="font-semibold text-[#112D4E]">
                {formatNumber(plan.maxUsers)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="inline-flex items-center gap-1.5 text-slate-500">
                <Package className="h-3.5 w-3.5 text-[#3F72AF]" />
                Maximum Products
              </dt>
              <dd className="font-semibold text-[#112D4E]">
                {formatNumber(plan.maxProducts)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="inline-flex items-center gap-1.5 text-slate-500">
                <Warehouse className="h-3.5 w-3.5 text-[#3F72AF]" />
                Maximum Warehouses
              </dt>
              <dd className="font-semibold text-[#112D4E]">
                {formatNumber(plan.maxWarehouses)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="inline-flex items-center gap-1.5 text-slate-500">
                <HardDrive className="h-3.5 w-3.5 text-[#3F72AF]" />
                Storage Allowance
              </dt>
              <dd className="font-semibold text-[#112D4E]">
                {plan.maxStorageGb} GB
              </dd>
            </div>
          </dl>
        </div>

        {/* Features */}
        <div className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <h2 className="mb-4 text-sm font-semibold text-[#112D4E]">
            Features & Capabilities
          </h2>
          <div className="mb-3 flex items-center justify-between rounded-lg bg-[#F8FAFD] px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#112D4E]">
              <Sparkles className="h-3.5 w-3.5 text-[#3F72AF]" />
              Advanced Analytics
            </span>
            <StatusBadge
              status={plan.advancedAnalytics ? "active" : "disabled"}
              label={plan.advancedAnalytics ? "Included" : "Not Included"}
            />
          </div>
          <ul className="space-y-2 text-xs text-slate-600">
            {plan.features.map((feature) => (
              <li key={feature} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <PlanFormModal
        open={editOpen}
        initialPlan={plan}
        onClose={() => setEditOpen(false)}
        onSave={(updates) => updatePlan(plan.id, updates)}
      />

      <ConfirmDialog
        open={confirmOpen}
        title={
          plan.status === "active"
            ? `Disable ${plan.name} plan?`
            : `Enable ${plan.name} plan?`
        }
        description={
          plan.status === "active"
            ? "Disabling prevents new signups on this tier while preserving existing subscribers."
            : "Enabling makes this tier available for new and upgrading organizations."
        }
        confirmLabel={plan.status === "active" ? "Disable Plan" : "Enable Plan"}
        confirmTone={plan.status === "active" ? "danger" : "primary"}
        onConfirm={() => togglePlanStatus(plan.id)}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}
