"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useOwner } from "@/components/dashboards/organization-owner/OwnerContext";
import {
  ConfirmDialog,
  EmptyState,
  KpiCard,
  PageHeader,
  PaginationControls,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/super-admin/ui";
import type { OrgAssignableRole, OrganizationMember } from "@/types/owner";

const ASSIGNABLE_ROLES: Exclude<OrgAssignableRole, "Organization Owner">[] = [
  "Organization Admin",
  "Inventory Manager",
  "Warehouse Manager",
  "Procurement Officer",
  "Sales Manager",
  "Finance Officer",
  "Viewer / Auditor",
];

const ALL_ORG_ROLES: OrgAssignableRole[] = [
  "Organization Owner",
  ...ASSIGNABLE_ROLES,
];

const PAGE_SIZE = 6;

export default function OwnerMembersPage() {
  const {
    members,
    invitations,
    currentPlan,
    activeOwnersCount,
    changeMemberRole,
    toggleMemberStatus,
    removeMember,
    sendInvitation,
    resendInvitation,
    cancelInvitation,
  } = useOwner();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] =
    useState<Exclude<OrgAssignableRole, "Organization Owner">>("Inventory Manager");

  const [detailMember, setDetailMember] = useState<OrganizationMember | null>(null);
  const [confirmToggle, setConfirmToggle] = useState<OrganizationMember | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<OrganizationMember | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const pendingInvitations = useMemo(
    () => invitations.filter((i) => i.status === "pending"),
    [invitations]
  );

  const userLimitReached =
    members.length + pendingInvitations.length >= currentPlan.maxUsers;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      const matchesSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q);
      const matchesRole = roleFilter === "all" || m.role === roleFilter;
      const matchesStatus = statusFilter === "all" || m.status === statusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [members, search, roleFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = sendInvitation(inviteEmail, inviteRole);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Unable to send invite." });
      return;
    }
    setInviteEmail("");
    setInviteOpen(false);
    setFeedback({
      type: "success",
      message: `Invitation created for ${inviteEmail.trim()} (${inviteRole}).`,
    });
  };

  const handleRoleChange = (memberId: string, nextRole: OrgAssignableRole) => {
    const res = changeMemberRole(memberId, nextRole);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Role update blocked." });
    } else {
      setFeedback({ type: "success", message: "Member role updated." });
    }
  };

  const resetFilters = () => {
    setSearch("");
    setRoleFilter("all");
    setStatusFilter("all");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organization Members"
        description="Manage team members, role assignments, and pending workspace invitations."
        badge={`${members.length} / ${currentPlan.maxUsers} Seats`}
        actions={
          <button
            type="button"
            disabled={userLimitReached}
            onClick={() => setInviteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3C2A21] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            Invite Member
          </button>
        }
      />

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

      {/* Overview KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard title="Total Members" value={members.length} icon={Users} />
        <KpiCard
          title="Active Members"
          value={members.filter((m) => m.status === "active").length}
          icon={UserCheck}
        />
        <KpiCard
          title="Inactive Members"
          value={members.filter((m) => m.status === "inactive").length}
          icon={UserMinus}
        />
        <KpiCard
          title="Pending Invitations"
          value={pendingInvitations.length}
          icon={Mail}
        />
      </section>

      {/* Filters */}
      <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search members by name or email..."
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pl-9 pr-3 text-xs text-[#1A120B] placeholder:text-slate-400 focus:border-[#3C2A21] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
          >
            <option value="all">All Roles</option>
            {ALL_ORG_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <button
              type="button"
              onClick={resetFilters}
              title="Reset filters"
              className="inline-flex shrink-0 items-center rounded-lg border border-[#D5CEA3] bg-white p-2 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Members Table */}
      {paginated.length === 0 ? (
        <EmptyState
          title="No members found"
          description="Try clearing your search or role filters."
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
                  <th className="px-5 py-3.5 font-medium">Member</th>
                  <th className="px-4 py-3.5 font-medium">Assigned Role</th>
                  <th className="px-4 py-3.5 font-medium">Status</th>
                  <th className="px-4 py-3.5 font-medium">Joined</th>
                  <th className="px-4 py-3.5 font-medium">Last Active</th>
                  <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {paginated.map((member) => {
                  const isLastActiveOwner =
                    member.role === "Organization Owner" &&
                    member.status === "active" &&
                    activeOwnersCount <= 1;

                  return (
                    <tr key={member.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#D5CEA3] text-xs font-semibold text-[#1A120B]">
                            {member.avatarInitials}
                          </span>
                          <div>
                            <p className="font-semibold text-[#1A120B]">
                              {member.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {member.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <select
                          aria-label={`Assign role for ${member.name}`}
                          value={member.role}
                          disabled={isLastActiveOwner}
                          onChange={(e) =>
                            handleRoleChange(
                              member.id,
                              e.target.value as OrgAssignableRole
                            )
                          }
                          className="rounded-lg border border-[#D5CEA3] bg-white px-2.5 py-1 text-xs font-medium text-[#1A120B] disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
                        >
                          {ALL_ORG_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={member.status} />
                      </td>
                      <td className="px-4 py-3.5 text-slate-500">
                        {formatDate(member.joinedAt)}
                      </td>
                      <td className="px-4 py-3.5 text-slate-500">
                        {formatDate(member.lastActiveAt)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailMember(member)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#D5CEA3] bg-white px-2 py-1 text-[11px] font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
                          >
                            <Eye className="h-3 w-3" />
                            View
                          </button>
                          <button
                            type="button"
                            disabled={isLastActiveOwner}
                            onClick={() => setConfirmToggle(member)}
                            title={
                              isLastActiveOwner
                                ? "Last active Organization Owner is protected"
                                : undefined
                            }
                            className="rounded-md border border-[#D5CEA3] bg-white px-2 py-1 text-[11px] font-medium text-[#1A120B] hover:bg-[#FAF8F2] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {member.status === "active"
                              ? "Deactivate"
                              : "Activate"}
                          </button>
                          <button
                            type="button"
                            disabled={isLastActiveOwner}
                            onClick={() => setConfirmRemove(member)}
                            title={
                              isLastActiveOwner
                                ? "Cannot remove the last active Organization Owner"
                                : "Remove member"
                            }
                            className="rounded-md border border-rose-200 bg-rose-50 p-1 text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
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

      {/* Pending Invitations */}
      <section className="rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-[#D5CEA3] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-[#1A120B]">
              Invitations
            </h2>
            <p className="text-xs text-slate-500">
              Track pending, accepted, or cancelled member invitations
            </p>
          </div>
          <span className="text-xs text-slate-500">
            {pendingInvitations.length} pending
          </span>
        </div>
        {invitations.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No invitations have been sent.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Assigned Role</th>
                  <th className="px-4 py-3 font-medium">Invited By</th>
                  <th className="px-4 py-3 font-medium">Sent</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {invitations.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-5 py-3 font-medium text-[#1A120B]">
                      {inv.email}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{inv.role}</td>
                    <td className="px-4 py-3 text-slate-600">{inv.invitedBy}</td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatDate(inv.sentAt)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={
                          inv.status === "pending"
                            ? "trial"
                            : inv.status === "accepted"
                            ? "active"
                            : "cancelled"
                        }
                        label={
                          inv.status.charAt(0).toUpperCase() + inv.status.slice(1)
                        }
                      />
                    </td>
                    <td className="px-5 py-3">
                      {inv.status === "pending" ? (
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              resendInvitation(inv.id);
                              setFeedback({
                                type: "success",
                                message: `Invitation resent to ${inv.email}.`,
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-[#D5CEA3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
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
      </section>

      {/* Invite Modal */}
      {inviteOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleInviteSubmit}
            className="w-full max-w-md rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
              <h2 className="text-base font-semibold text-[#1A120B]">
                Invite Organization Member
              </h2>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="colleague@apexsupply.io"
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Organization Role
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(
                      e.target.value as Exclude<
                        OrgAssignableRole,
                        "Organization Owner"
                      >
                    )
                  }
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded-lg border border-[#D5CEA3] bg-white px-4 py-2 text-xs font-medium text-[#1A120B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
              >
                Send Invitation
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Member Details Modal */}
      {detailMember ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
              <h2 className="text-base font-semibold text-[#1A120B]">
                Member Details
              </h2>
              <button
                type="button"
                onClick={() => setDetailMember(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Full Name</dt>
                <dd className="font-semibold text-[#1A120B]">{detailMember.name}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Email</dt>
                <dd className="text-[#1A120B]">{detailMember.email}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Role</dt>
                <dd className="font-medium text-[#1A120B]">{detailMember.role}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Department</dt>
                <dd className="text-[#1A120B]">{detailMember.department}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Status</dt>
                <dd>
                  <StatusBadge status={detailMember.status} />
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Joined</dt>
                <dd className="text-[#1A120B]">{formatDate(detailMember.joinedAt)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Last Active</dt>
                <dd className="text-[#1A120B]">
                  {formatDate(detailMember.lastActiveAt)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmToggle)}
        title={
          confirmToggle?.status === "active"
            ? `Deactivate ${confirmToggle.name}?`
            : `Activate ${confirmToggle?.name}?`
        }
        description={
          confirmToggle?.status === "active"
            ? "This member will lose access to the organization workspace until reactivated."
            : "This member will regain access to the organization workspace."
        }
        confirmLabel={
          confirmToggle?.status === "active" ? "Deactivate" : "Activate"
        }
        confirmTone={confirmToggle?.status === "active" ? "danger" : "primary"}
        onConfirm={() => {
          if (!confirmToggle) return;
          const res = toggleMemberStatus(confirmToggle.id);
          if (!res.ok) {
            setFeedback({ type: "error", message: res.error ?? "Action blocked." });
          }
        }}
        onClose={() => setConfirmToggle(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmRemove)}
        title={`Remove ${confirmRemove?.name} from organization?`}
        description="Removing this member revokes all workspace roles and access immediately."
        confirmLabel="Remove Member"
        confirmTone="danger"
        onConfirm={() => {
          if (!confirmRemove) return;
          const res = removeMember(confirmRemove.id);
          if (!res.ok) {
            setFeedback({ type: "error", message: res.error ?? "Removal blocked." });
          } else {
            setFeedback({
              type: "success",
              message: `${confirmRemove.name} removed from organization.`,
            });
          }
        }}
        onClose={() => setConfirmRemove(null)}
      />
    </div>
  );
}
