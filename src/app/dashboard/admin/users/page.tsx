"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Lock,
  Mail,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  ADMIN_ASSIGNABLE_ROLES,
  useAdmin,
} from "@/components/dashboards/admin/AdminContext";
import {
  ConfirmDialog,
  EmptyState,
  KpiCard,
  PageHeader,
  PaginationControls,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/super-admin/ui";
import { OWNER_ROLE_DEFINITIONS } from "@/data/owner/workspace";
import type { AdminAssignableRole, AdminMemberRecord } from "@/types/admin";

const PAGE_SIZE = 6;

export default function AdminUsersPage() {
  const {
    members,
    invitations,
    activities,
    assignOperationalRole,
    updateMemberDepartment,
    toggleMemberStatus,
    removeMember,
  } = useAdmin();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);

  const [detailMember, setDetailMember] = useState<AdminMemberRecord | null>(
    null
  );
  const [editDept, setEditDept] = useState("");
  const [confirmToggle, setConfirmToggle] = useState<AdminMemberRecord | null>(
    null
  );
  const [confirmRemove, setConfirmRemove] = useState<AdminMemberRecord | null>(
    null
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const pendingInvitations = useMemo(
    () => invitations.filter((i) => i.status === "pending"),
    [invitations]
  );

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

  const resetFilters = () => {
    setSearch("");
    setRoleFilter("all");
    setStatusFilter("all");
    setCurrentPage(1);
  };

  const openDetails = (member: AdminMemberRecord) => {
    setDetailMember(member);
    setEditDept(member.department);
  };

  const handleSaveDept = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailMember) return;
    const res = updateMemberDepartment(detailMember.id, editDept);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Update failed." });
    } else {
      setFeedback({
        type: "success",
        message: `Updated department for ${detailMember.name}.`,
      });
      setDetailMember({ ...detailMember, department: editDept.trim() });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organization Users"
        description="View and manage organization members within authorized administrative boundaries."
        badge={`${members.length} Members`}
        actions={
          <Link
            href="/dashboard/admin/invitations"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#112D4E] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3F72AF]"
          >
            <UserPlus className="h-4 w-4" />
            Invite Member
          </Link>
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

      {/* User Overview KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard title="Total Users" value={members.length} icon={Users} />
        <KpiCard
          title="Active Users"
          value={members.filter((m) => m.status === "active").length}
          icon={UserCheck}
        />
        <KpiCard
          title="Inactive Users"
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
      <div className="rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs">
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
              placeholder="Search by name or email..."
              className="w-full rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] py-2 pl-9 pr-3 text-xs text-[#112D4E] placeholder:text-slate-400 focus:border-[#3F72AF] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2 text-xs text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
          >
            <option value="all">All Roles</option>
            {OWNER_ROLE_DEFINITIONS.map((r) => (
              <option key={r.id} value={r.name}>
                {r.name}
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
              className="w-full rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2 text-xs text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="pending_invites">Pending Invitations</option>
            </select>
            <button
              type="button"
              onClick={resetFilters}
              title="Reset filters"
              className="inline-flex shrink-0 items-center rounded-lg border border-[#DBE2EF] bg-white p-2 text-xs font-medium text-[#112D4E] hover:bg-[#F8FAFD]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Pending Invitations View when selected */}
      {statusFilter === "pending_invites" ? (
        <div className="overflow-hidden rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#DBE2EF] px-5 py-4">
            <h2 className="text-sm font-semibold text-[#112D4E]">
              Pending Invitations
            </h2>
            <Link
              href="/dashboard/admin/invitations"
              className="text-xs font-medium text-[#3F72AF] hover:underline"
            >
              Manage in Invitations
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Assigned Role</th>
                  <th className="px-4 py-3 font-medium">Sent</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE2EF]/70">
                {pendingInvitations.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#F8FAFD]">
                    <td className="px-5 py-3 font-medium text-[#112D4E]">
                      {inv.email}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{inv.role}</td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatDate(inv.sentAt)}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status="trial" label="Pending" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : paginated.length === 0 ? (
        <EmptyState
          title="No members match your filters"
          description="Try clearing or adjusting your search or role filters."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg bg-[#112D4E] px-4 py-2 text-xs font-medium text-white hover:bg-[#3F72AF]"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Member</th>
                  <th className="px-4 py-3.5 font-medium">Assigned Role</th>
                  <th className="px-4 py-3.5 font-medium">Status</th>
                  <th className="px-4 py-3.5 font-medium">Date Joined</th>
                  <th className="px-4 py-3.5 font-medium">Last Activity</th>
                  <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE2EF]/70">
                {paginated.map((member) => {
                  const isProtected =
                    member.role === "Organization Owner" ||
                    member.role === "Organization Admin";

                  return (
                    <tr key={member.id} className="hover:bg-[#F8FAFD]">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#DBE2EF] text-xs font-semibold text-[#112D4E]">
                            {member.avatarInitials}
                          </span>
                          <div>
                            <p className="font-semibold text-[#112D4E]">
                              {member.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {member.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {isProtected ? (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-2.5 py-1 text-xs font-medium text-[#112D4E]">
                            <Lock className="h-3 w-3 text-slate-400" />
                            {member.role}
                          </span>
                        ) : (
                          <select
                            aria-label={`Assign role for ${member.name}`}
                            value={member.role}
                            onChange={(e) => {
                              const res = assignOperationalRole(
                                member.id,
                                e.target.value as AdminAssignableRole
                              );
                              if (!res.ok) {
                                setFeedback({
                                  type: "error",
                                  message: res.error ?? "Role update blocked.",
                                });
                              } else {
                                setFeedback({
                                  type: "success",
                                  message: `Updated role for ${member.name}.`,
                                });
                              }
                            }}
                            className="rounded-lg border border-[#DBE2EF] bg-white px-2.5 py-1 text-xs font-medium text-[#112D4E]"
                          >
                            {ADMIN_ASSIGNABLE_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        )}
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
                            onClick={() => openDetails(member)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#DBE2EF] bg-white px-2 py-1 text-[11px] font-medium text-[#112D4E] hover:bg-[#F8FAFD]"
                          >
                            <Eye className="h-3 w-3" />
                            View
                          </button>
                          <button
                            type="button"
                            disabled={isProtected}
                            onClick={() => setConfirmToggle(member)}
                            title={
                              isProtected
                                ? "Protected Owner/Admin accounts cannot be modified by Admin"
                                : undefined
                            }
                            className="rounded-md border border-[#DBE2EF] bg-white px-2 py-1 text-[11px] font-medium text-[#112D4E] hover:bg-[#F8FAFD] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {member.status === "active"
                              ? "Deactivate"
                              : "Activate"}
                          </button>
                          <button
                            type="button"
                            disabled={isProtected}
                            onClick={() => setConfirmRemove(member)}
                            title={
                              isProtected
                                ? "Protected Owner/Admin accounts cannot be removed"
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

      {/* Member Details & Permitted Edit Modal */}
      {detailMember ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-[#DBE2EF] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#DBE2EF] pb-3">
              <h2 className="text-base font-semibold text-[#112D4E]">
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
                <dd className="font-semibold text-[#112D4E]">{detailMember.name}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Email</dt>
                <dd className="text-[#112D4E]">{detailMember.email}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Role</dt>
                <dd className="font-medium text-[#112D4E]">{detailMember.role}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Status</dt>
                <dd>
                  <StatusBadge status={detailMember.status} />
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Joined</dt>
                <dd className="text-[#112D4E]">{formatDate(detailMember.joinedAt)}</dd>
              </div>
            </dl>

            {detailMember.role !== "Organization Owner" &&
            detailMember.role !== "Organization Admin" ? (
              <form
                onSubmit={handleSaveDept}
                className="mt-4 space-y-2 border-t border-[#DBE2EF] pt-4 text-xs"
              >
                <label className="block font-medium text-[#112D4E]">
                  Department (Permitted Edit)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editDept}
                    onChange={(e) => setEditDept(e.target.value)}
                    className="flex-1 rounded-lg border border-[#DBE2EF] px-3 py-1.5 text-xs text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#112D4E] px-3 py-1.5 font-medium text-white hover:bg-[#3F72AF]"
                  >
                    Save
                  </button>
                </div>
              </form>
            ) : null}

            <div className="mt-4 border-t border-[#DBE2EF] pt-3">
              <p className="mb-2 text-xs font-semibold text-[#112D4E]">
                Recent Related Activity
              </p>
              <div className="space-y-1.5">
                {activities
                  .filter(
                    (a) =>
                      a.relatedEntity === detailMember.id ||
                      a.performedBy === detailMember.name
                  )
                  .slice(0, 2)
                  .map((a) => (
                    <p key={a.id} className="text-[11px] text-slate-600">
                      • {a.activity} ({a.timestamp.slice(0, 10)})
                    </p>
                  ))}
              </div>
            </div>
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
            ? "This operational member will lose workspace access until reactivated."
            : "This operational member will regain workspace access."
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
        title={`Remove ${confirmRemove?.name}?`}
        description="Removing this member revokes their organization access immediately."
        confirmLabel="Remove Member"
        confirmTone="danger"
        onConfirm={() => {
          if (!confirmRemove) return;
          const res = removeMember(confirmRemove.id);
          if (!res.ok) {
            setFeedback({ type: "error", message: res.error ?? "Removal blocked." });
          }
        }}
        onClose={() => setConfirmRemove(null)}
      />
    </div>
  );
}
