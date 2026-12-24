"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  CreditCard,
  Info,
  Sparkles,
  X,
} from "lucide-react";
import { useOwner } from "@/components/dashboards/organization-owner/OwnerContext";
import {
  PageHeader,
  StatusBadge,
  formatCurrency,
  formatDate,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import type { OwnerPlanTier } from "@/types/owner";

export default function OwnerSubscriptionPage() {
  const {
    subscription,
    plans,
    currentPlan,
    requestPlanUpgrade,
  } = useOwner();

  const [upgradeTarget, setUpgradeTarget] = useState<OwnerPlanTier | null>(null);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">(
    subscription.billingCycle
  );
  const [notice, setNotice] = useState<string | null>(null);

  const handleConfirmUpgrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!upgradeTarget) return;
    requestPlanUpgrade(upgradeTarget.id, billingCycle);
    setNotice(
      `Upgrade request to ${upgradeTarget.name} (${billingCycle}) recorded in session state. Live billing checkout requires Stripe backend integration.`
    );
    setUpgradeTarget(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscription & Billing"
        description="View your organization's active plan, included entitlements, and upgrade options."
        actions={
          <Link
            href="/dashboard/owner/usage"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE2EF] bg-white px-3.5 py-2 text-xs font-medium text-[#112D4E] hover:bg-[#F8FAFD]"
          >
            View Usage & Limits
            <ArrowUpRight className="h-3.5 w-3.5 text-[#3F72AF]" />
          </Link>
        }
      />

      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#8DB7EB] bg-[#DBE2EF]/40 px-4 py-3 text-xs font-medium text-[#112D4E]"
        >
          <Info className="h-4 w-4 shrink-0 text-[#3F72AF]" />
          {notice}
        </div>
      ) : null}

      {/* Current Subscription Overview + Plan Features */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between border-b border-[#DBE2EF] pb-3">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#3F72AF]" />
              <h2 className="text-sm font-semibold text-[#112D4E]">
                Current Subscription Overview
              </h2>
            </div>
            <StatusBadge status={subscription.status} />
          </div>
          <dl className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <dt className="text-slate-500">Current Plan</dt>
              <dd className="mt-1 text-base font-bold text-[#112D4E]">
                {subscription.planName}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Billing Interval</dt>
              <dd className="mt-1 font-semibold capitalize text-[#112D4E]">
                {subscription.billingCycle} (
                {formatCurrency(subscription.price)})
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Start Date</dt>
              <dd className="mt-1 font-medium text-[#112D4E]">
                {formatDate(subscription.startDate)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Next Renewal Date</dt>
              <dd className="mt-1 font-medium text-[#112D4E]">
                {formatDate(subscription.renewalDate)}
              </dd>
            </div>
          </dl>
          {subscription.pendingUpgradeRequest ? (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Pending upgrade request:{" "}
              <strong>{subscription.pendingUpgradeRequest}</strong>
            </div>
          ) : null}
        </div>

        <div className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between border-b border-[#DBE2EF] pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#3F72AF]" />
              <h2 className="text-sm font-semibold text-[#112D4E]">
                Current Plan Limits & Features
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-lg bg-[#F8FAFD] p-3">
              <p className="text-slate-500">Max Users</p>
              <p className="mt-1 text-sm font-bold text-[#112D4E]">
                {formatNumber(currentPlan.maxUsers)}
              </p>
            </div>
            <div className="rounded-lg bg-[#F8FAFD] p-3">
              <p className="text-slate-500">Warehouses</p>
              <p className="mt-1 text-sm font-bold text-[#112D4E]">
                {formatNumber(currentPlan.maxWarehouses)}
              </p>
            </div>
            <div className="rounded-lg bg-[#F8FAFD] p-3">
              <p className="text-slate-500">Products</p>
              <p className="mt-1 text-sm font-bold text-[#112D4E]">
                {formatNumber(currentPlan.maxProducts)}
              </p>
            </div>
            <div className="rounded-lg bg-[#F8FAFD] p-3">
              <p className="text-slate-500">Storage</p>
              <p className="mt-1 text-sm font-bold text-[#112D4E]">
                {currentPlan.maxStorageGb} GB
              </p>
            </div>
          </div>
          <ul className="mt-4 grid grid-cols-1 gap-1.5 text-xs text-slate-600 sm:grid-cols-2">
            {currentPlan.features.map((feat) => (
              <li key={feat} className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Plan Comparison & Upgrade Options */}
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-[#112D4E]">
            Available Plans & Upgrade Options
          </h2>
          <p className="text-xs text-slate-500">
            Compare organization tiers. Plan upgrades are submitted as requests
            until Stripe checkout is connected.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const isCurrent = plan.id === currentPlan.id;
            const isUpgrade = plan.monthlyPrice > currentPlan.monthlyPrice;

            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-xl border p-5 shadow-xs ${
                  isCurrent
                    ? "border-[#112D4E] bg-white ring-1 ring-[#112D4E]"
                    : "border-[#DBE2EF] bg-white"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-[#112D4E]">
                      {plan.name}
                    </h3>
                    {isCurrent ? (
                      <StatusBadge status="active" label="Current" />
                    ) : null}
                  </div>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-[#112D4E]">
                      {formatCurrency(plan.monthlyPrice)}
                    </span>
                    <span className="text-xs text-slate-500">/ month</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {formatCurrency(plan.annualPrice)} / year
                  </p>

                  <ul className="mt-4 space-y-1.5 text-xs text-slate-600">
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Up to {formatNumber(plan.maxUsers)} users
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Up to {formatNumber(plan.maxWarehouses)} warehouses
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Up to {formatNumber(plan.maxProducts)} products
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      {plan.maxStorageGb} GB storage
                    </li>
                  </ul>
                </div>

                <div className="mt-5 border-t border-[#DBE2EF] pt-4">
                  {isCurrent ? (
                    <button
                      type="button"
                      disabled
                      className="w-full rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2 text-xs font-medium text-slate-500"
                    >
                      Active Plan
                    </button>
                  ) : isUpgrade ? (
                    <button
                      type="button"
                      onClick={() => setUpgradeTarget(plan)}
                      className="w-full rounded-lg bg-[#112D4E] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3F72AF]"
                    >
                      Request Upgrade
                    </button>
                  ) : (
                    <span className="block text-center text-[11px] text-slate-400">
                      Lower tier
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Subscription History & Billing Notice */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
          <div className="border-b border-[#DBE2EF] px-5 py-4">
            <h2 className="text-sm font-semibold text-[#112D4E]">
              Subscription History
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Event</th>
                  <th className="px-4 py-3 font-medium">Previous</th>
                  <th className="px-4 py-3 font-medium">Target</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE2EF]/70">
                {subscription.history.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F8FAFD]">
                    <td className="px-5 py-3 text-slate-500">
                      {formatDate(item.date)}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#112D4E]">
                      {item.event}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {item.previousPlan}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#112D4E]">
                      {item.currentPlan}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge
                        status={item.status === "Completed" ? "active" : "trial"}
                        label={item.status}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-dashed border-[#DBE2EF] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#112D4E]">
            Billing & Invoices
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Invoice PDFs and payment method management will appear here once
            the Stripe checkout session API is connected.
          </p>
        </div>
      </section>

      {upgradeTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmUpgrade}
            className="w-full max-w-md rounded-xl border border-[#DBE2EF] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#DBE2EF] pb-3">
              <h2 className="text-base font-semibold text-[#112D4E]">
                Request Upgrade to {upgradeTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => setUpgradeTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4 text-xs">
              <p className="text-slate-600">
                Select your preferred billing interval. Payment collection will
                be completed via Stripe once backend billing is enabled.
              </p>
              <div>
                <label className="mb-1 block font-medium text-[#112D4E]">
                  Billing Cycle
                </label>
                <select
                  value={billingCycle}
                  onChange={(e) =>
                    setBillingCycle(e.target.value as "monthly" | "annual")
                  }
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
                >
                  <option value="monthly">
                    Monthly ({formatCurrency(upgradeTarget.monthlyPrice)}/mo)
                  </option>
                  <option value="annual">
                    Annual ({formatCurrency(upgradeTarget.annualPrice)}/yr)
                  </option>
                </select>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setUpgradeTarget(null)}
                className="rounded-lg border border-[#DBE2EF] bg-white px-4 py-2 text-xs font-medium text-[#112D4E]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#112D4E] px-4 py-2 text-xs font-medium text-white hover:bg-[#3F72AF]"
              >
                Submit Upgrade Request
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
