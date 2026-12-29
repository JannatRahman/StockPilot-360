"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Eye,
  RotateCcw,
  Search,
  ThumbsDown,
  ThumbsUp,
  X,
  XCircle,
} from "lucide-react";
import { useOwner } from "@/components/dashboards/organization-owner/OwnerContext";
import {
  EmptyState,
  KpiCard,
  PageHeader,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/organization-owner/OwnerUi";
import type { ApprovalRequest } from "@/types/owner";

export default function OwnerApprovalsPage() {
  const { approvals, approveRequest, rejectRequest } = useOwner();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [selectedReq, setSelectedReq] = useState<ApprovalRequest | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ApprovalRequest | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const summary = useMemo(
    () => ({
      pending: approvals.filter((a) => a.status === "pending").length,
      approved: approvals.filter((a) => a.status === "approved").length,
      rejected: approvals.filter((a) => a.status === "rejected").length,
      total: approvals.length,
    }),
    [approvals]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return approvals.filter((a) => {
      const matchesSearch =
        !q ||
        a.id.toLowerCase().includes(q) ||
        a.title.toLowerCase().includes(q) ||
        a.submittedBy.toLowerCase().includes(q);
      const matchesStatus = statusFilter === "all" || a.status === statusFilter;
      const matchesCategory =
        categoryFilter === "all" || a.category === categoryFilter;
      return matchesSearch && matchesStatus && matchesCategory;
    });
  }, [approvals, search, statusFilter, categoryFilter]);

  const handleApprove = (req: ApprovalRequest) => {
    approveRequest(req.id);
    setSelectedReq(null);
    setFeedback(`Approved request ${req.id} and recorded in organization audit logs.`);
  };

  const handleRejectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    rejectRequest(rejectTarget.id, rejectReason);
    setFeedback(
      `Rejected request ${rejectTarget.id} and recorded reason in organization audit logs.`
    );
    setRejectTarget(null);
    setRejectReason("");
    setSelectedReq(null);
  };

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setCategoryFilter("all");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Approval Management"
        description="Review high-value stock adjustments, large transfers, and threshold purchase orders."
        badge={`${summary.pending} Pending`}
      />

      {feedback ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard title="Total Requests" value={summary.total} icon={Clock} />
        <KpiCard title="Pending Review" value={summary.pending} icon={Clock} />
        <KpiCard
          title="Approved"
          value={summary.approved}
          icon={CheckCircle2}
        />
        <KpiCard title="Rejected" value={summary.rejected} icon={XCircle} />
      </section>

      {/* Filters */}
      <div className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by request ID, title, or submitter..."
              className="w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] py-2 pl-9 pr-3 text-xs text-[var(--foreground)] placeholder:text-slate-400 focus:border-[var(--sp-primary)] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2 text-xs text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
          >
            <option value="all">All Categories</option>
            <option value="High-Value Stock Adjustment">
              High-Value Stock Adjustment
            </option>
            <option value="Large Warehouse Transfer">
              Large Warehouse Transfer
            </option>
            <option value="Purchase Order Threshold">
              Purchase Order Threshold
            </option>
            <option value="Administrative Change">Administrative Change</option>
          </select>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2 text-xs text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
            <button
              type="button"
              onClick={resetFilters}
              title="Reset filters"
              className="inline-flex shrink-0 items-center rounded-lg border border-[var(--sp-border)] bg-white p-2 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--sp-surface-muted)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Approvals Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No approval requests match your filters"
          description="Try clearing your search or status filter."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg bg-[#0B221E] px-4 py-2 text-xs font-medium text-white hover:bg-[#14533C]"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--sp-border)] bg-[var(--sp-surface-muted)] text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Request ID</th>
                  <th className="px-4 py-3.5 font-medium">Category</th>
                  <th className="px-4 py-3.5 font-medium">Description</th>
                  <th className="px-4 py-3.5 font-medium">Submitted By</th>
                  <th className="px-4 py-3.5 font-medium">Date</th>
                  <th className="px-4 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sp-border)]">
                {filtered.map((req) => (
                  <tr key={req.id} className="hover:bg-[var(--sp-surface-muted)]">
                    <td className="px-5 py-3.5 font-mono font-semibold text-[var(--foreground)]">
                      {req.id}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{req.category}</td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[var(--foreground)]">{req.title}</p>
                      <p className="text-[11px] text-slate-500">
                        {req.amountOrImpact}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-[var(--foreground)]">
                        {req.submittedBy}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {req.submittedByRole}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-500">
                      {formatDate(req.submittedAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge
                        status={
                          req.status === "pending"
                            ? "trial"
                            : req.status === "approved"
                            ? "active"
                            : "suspended"
                        }
                        label={
                          req.status.charAt(0).toUpperCase() +
                          req.status.slice(1)
                        }
                      />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedReq(req)}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--sp-border)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--foreground)] hover:bg-[var(--sp-surface-muted)]"
                        >
                          <Eye className="h-3 w-3" />
                          Details
                        </button>
                        {req.status === "pending" ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleApprove(req)}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                            >
                              <ThumbsUp className="h-3 w-3" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectTarget(req)}
                              className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-rose-700"
                            >
                              <ThumbsDown className="h-3 w-3" />
                              Reject
                            </button>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Request Details Modal */}
      {selectedReq ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--sp-border)] pb-3">
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                Request {selectedReq.id} — {selectedReq.category}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedReq(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <p className="text-sm font-semibold text-[var(--foreground)]">
                {selectedReq.title}
              </p>
              <p className="text-slate-600">{selectedReq.description}</p>
              <dl className="grid grid-cols-2 gap-3 rounded-lg bg-[var(--sp-surface-muted)] p-3">
                <div>
                  <dt className="text-slate-500">Submitted By</dt>
                  <dd className="font-semibold text-[var(--foreground)]">
                    {selectedReq.submittedBy} ({selectedReq.submittedByRole})
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Impact / Value</dt>
                  <dd className="font-semibold text-[var(--foreground)]">
                    {selectedReq.amountOrImpact}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Submitted Date</dt>
                  <dd className="text-[var(--foreground)]">
                    {formatDate(selectedReq.submittedAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Status</dt>
                  <dd>
                    <StatusBadge
                      status={
                        selectedReq.status === "pending"
                          ? "trial"
                          : selectedReq.status === "approved"
                          ? "active"
                          : "suspended"
                      }
                      label={selectedReq.status}
                    />
                  </dd>
                </div>
              </dl>
              {selectedReq.rejectionReason ? (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800">
                  <strong>Rejection Reason:</strong> {selectedReq.rejectionReason}
                </div>
              ) : null}
            </div>
            {selectedReq.status === "pending" ? (
              <div className="mt-6 flex justify-end gap-2.5 border-t border-[var(--sp-border)] pt-4">
                <button
                  type="button"
                  onClick={() => setRejectTarget(selectedReq)}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => handleApprove(selectedReq)}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  Approve Request
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Reject Reason Modal */}
      {rejectTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleRejectSubmit}
            className="w-full max-w-md rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--sp-border)] pb-3">
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                Reject Request {rejectTarget.id}
              </h2>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 text-xs">
              <label className="mb-1 block font-medium text-[var(--foreground)]">
                Rejection Reason
              </label>
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explain why this request is being declined..."
                className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
              />
            </div>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-lg border border-[var(--sp-border)] bg-white px-4 py-2 text-xs font-medium text-[var(--foreground)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
