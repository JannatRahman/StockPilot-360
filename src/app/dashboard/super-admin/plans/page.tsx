"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Check,
  Edit3,
  Eye,
  Plus,
  Power,
  Sparkles,
  Users,
  Warehouse,
  Package,
  HardDrive,
} from "lucide-react";
import { useSuperAdmin } from "@/components/dashboards/super-admin/SuperAdminContext";
import {
  ConfirmDialog,
  PageHeader,
  StatusBadge,
  formatCurrency,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import { PlanFormModal } from "@/components/dashboards/super-admin/PlanFormModal";
import type { Plan } from "@/types/super-admin";

export default function PlansManagementPage() {
  const { plans, organizations, createPlan, updatePlan, togglePlanStatus } =
    useSuperAdmin();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [toggleTarget, setToggleTarget] = useState<Plan | null>(null);

  const handleOpenCreate = () => {
    setEditingPlan(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (plan: Plan) => {
    setEditingPlan(plan);
    setModalOpen(true);
  };

  const handleSave = (data: Omit<Plan, "id">) => {
    if (editingPlan) {
      updatePlan(editingPlan.id, data);
    } else {
      createPlan(data);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscription Plans"
        description="Demo plan catalog and controls. The current plans endpoint serves static plan data and does not persist platform plan administration."
        badge={`${plans.length} Plans`}
        actions={
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3C2A21]"
          >
            <Plus className="h-4 w-4" />
            Create Plan
          </button>
        }
      />

      <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan) => {
          const subscriberCount = organizations.filter(
            (o) => o.planId === plan.id
          ).length;

          return (
            <div
              key={plan.id}
              className="flex flex-col justify-between rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[#1A120B]">
                      {plan.name}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {plan.description}
                    </p>
                  </div>
                  <StatusBadge status={plan.status} />
                </div>

                <div className="mt-4 border-y border-[#D5CEA3]/80 py-3">
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-[#1A120B]">
                      {formatCurrency(plan.monthlyPrice)}
                    </span>
                    <span className="text-xs text-slate-500">/ month</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {formatCurrency(plan.annualPrice)} / year • {plan.trialDays}-day trial
                  </p>
                </div>

                <dl className="mt-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <dt className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-[#3C2A21]" />
                      Max Users
                    </dt>
                    <dd className="font-semibold text-[#1A120B]">
                      {formatNumber(plan.maxUsers)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <dt className="inline-flex items-center gap-1.5">
                      <Package className="h-3.5 w-3.5 text-[#3C2A21]" />
                      Max Products
                    </dt>
                    <dd className="font-semibold text-[#1A120B]">
                      {formatNumber(plan.maxProducts)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <dt className="inline-flex items-center gap-1.5">
                      <Warehouse className="h-3.5 w-3.5 text-[#3C2A21]" />
                      Max Warehouses
                    </dt>
                    <dd className="font-semibold text-[#1A120B]">
                      {formatNumber(plan.maxWarehouses)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <dt className="inline-flex items-center gap-1.5">
                      <HardDrive className="h-3.5 w-3.5 text-[#3C2A21]" />
                      Storage
                    </dt>
                    <dd className="font-semibold text-[#1A120B]">
                      {plan.maxStorageGb} GB
                    </dd>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <dt className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#3C2A21]" />
                      Advanced Analytics
                    </dt>
                    <dd className="font-semibold text-[#1A120B]">
                      {plan.advancedAnalytics ? "Included" : "No"}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 rounded-lg bg-[#FAF8F2] px-3 py-2 text-xs text-slate-600">
                  <strong className="text-[#1A120B]">{subscriberCount}</strong>{" "}
                  organizations subscribed
                </div>

                <ul className="mt-3 space-y-1.5">
                  {plan.features.slice(0, 3).map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-1.5 text-[11px] text-slate-600"
                    >
                      <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#D5CEA3] pt-4">
                <Link
                  href={`/dashboard/super-admin/plans/${plan.id}`}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#D5CEA3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Details
                </Link>
                <button
                  type="button"
                  onClick={() => handleOpenEdit(plan)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D5CEA3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setToggleTarget(plan)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                    plan.status === "active"
                      ? "border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                      : "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  }`}
                >
                  <Power className="h-3.5 w-3.5" />
                  {plan.status === "active" ? "Disable" : "Enable"}
                </button>
              </div>
            </div>
          );
        })}
      </section>

      <PlanFormModal
        open={modalOpen}
        initialPlan={editingPlan}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
      />

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={
          toggleTarget?.status === "active"
            ? `Disable ${toggleTarget.name} plan?`
            : `Enable ${toggleTarget?.name} plan?`
        }
        description={
          toggleTarget?.status === "active"
            ? "Disabled plans cannot be selected for new subscriptions, though existing subscribers remain unaffected."
            : "Enabling this plan makes it available for new and upgrading organizations."
        }
        confirmLabel={
          toggleTarget?.status === "active" ? "Disable Plan" : "Enable Plan"
        }
        confirmTone={toggleTarget?.status === "active" ? "danger" : "primary"}
        onConfirm={() => {
          if (toggleTarget) togglePlanStatus(toggleTarget.id);
        }}
        onClose={() => setToggleTarget(null)}
      />
    </div>
  );
}
