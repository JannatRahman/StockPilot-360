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
import { useOrganization } from "@/hooks/use-organization";
import {
  ConfirmDialog,
  EmptyState,
  KpiCard,
  PageHeader,
  PaginationControls,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/organization-owner/OwnerUi";
import type { OwnerMembershipApiStatus, OwnerMembershipView } from "@/types/owner-api";

const PAGE_SIZE = 6;

export default function OwnerMembersPage() {
  const { organizationId } = useOrganization();
  return <OwnerMembersContent key={organizationId ?? "no-organization"} />;
}

function OwnerMembersContent() {
  const {
    apiMembers,
    filteredApiMembers,
    apiInvitations,
    apiRoles,
    apiMembersLoading,
    apiInvitationsLoading,
    apiRolesLoading,
    apiMembersError,
    apiInvitationsError,
    apiActiveOwnersCount,
    currentPlan,
    searchApiMembers,
    clearApiMemberFilter,
    reloadApiWorkspace,
    addApiMemberRole,
    setApiMemberStatus,
    removeApiMember,
    createApiInvitation,
    revokeApiInvitation,
  } = useOwner();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [detailMember, setDetailMember] = useState<OwnerMembershipView | null>(null);
  const [confirmStatus, setConfirmStatus] = useState<{ member: OwnerMembershipView; status: OwnerMembershipApiStatus } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<OwnerMembershipView | null>(null);

  const visibleMembers = filteredApiMembers ?? apiMembers;
  const pendingInvitations = useMemo(
    () => apiInvitations.filter((item) => item.apiStatus === "PENDING"),
    [apiInvitations],
  );
  // Suspended memberships continue to consume a seat, matching the previous
  // inactive-member behavior. INVITED memberships are represented by pending
  // invitation records here, so count those records once instead.
  const seatUsage = apiMembers.filter((member) => member.apiStatus !== "INVITED").length + pendingInvitations.length;
  const seatLimitReached = seatUsage >= currentPlan.maxUsers;
  const filteredMembers = useMemo(
    () => roleFilter === "all"
      ? visibleMembers
      : visibleMembers.filter((member) => member.roles.some((role) => role.id === roleFilter)),
    [roleFilter, visibleMembers],
  );
  const totalPages = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedMembers = filteredMembers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const run = async (action: () => Promise<void>, successMessage: string) => {
    setBusy(true);
    try {
      await action();
      setFeedback({ type: "success", message: successMessage });
    } catch (error) {
      setFeedback({ type: "error", message: error instanceof Error ? error.message : "The request failed." });
    } finally {
      setBusy(false);
    }
  };

  const applyFilters = (nextSearch = search, nextStatus = status) => {
    setCurrentPage(1);
    void searchApiMembers({
      search: nextSearch.trim() || undefined,
      status: nextStatus === "all" ? undefined : nextStatus === "active" ? "ACTIVE" : nextStatus === "invited" ? "INVITED" : "SUSPENDED",
    });
  };

  const resetFilters = () => {
    setSearch("");
    setStatus("all");
    setRoleFilter("all");
    setCurrentPage(1);
    clearApiMemberFilter();
    void searchApiMembers({});
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organization Members"
        description="Manage organization memberships, role assignments, and invitations."
        badge={`${seatUsage} / ${currentPlan.maxUsers} Seats`}
        actions={(
          <button
            type="button"
            disabled={busy || seatLimitReached || apiRolesLoading || apiRoles.length === 0}
            onClick={() => document.getElementById("owner-invitation-form")?.scrollIntoView({ behavior: "smooth", block: "center" })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B221E] px-4 py-2 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" /> Invite Member
          </button>
        )}
      />
      <p className="text-[11px] text-slate-500">Seat usage is an informational plan estimate; the invitation endpoint does not enforce this limit.</p>

      {feedback && (
        <div role="status" className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs ${feedback.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>
          <span className="flex items-center gap-2">{feedback.type === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss notice"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard title="Total Memberships" value={apiMembers.length} icon={Users} />
        <KpiCard title="Active Members" value={apiMembers.filter((member) => member.apiStatus === "ACTIVE").length} icon={UserCheck} />
        <KpiCard title="Suspended Members" value={apiMembers.filter((member) => member.apiStatus === "SUSPENDED").length} icon={UserMinus} />
        <KpiCard title="Pending Invitations" value={pendingInvitations.length} icon={Mail} />
      </section>

      <section className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input aria-label="Search members" value={search} onChange={(event) => { setSearch(event.target.value); applyFilters(event.target.value); }} placeholder="Search name or email" className="w-full rounded-lg border border-[var(--sp-border)] py-2 pl-9 pr-3 text-xs" />
          </div>
          <select aria-label="Filter by role" value={roleFilter} onChange={(event) => { setRoleFilter(event.target.value); setCurrentPage(1); }} className="rounded-lg border border-[var(--sp-border)] px-3 py-2 text-xs">
            <option value="all">All roles</option>
            {apiRoles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select>
          <div className="flex gap-2">
            <select aria-label="Filter by status" value={status} onChange={(event) => { setStatus(event.target.value); applyFilters(search, event.target.value); }} className="min-w-0 flex-1 rounded-lg border border-[var(--sp-border)] px-3 py-2 text-xs">
              <option value="all">All statuses</option><option value="active">Active</option><option value="invited">Invited</option><option value="suspended">Suspended</option>
            </select>
            <button type="button" onClick={resetFilters} title="Reset filters" className="rounded-lg border border-[var(--sp-border)] bg-white p-2"><RotateCcw className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={() => void reloadApiWorkspace()} className="rounded-lg border border-[var(--sp-border)] bg-white p-2" aria-label="Refresh members"><RefreshCw className="h-3.5 w-3.5" /></button>
          </div>
        </div>

        {apiMembersLoading ? <p className="p-8 text-center text-xs text-slate-500">Loading organization members…</p>
          : apiMembersError ? <p role="alert" className="p-8 text-center text-xs text-rose-700">{apiMembersError}</p>
            : filteredMembers.length === 0 ? <EmptyState title="No members found" description="No organization memberships match these filters." action={<button type="button" onClick={resetFilters} className="rounded-lg bg-[#0B221E] px-4 py-2 text-xs text-white">Reset Filters</button>} />
              : <div className="mt-4 overflow-hidden rounded-xl border border-[var(--sp-border)]"><div className="overflow-x-auto"><table className="w-full text-left text-xs">
                <thead className="bg-[var(--sp-surface-muted)] text-slate-500"><tr><th className="p-3">Member</th><th className="p-3">Assigned roles</th><th className="p-3">Status</th><th className="p-3">Joined</th><th className="p-3 text-right">Actions</th></tr></thead>
                <tbody className="divide-y divide-[var(--sp-border)]">{paginatedMembers.map((member) => {
                  const isLastActiveOwner = member.apiStatus === "ACTIVE" && member.roles.some((role) => role.key === "owner") && apiActiveOwnersCount <= 1;
                  return <tr key={member.id}>
                    <td className="p-3"><div className="font-medium">{member.name || "Unnamed user"}</div><div className="text-slate-500">{member.email}</div></td>
                    <td className="p-3"><div className="flex flex-wrap gap-1">{member.roles.map((role) => <span key={role.id} className="rounded bg-slate-100 px-2 py-1">{role.name}</span>)}</div><select aria-label={`Add role for ${member.name || member.email}`} disabled={busy || apiRolesLoading} value="" onChange={(event) => { if (event.target.value) void run(() => addApiMemberRole(member.id, event.target.value), "Role assignment saved."); }} className="mt-2 rounded border border-[var(--sp-border)] px-2 py-1"><option value="">Add role…</option>{apiRoles.filter((role) => !member.roles.some((assigned) => assigned.id === role.id)).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></td>
                    <td className="p-3"><StatusBadge status={member.status} label={member.apiStatus} /></td>
                    <td className="p-3">{formatDate(member.createdAt)}</td>
                    <td className="p-3"><div className="flex justify-end gap-2"><button type="button" onClick={() => setDetailMember(member)} className="inline-flex items-center gap-1 rounded border border-[var(--sp-border)] px-2 py-1"><Eye className="h-3 w-3" /> View</button><button type="button" disabled={busy || isLastActiveOwner} onClick={() => setConfirmStatus({ member, status: member.apiStatus === "ACTIVE" ? "SUSPENDED" : "ACTIVE" })} title={isLastActiveOwner ? "Last active owner is protected" : undefined} className="rounded border border-[var(--sp-border)] px-2 py-1 disabled:opacity-40">{member.apiStatus === "ACTIVE" ? "Suspend" : "Activate"}</button><button type="button" disabled={busy || isLastActiveOwner} onClick={() => setConfirmRemove(member)} aria-label={`Remove ${member.name || member.email}`} className="rounded border border-rose-200 p-1 text-rose-700 disabled:opacity-40"><Trash2 className="h-3.5 w-3.5" /></button></div></td>
                  </tr>;
                })}</tbody>
              </table></div><PaginationControls currentPage={safePage} totalPages={totalPages} totalItems={filteredMembers.length} pageSize={PAGE_SIZE} onPageChange={setCurrentPage} /></div>}
      </section>

      <section className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs">
        <h2 className="text-sm font-semibold">Invitations</h2><p className="mb-3 text-xs text-slate-500">Invitation records and their current backend status.</p>
        {apiInvitationsLoading ? <p className="py-4 text-xs text-slate-500">Loading invitations…</p> : apiInvitationsError ? <p role="alert" className="py-4 text-xs text-rose-700">{apiInvitationsError}</p> : apiInvitations.length === 0 ? <p className="py-4 text-xs text-slate-500">No invitation records.</p> : <div className="space-y-2">{apiInvitations.map((invitation) => <div key={invitation.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sp-border)] py-3 text-xs"><span>{invitation.email}</span><span>{invitation.role?.name ?? "Role unavailable"}</span><span>{invitation.invitedBy?.name ?? invitation.invitedBy?.email ?? "Unknown inviter"}</span><span>{invitation.apiStatus} · expires {formatDate(invitation.expiresAt)}</span>{invitation.apiStatus === "PENDING" && <button type="button" disabled={busy} onClick={() => void run(() => revokeApiInvitation(invitation.id), "Invitation revoked.")} className="rounded border border-rose-200 px-2 py-1 text-rose-700">Revoke</button>}</div>)}</div>}
        <form id="owner-invitation-form" onSubmit={(event) => { event.preventDefault(); const roleId = inviteRoleId || apiRoles[0]?.id; if (seatLimitReached) { setFeedback({ type: "error", message: "The informational plan seat limit has been reached." }); return; } if (!inviteEmail.trim() || !roleId) { setFeedback({ type: "error", message: "Enter an email and select an organization role." }); return; } void run(async () => { await createApiInvitation(inviteEmail, roleId); setInviteEmail(""); setInviteRoleId(""); }, "Invitation record created."); }} className="mt-4 flex flex-wrap gap-2 border-t border-[var(--sp-border)] pt-4">
          <input aria-label="Invite email" type="email" required value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="name@example.com" className="min-w-52 flex-1 rounded-lg border border-[var(--sp-border)] px-3 py-2 text-xs" />
          <select aria-label="Invitation role" required disabled={apiRolesLoading || apiRoles.length === 0} value={inviteRoleId} onChange={(event) => setInviteRoleId(event.target.value)} className="rounded-lg border border-[var(--sp-border)] px-3 py-2 text-xs"><option value="">Select role</option>{apiRoles.filter((role) => role.key !== "owner").map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select>
          <button type="submit" disabled={busy || seatLimitReached || apiRolesLoading || apiRoles.length === 0} className="rounded-lg bg-[#0B221E] px-4 py-2 text-xs text-white disabled:opacity-50">Create invitation</button>
        </form>
        <p className="mt-2 text-[11px] text-slate-500">Creating an invitation saves the backend record. Email delivery is not confirmed by this action.</p>
      </section>

      {detailMember && <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Member details"><div className="w-full max-w-md rounded-2xl border bg-white p-5 shadow-xl"><div className="flex items-start justify-between"><div><h2 className="text-base font-semibold">{detailMember.name || "Unnamed user"}</h2><p className="text-xs text-slate-500">{detailMember.email}</p></div><button type="button" onClick={() => setDetailMember(null)} aria-label="Close member details"><X className="h-4 w-4" /></button></div><dl className="mt-4 space-y-3 text-xs"><div><dt className="text-slate-500">Roles</dt><dd>{detailMember.roles.length ? detailMember.roles.map((role) => role.name).join(", ") : "No assigned roles"}</dd></div><div><dt className="text-slate-500">Status</dt><dd>{detailMember.apiStatus}</dd></div><div><dt className="text-slate-500">Joined</dt><dd>{formatDate(detailMember.createdAt)}</dd></div><div><dt className="text-slate-500">Updated</dt><dd>{formatDate(detailMember.updatedAt)}</dd></div></dl></div></div>}

      <ConfirmDialog open={Boolean(confirmStatus)} title={`${confirmStatus?.status === "SUSPENDED" ? "Suspend" : "Activate"} ${confirmStatus?.member.name || confirmStatus?.member.email}?`} description={confirmStatus?.status === "SUSPENDED" ? "This membership will lose access to the organization workspace." : "This membership will regain access to the organization workspace."} confirmLabel={confirmStatus?.status === "SUSPENDED" ? "Suspend member" : "Activate member"} confirmTone={confirmStatus?.status === "SUSPENDED" ? "danger" : "primary"} onClose={() => setConfirmStatus(null)} onConfirm={() => { if (confirmStatus) void run(() => setApiMemberStatus(confirmStatus.member.id, confirmStatus.status), "Membership status updated."); }} />
      <ConfirmDialog open={Boolean(confirmRemove)} title={`Remove ${confirmRemove?.name || confirmRemove?.email} from organization?`} description="This removes the membership and its assigned roles." confirmLabel="Remove member" confirmTone="danger" onClose={() => setConfirmRemove(null)} onConfirm={() => { if (confirmRemove) void run(async () => { await removeApiMember(confirmRemove.id); setConfirmRemove(null); }, "Membership removed."); }} />
    </div>
  );
}
