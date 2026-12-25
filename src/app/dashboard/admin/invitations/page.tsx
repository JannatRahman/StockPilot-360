"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Mail,
  RefreshCw,
  Send,
  X,
  XCircle,
} from "lucide-react";
import {
  ADMIN_ASSIGNABLE_ROLES,
  useAdmin,
} from "@/components/dashboards/admin/AdminContext";
import {
  EmptyState,
  KpiCard,
  PageHeader,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/super-admin/ui";
import type { AdminAssignableRole } from "@/types/admin";

export default function AdminInvitationsPage() {
  const {
    members,
    invitations,
    planLimits,
    sendInvitation,
    resendInvitation,
    cancelInvitation,
  } = useAdmin();

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AdminAssignableRole>("Inventory Manager");
  const [message, setMessage] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const summary = useMemo(
    () => ({
      total: invitations.length,
      pending: invitations.filter((i) => i.status === "pending").length,
      accepted: invitations.filter((i) => i.status === "accepted").length,
      expired: invitations.filter((i) => i.status === "expired").length,
    }),
    [invitations]
  );

  const seatsUsed = members.length + summary.pending;
  const limitReached = seatsUsed >= planLimits.maxUsers;

  const filtered = useMemo(
    () =>
      invitations.filter(
        (i) => statusFilter === "all" || i.status === statusFilter
      ),
    [invitations, statusFilter]
  );

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const res = sendInvitation(email, role, message);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Invite failed." });
      return;
    }
    setEmail("");
    setMessage("");
    setFeedback({
      type: "success",
      message: `Invitation created for ${email.trim()} (${role}) in session state.`,
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invitations & Access Management"
        description="Invite new operational members and track pending, accepted, or expired invitations."
        badge={`${seatsUsed} / ${planLimits.maxUsers} Seats Used`}
      />

      {limitReached ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          Workspace user limit ({planLimits.maxUsers}) has been reached.
          Please contact your Organization Owner to upgrade the subscription.
        </div>
      ) : null}

      {feedback ? (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            {feedback.message}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notice"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard title="Total Invitations" value={summary.total} icon={Mail} />
        <KpiCard title="Pending" value={summary.pending} icon={Clock} />
        <KpiCard
          title="Accepted"
          value={summary.accepted}
          icon={CheckCircle2}
        />
        <KpiCard title="Expired" value={summary.expired} icon={XCircle} />
      </section>

      {/* Send Invitation Form */}
      <form
        onSubmit={handleSend}
        className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs"
      >
        <h2 className="text-sm font-semibold text-[#112D4E]">
          Send Workspace Invitation
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Assign an authorized operational role. Owner and Super Admin roles
          cannot be invited by Organization Admins.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="email"
            required
            disabled={limitReached}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="colleague@apexsupply.io"
            className="rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2 text-xs text-[#112D4E] focus:border-[#3F72AF] focus:bg-white focus:outline-none disabled:opacity-50"
          />
          <select
            aria-label="Select role for invitation"
            disabled={limitReached}
            value={role}
            onChange={(e) => setRole(e.target.value as AdminAssignableRole)}
            className="rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2 text-xs text-[#112D4E] focus:border-[#3F72AF] focus:outline-none disabled:opacity-50"
          >
            {ADMIN_ASSIGNABLE_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <input
            type="text"
            disabled={limitReached}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Optional welcome note..."
            className="rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2 text-xs text-[#112D4E] focus:border-[#3F72AF] focus:bg-white focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={limitReached}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#112D4E] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3F72AF] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            Send Invitation
          </button>
        </div>
      </form>

      {/* Invitations Table */}
      <div className="overflow-hidden rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DBE2EF] px-5 py-4">
          <h2 className="text-sm font-semibold text-[#112D4E]">
            Invitation History
          </h2>
          <select
            aria-label="Filter invitations by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-1.5 text-xs text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="accepted">Accepted</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No invitations in this status"
              description="Try selecting All Statuses or sending a new invitation."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Email</th>
                  <th className="px-4 py-3.5 font-medium">Assigned Role</th>
                  <th className="px-4 py-3.5 font-medium">Sent Date</th>
                  <th className="px-4 py-3.5 font-medium">Expiry Date</th>
                  <th className="px-4 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE2EF]/70">
                {filtered.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#F8FAFD]">
                    <td className="px-5 py-3.5 font-medium text-[#112D4E]">
                      {inv.email}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{inv.role}</td>
                    <td className="px-4 py-3.5 text-slate-500">
                      {formatDate(inv.sentAt)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-500">
                      {formatDate(inv.expiresAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge
                        status={
                          inv.status === "pending"
                            ? "trial"
                            : inv.status === "accepted"
                            ? "active"
                            : inv.status === "expired"
                            ? "expired"
                            : "cancelled"
                        }
                        label={
                          inv.status.charAt(0).toUpperCase() + inv.status.slice(1)
                        }
                      />
                    </td>
                    <td className="px-5 py-3.5">
                      {inv.status === "pending" ? (
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              resendInvitation(inv.id);
                              setFeedback({
                                type: "success",
                                message: `Resent invitation to ${inv.email}.`,
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-[#DBE2EF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#112D4E] hover:bg-[#F8FAFD]"
                          >
                            <RefreshCw className="h-3 w-3" />
                            Resend
                          </button>
                          <button
                            type="button"
                            onClick={() => cancelInvitation(inv.id)}
                            className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <span className="block text-right text-[11px] text-slate-400">
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
