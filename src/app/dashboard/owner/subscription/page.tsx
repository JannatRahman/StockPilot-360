"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Info,
  Loader2,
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
} from "@/components/dashboards/organization-owner/OwnerUi";
import type { OwnerPlanTier } from "@/types/owner";

interface LivePaymentRecord {
  id: string;
  stripeInvoiceId: string;
  amountCents: number;
  currency: string;
  status: string;
  invoiceUrl: string | null;
  paidAt: string;
}

interface LiveSubscriptionRecord {
  planId: string;
  planName: string;
  status: string;
  billingCycle: "monthly" | "annual";
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}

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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [liveSub, setLiveSub] = useState<LiveSubscriptionRecord | null>(null);
  const [livePayments, setLivePayments] = useState<LivePaymentRecord[]>([]);
  const checkoutIntentRef = useRef<{ intent: string; key: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/subscriptions", { credentials: "include", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.subscription) setLiveSub(data.subscription);
        if (Array.isArray(data.payments)) setLivePayments(data.payments);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  const handleConfirmUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upgradeTarget) return;
    setErrorMsg(null);
    setNotice(null);
    setBusyAction("checkout");

    try {
      const intent = `${upgradeTarget.id}:${billingCycle}`;
      if (checkoutIntentRef.current?.intent !== intent) {
        checkoutIntentRef.current = { intent, key: crypto.randomUUID() };
      }
      const res = await fetch("/api/checkout-sessions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": checkoutIntentRef.current.key,
        },
        credentials: "include",
        body: JSON.stringify({
          planId: upgradeTarget.id,
          billingCycle,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to start Stripe Checkout.");
        requestPlanUpgrade(upgradeTarget.id, billingCycle);
        setUpgradeTarget(null);
        return;
      }
      if (data.url) {
        checkoutIntentRef.current = null;
        window.location.href = data.url;
        return;
      }
    } catch {
      setErrorMsg("Network error while creating Stripe Checkout session.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenPortal = async () => {
    setErrorMsg(null);
    setBusyAction("portal");
    try {
      const res = await fetch("/api/v1/subscriptions/portal", {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to open Stripe Customer Portal.");
        return;
      }
      if (data.url) {
        window.location.href = data.url;
      }
    } catch {
      setErrorMsg("Network error while opening Stripe Customer Portal.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleCancelAtPeriodEnd = async () => {
    setErrorMsg(null);
    setNotice(null);
    const nextAction = liveSub?.cancelAtPeriodEnd
      ? "reactivate"
      : "cancel_at_period_end";
    setBusyAction("cancel");
    try {
      const res = await fetch("/api/v1/subscriptions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: nextAction }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to update cancellation setting.");
        return;
      }
      if (data.subscription) {
        setLiveSub(data.subscription);
        setNotice(
          data.subscription.cancelAtPeriodEnd
            ? "Subscription scheduled to cancel at the end of the current billing period."
            : "Subscription renewal reactivated."
        );
      }
    } catch {
      setErrorMsg("Network error while updating subscription.");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscription & Billing"
        description="View your organization's active plan, included entitlements, and manage Stripe billing."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {liveSub?.stripeCustomerId && (
              <button
                type="button"
                disabled={busyAction === "portal"}
                onClick={handleOpenPortal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14533C] px-3.5 py-2 text-xs font-medium text-[#E5E5CB] hover:bg-[#0B221E] disabled:opacity-60"
              >
                {busyAction === "portal" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ExternalLink className="h-3.5 w-3.5" />
                )}
                Stripe Billing Portal
              </button>
            )}
            <Link
              href="/dashboard/owner/usage"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-white px-3.5 py-2 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--sp-surface-muted)]"
            >
              View Usage & Limits
              <ArrowUpRight className="h-3.5 w-3.5 text-[var(--sp-primary)]" />
            </Link>
          </div>
        }
      />

      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-accent-soft)]/40 px-4 py-3 text-xs font-medium text-[var(--foreground)]"
        >
          <Info className="h-4 w-4 shrink-0 text-[var(--sp-primary)]" />
          {notice}
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          <Info className="h-4 w-4 shrink-0 text-rose-600" />
          {errorMsg}
        </div>
      ) : null}

      {/* Current Subscription Overview + Plan Features */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between border-b border-[var(--sp-border)] pb-3">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[var(--sp-primary)]" />
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                Current Subscription Overview
              </h2>
            </div>
            <StatusBadge status={subscription.status} />
          </div>
          <dl className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <dt className="text-slate-500">Current Plan</dt>
              <dd className="mt-1 text-base font-bold text-[var(--foreground)]">
                {subscription.planName}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Billing Interval</dt>
              <dd className="mt-1 font-semibold capitalize text-[var(--foreground)]">
                {subscription.billingCycle} (
                {formatCurrency(subscription.price)})
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Start Date</dt>
              <dd className="mt-1 font-medium text-[var(--foreground)]">
                {formatDate(subscription.startDate)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Next Renewal Date</dt>
              <dd className="mt-1 font-medium text-[var(--foreground)]">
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

        <div className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between border-b border-[var(--sp-border)] pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--sp-primary)]" />
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                Current Plan Limits & Features
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-lg bg-[var(--sp-surface-muted)] p-3">
              <p className="text-slate-500">Max Users</p>
              <p className="mt-1 text-sm font-bold text-[var(--foreground)]">
                {formatNumber(currentPlan.maxUsers)}
              </p>
            </div>
            <div className="rounded-lg bg-[var(--sp-surface-muted)] p-3">
              <p className="text-slate-500">Warehouses</p>
              <p className="mt-1 text-sm font-bold text-[var(--foreground)]">
                {formatNumber(currentPlan.maxWarehouses)}
              </p>
            </div>
            <div className="rounded-lg bg-[var(--sp-surface-muted)] p-3">
              <p className="text-slate-500">Products</p>
              <p className="mt-1 text-sm font-bold text-[var(--foreground)]">
                {formatNumber(currentPlan.maxProducts)}
              </p>
            </div>
            <div className="rounded-lg bg-[var(--sp-surface-muted)] p-3">
              <p className="text-slate-500">Storage</p>
              <p className="mt-1 text-sm font-bold text-[var(--foreground)]">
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
          <h2 className="text-sm font-semibold text-[var(--foreground)]">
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
                    ? "border-[#1A120B] bg-white ring-1 ring-[#1A120B]"
                    : "border-[var(--sp-border)] bg-white"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-[var(--foreground)]">
                      {plan.name}
                    </h3>
                    {isCurrent ? (
                      <StatusBadge status="active" label="Current" />
                    ) : null}
                  </div>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-[var(--foreground)]">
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

                <div className="mt-5 border-t border-[var(--sp-border)] pt-4">
                  {isCurrent ? (
                    <button
                      type="button"
                      disabled
                      className="w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2 text-xs font-medium text-slate-500"
                    >
                      Active Plan
                    </button>
                  ) : isUpgrade ? (
                    <button
                      type="button"
                      onClick={() => setUpgradeTarget(plan)}
                      className="w-full rounded-lg bg-[#0B221E] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#14533C]"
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
        <div className="lg:col-span-2 rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] shadow-xs">
          <div className="border-b border-[var(--sp-border)] px-5 py-4">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Subscription History
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--sp-border)] bg-[var(--sp-surface-muted)] text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Event</th>
                  <th className="px-4 py-3 font-medium">Previous</th>
                  <th className="px-4 py-3 font-medium">Target</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sp-border)]">
                {subscription.history.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--sp-surface-muted)]">
                    <td className="px-5 py-3 text-slate-500">
                      {formatDate(item.date)}
                    </td>
                    <td className="px-4 py-3 font-medium text-[var(--foreground)]">
                      {item.event}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {item.previousPlan}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[var(--foreground)]">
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

        <div className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-[var(--foreground)]">
            Billing, Invoices & Cancellation
          </h2>
          {livePayments.length > 0 ? (
            <ul className="mt-3 space-y-2 text-xs">
              {livePayments.map((pay) => (
                <li
                  key={pay.id}
                  className="flex items-center justify-between rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2"
                >
                  <div>
                    <p className="font-semibold text-[var(--foreground)]">
                      ${(pay.amountCents / 100).toFixed(2)}{" "}
                      <span className="uppercase">{pay.currency}</span>
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {formatDate(pay.paidAt)} Â· {pay.status}
                    </p>
                  </div>
                  {pay.invoiceUrl ? (
                    <a
                      href={pay.invoiceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[var(--sp-primary)] hover:underline"
                    >
                      Invoice
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Stripe invoice PDFs and payment receipts appear here automatically after checkout and webhook sync.
            </p>
          )}
          <div className="mt-4 border-t border-[var(--sp-border)] pt-3">
            <button
              type="button"
              disabled={busyAction === "cancel"}
              onClick={handleToggleCancelAtPeriodEnd}
              className="w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2 text-xs font-semibold text-[var(--sp-primary)] hover:bg-[#EFEBD6] disabled:opacity-60"
            >
              {liveSub?.cancelAtPeriodEnd
                ? "Reactivate Renewal"
                : "Cancel at Period End"}
            </button>
          </div>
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
            className="w-full max-w-md rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--sp-border)] pb-3">
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                Subscribe to {upgradeTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => {
                  checkoutIntentRef.current = null;
                  setUpgradeTarget(null);
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4 text-xs">
              <p className="text-slate-600">
                Select your billing interval and proceed to Stripe-hosted Checkout to activate your organization&apos;s subscription.
              </p>
              <div>
                <label className="mb-1 block font-medium text-[var(--foreground)]">
                  Billing Cycle
                </label>
                <select
                  value={billingCycle}
                  onChange={(e) => {
                    checkoutIntentRef.current = null;
                    setBillingCycle(e.target.value as "monthly" | "annual");
                  }}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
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
                onClick={() => {
                  checkoutIntentRef.current = null;
                  setUpgradeTarget(null);
                }}
                className="rounded-lg border border-[#D5CEA3] bg-white px-4 py-2 text-xs font-medium text-[#1A120B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction === "checkout"}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14533C] px-4 py-2 text-xs font-medium text-[#E5E5CB] hover:bg-[#0B221E] disabled:opacity-60"
              >
                {busyAction === "checkout" && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Continue to Stripe Checkout
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
