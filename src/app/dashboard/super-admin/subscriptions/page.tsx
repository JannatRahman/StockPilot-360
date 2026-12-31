"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  DollarSign,
  Eye,
  History,
  RefreshCw,
  RotateCcw,
  Search,
  X,
  XCircle,
} from "lucide-react";
import { useSuperAdmin } from "@/components/dashboards/super-admin/SuperAdminContext";
import {
  EmptyState,
  KpiCard,
  PageHeader,
  PaginationControls,
  StatusBadge,
  formatCurrency,
  formatDate,
} from "@/components/dashboards/super-admin/ui";
import type { BillingCycle, Subscription } from "@/types/super-admin";

const PAGE_SIZE = 6;

export default function SubscriptionsManagementPage() {
  const { subscriptions, plans, changeSubscriptionPlan } = useSuperAdmin();

  const [search, setSearch] = useState("");
  const [planFilter, setPlanFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [cycleFilter, setCycleFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [detailSub, setDetailSub] = useState<Subscription | null>(null);
  const [changeSub, setChangeSub] = useState<Subscription | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>("monthly");
  const [historySub, setHistorySub] = useState<Subscription | null>(null);

  const summary = useMemo(() => {
    const active = subscriptions.filter((s) => s.status === "active").length;
    const trial = subscriptions.filter((s) => s.status === "trial").length;
    const expired = subscriptions.filter((s) => s.status === "expired").length;
    const cancelled = subscriptions.filter((s) => s.status === "cancelled").length;
    const mrr = subscriptions
      .filter((s) => s.status === "active")
      .reduce((acc, s) => acc + s.mrrContribution, 0);
    return {
      total: subscriptions.length,
      active,
      trial,
      expired,
      cancelled,
      mrr,
    };
  }, [subscriptions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscriptions.filter((sub) => {
      const matchesSearch =
        !q || sub.organizationName.toLowerCase().includes(q);
      const matchesPlan = planFilter === "all" || sub.planId === planFilter;
      const matchesStatus = statusFilter === "all" || sub.status === statusFilter;
      const matchesCycle = cycleFilter === "all" || sub.billingCycle === cycleFilter;
      const matchesDate = !dateFilter || sub.startDate >= dateFilter;
      return (
        matchesSearch &&
        matchesPlan &&
        matchesStatus &&
        matchesCycle &&
        matchesDate
      );
    });
  }, [subscriptions, search, planFilter, statusFilter, cycleFilter, dateFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const resetFilters = () => {
    setSearch("");
    setPlanFilter("all");
    setStatusFilter("all");
    setCycleFilter("all");
    setDateFilter("");
    setCurrentPage(1);
  };

  const openChangeModal = (sub: Subscription) => {
    setChangeSub(sub);
    setSelectedPlanId(sub.planId);
    setSelectedCycle(sub.billingCycle);
  };

  const handleSavePlanChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!changeSub || !selectedPlanId) return;
    changeSubscriptionPlan(changeSub.id, selectedPlanId, selectedCycle);
    setChangeSub(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscriptions"
        description="Demo subscription and billing view. Current subscription APIs are organization-scoped and do not provide platform-wide billing visibility."
      />

      {/* Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard title="Total" value={summary.total} icon={CreditCard} />
        <KpiCard title="Active" value={summary.active} icon={CheckCircle2} />
        <KpiCard title="Trial" value={summary.trial} icon={Clock} />
        <KpiCard title="Expired" value={summary.expired} icon={XCircle} />
        <KpiCard title="Cancelled" value={summary.cancelled} icon={XCircle} />
        <KpiCard
          title="MRR"
          value={formatCurrency(summary.mrr)}
          icon={DollarSign}
        />
      </section>

      {/* Filters */}
      <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by organization..."
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pl-9 pr-3 text-xs text-[#1A120B] placeholder:text-slate-400 focus:border-[#3C2A21] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by plan"
            value={planFilter}
            onChange={(e) => {
              setPlanFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
          >
            <option value="all">All Plans</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by subscription status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="trial">Trial</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            aria-label="Filter by billing cycle"
            value={cycleFilter}
            onChange={(e) => {
              setCycleFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
          >
            <option value="all">All Cycles</option>
            <option value="monthly">Monthly</option>
            <option value="annual">Annual</option>
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Start date from"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2.5 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
            />
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D5CEA3] bg-white px-2.5 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      {paginated.length === 0 ? (
        <EmptyState
          title="No subscriptions found"
          description="Try clearing or adjusting your subscription filters."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Organization</th>
                  <th className="px-4 py-3.5 font-medium">Plan</th>
                  <th className="px-4 py-3.5 font-medium">Billing Cycle</th>
                  <th className="px-4 py-3.5 font-medium">Status</th>
                  <th className="px-4 py-3.5 font-medium">Start Date</th>
                  <th className="px-4 py-3.5 font-medium">Renewal / Expiry</th>
                  <th className="px-4 py-3.5 font-medium">Amount</th>
                  <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {paginated.map((sub) => (
                  <tr key={sub.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-5 py-3.5 font-semibold text-[#1A120B]">
                      <Link
                        href={`/dashboard/super-admin/organizations/${sub.organizationId}`}
                        className="hover:text-[#3C2A21] hover:underline"
                      >
                        {sub.organizationName}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5">
                      <Link href={`/dashboard/super-admin/plans/${sub.planId}`}>
                        <StatusBadge status={sub.planName} />
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 capitalize text-slate-600">
                      {sub.billingCycle}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={sub.status} />
                    </td>
                    <td className="px-4 py-3.5 text-slate-500">
                      {formatDate(sub.startDate)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-500">
                      {formatDate(sub.renewalDate)}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#1A120B]">
                      {formatCurrency(sub.amount)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailSub(sub)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D5CEA3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
                        >
                          <Eye className="h-3 w-3" />
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={() => openChangeModal(sub)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#1A120B] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#3C2A21]"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Change Plan
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistorySub(sub)}
                          title="View subscription history"
                          className="inline-flex items-center gap-1 rounded-md border border-[#D5CEA3] bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-[#FAF8F2]"
                        >
                          <History className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationControls
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      {/* Subscription Details Modal */}
      {detailSub ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
              <h2 className="text-base font-semibold text-[#1A120B]">
                Subscription Details
              </h2>
              <button
                type="button"
                onClick={() => setDetailSub(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Subscription ID</dt>
                <dd className="font-mono font-medium text-[#1A120B]">{detailSub.id}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Organization</dt>
                <dd className="font-semibold text-[#1A120B]">
                  {detailSub.organizationName}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Plan</dt>
                <dd>
                  <StatusBadge status={detailSub.planName} />
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Billing Cycle</dt>
                <dd className="capitalize text-[#1A120B]">{detailSub.billingCycle}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Status</dt>
                <dd>
                  <StatusBadge status={detailSub.status} />
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Start Date</dt>
                <dd className="text-[#1A120B]">{formatDate(detailSub.startDate)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Renewal / Expiry</dt>
                <dd className="text-[#1A120B]">{formatDate(detailSub.renewalDate)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Billed Amount</dt>
                <dd className="font-semibold text-[#1A120B]">
                  {formatCurrency(detailSub.amount)}
                </dd>
              </div>
            </dl>
            <div className="mt-5 flex justify-between border-t border-[#D5CEA3] pt-4">
              <Link
                href={`/dashboard/super-admin/organizations/${detailSub.organizationId}`}
                className="text-xs font-medium text-[#3C2A21] hover:underline"
              >
                View Organization
              </Link>
              <Link
                href={`/dashboard/super-admin/plans/${detailSub.planId}`}
                className="text-xs font-medium text-[#3C2A21] hover:underline"
              >
                View Plan
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      {/* Change Plan Modal */}
      {changeSub ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSavePlanChange}
            className="w-full max-w-md rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
              <h2 className="text-base font-semibold text-[#1A120B]">
                Change Plan — {changeSub.organizationName}
              </h2>
              <button
                type="button"
                onClick={() => setChangeSub(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#1A120B]">
                  Target Subscription Plan
                </label>
                <select
                  value={selectedPlanId}
                  onChange={(e) => setSelectedPlanId(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id} disabled={p.status === "disabled"}>
                      {p.name} ({formatCurrency(p.monthlyPrice)}/mo)
                      {p.status === "disabled" ? " — Disabled" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#1A120B]">
                  Billing Cycle
                </label>
                <select
                  value={selectedCycle}
                  onChange={(e) => setSelectedCycle(e.target.value as BillingCycle)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
                >
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                </select>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setChangeSub(null)}
                className="rounded-lg border border-[#D5CEA3] bg-white px-4 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
              >
                Confirm Plan Change
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* History Modal */}
      {historySub ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
              <h2 className="text-base font-semibold text-[#1A120B]">
                Subscription History — {historySub.organizationName}
              </h2>
              <button
                type="button"
                onClick={() => setHistorySub(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5">
              {historySub.history.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#1A120B]">{entry.action}</p>
                    <p className="text-[11px] text-slate-500">
                      {entry.previousPlan} → {entry.currentPlan} •{" "}
                      {formatDate(entry.date)}
                    </p>
                  </div>
                  <span className="font-semibold text-[#1A120B]">
                    {formatCurrency(entry.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
