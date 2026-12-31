"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Eye, Lock, Mail, Search, Trash2, UserCheck, UserMinus, UserPlus, Users, X } from "lucide-react";
import { useAdmin } from "@/components/dashboards/admin/AdminContext";
import { ConfirmDialog, EmptyState, KpiCard, PageHeader, PaginationControls, StatusBadge, formatDate } from "@/components/dashboards/admin/AdminUi";

const PAGE_SIZE = 6;

export default function AdminUsersPage() {
  const { apiMembers, apiInvitations, apiRoles, apiLoading, apiError, reloadApiData, assignApiRole, setApiMemberStatus, removeApiMember } = useAdmin();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [statusTarget, setStatusTarget] = useState<{ id: string; status: "ACTIVE" | "SUSPENDED" } | null>(null);
  const [removeTarget, setRemoveTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const pendingInvitations = apiInvitations.filter((item) => item.apiStatus === "PENDING");
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apiMembers.filter((member) => (!q || (member.name ?? "").toLowerCase().includes(q) || member.email.toLowerCase().includes(q)) && (roleFilter === "all" || member.roles.some((role) => role.id === roleFilter)) && (statusFilter === "all" || member.apiStatus === statusFilter));
  }, [apiMembers, roleFilter, search, statusFilter]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(currentPage, pages);
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const detail = apiMembers.find((member) => member.id === detailId);
  const run = async (task: () => Promise<void>, success: string) => {
    setBusy(true);
    try { await task(); setFeedback({ type: "success", text: success }); }
    catch (error) { setFeedback({ type: "error", text: error instanceof Error ? error.message : "Request failed." }); }
    finally { setBusy(false); }
  };
  const assignRole = (membershipId: string, roleId: string) => void run(() => assignApiRole(membershipId, roleId), "Role assignment saved.");

  return <div className="space-y-6">
    <PageHeader title="Organization Users" description="View and manage organization memberships within authorized administrative boundaries." badge={`${apiMembers.length} Members`} actions={<Link href="/dashboard/admin/invitations" className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white"><UserPlus className="h-4 w-4" /> Invite Member</Link>} />
    {feedback && <div role="status" className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs ${feedback.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}><span className="flex items-center gap-2">{feedback.type === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}{feedback.text}</span><button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss notice"><X className="h-3.5 w-3.5" /></button></div>}
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"><KpiCard title="Total Memberships" value={apiMembers.length} icon={Users} /><KpiCard title="Active Users" value={apiMembers.filter((m) => m.apiStatus === "ACTIVE").length} icon={UserCheck} /><KpiCard title="Suspended Users" value={apiMembers.filter((m) => m.apiStatus === "SUSPENDED").length} icon={UserMinus} /><KpiCard title="Pending Invitations" value={pendingInvitations.length} icon={Mail} /></section>
    <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs"><div className="grid gap-3 sm:grid-cols-3"><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input aria-label="Search members" value={search} onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }} placeholder="Search by name or email..." className="w-full rounded-lg border border-[#D5CEA3] py-2 pl-9 pr-3 text-xs" /></div><select aria-label="Filter by role" value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setCurrentPage(1); }} className="rounded-lg border border-[#D5CEA3] px-3 py-2 text-xs"><option value="all">All Roles</option>{apiRoles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select><select aria-label="Filter by status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }} className="rounded-lg border border-[#D5CEA3] px-3 py-2 text-xs"><option value="all">All Statuses</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="INVITED">Invited</option></select></div>
      {apiLoading ? <p className="p-8 text-center text-xs text-slate-500">Loading organization members…</p> : apiError ? <div className="flex items-center justify-between p-5 text-xs text-rose-700" role="alert">{apiError}<button type="button" onClick={() => void reloadApiData()} className="rounded border px-3 py-1">Retry</button></div> : rows.length === 0 ? <EmptyState title="No members match your filters" description="Try clearing or adjusting your search or role filters." /> : <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-[#FAF8F2] text-slate-500"><tr><th className="p-3">Member</th><th className="p-3">Assigned Roles</th><th className="p-3">Status</th><th className="p-3">Date Joined</th><th className="p-3 text-right">Actions</th></tr></thead><tbody className="divide-y">{rows.map((member) => { const protectedMember = member.roles.some((role) => role.key === "owner" || role.key === "admin"); return <tr key={member.id}><td className="p-3"><div className="font-semibold">{member.name || "Unnamed user"}</div><div className="text-slate-500">{member.email}</div></td><td className="p-3"><div className="mb-2 flex flex-wrap gap-1">{member.roles.length ? member.roles.map((role) => <span key={role.id} className="rounded bg-[#FAF8F2] px-2 py-1">{role.name}</span>) : "No assigned roles"}</div>{protectedMember ? <span className="inline-flex items-center gap-1 text-slate-500"><Lock className="h-3 w-3" /> Protected roles</span> : <select aria-label={`Add role for ${member.name || member.email}`} disabled={busy} value="" onChange={(e) => { if (e.target.value) assignRole(member.id, e.target.value); }} className="rounded border px-2 py-1"><option value="">Add role…</option>{apiRoles.filter((role) => role.key !== "owner" && role.key !== "admin" && !member.roles.some((assigned) => assigned.id === role.id)).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select>}</td><td className="p-3"><StatusBadge status={member.status} label={member.apiStatus} /></td><td className="p-3">{formatDate(member.createdAt)}</td><td className="p-3"><div className="flex justify-end gap-1"><button type="button" onClick={() => setDetailId(member.id)} className="rounded border px-2 py-1"><Eye className="h-3 w-3" /></button><button type="button" disabled={busy || protectedMember} onClick={() => setStatusTarget({ id: member.id, status: member.apiStatus === "ACTIVE" ? "SUSPENDED" : "ACTIVE" })} className="rounded border px-2 py-1 disabled:opacity-40">{member.apiStatus === "ACTIVE" ? "Suspend" : "Activate"}</button><button type="button" disabled={busy || protectedMember} onClick={() => setRemoveTarget(member.id)} aria-label={`Remove ${member.name || member.email}`} className="rounded border border-rose-200 p-1 text-rose-700"><Trash2 className="h-3.5 w-3.5" /></button></div></td></tr>; })}</tbody></table><PaginationControls currentPage={page} totalPages={pages} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setCurrentPage} /></div>}
    </section>
    {detail && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true"><div className="w-full max-w-md rounded-xl bg-white p-6"><div className="flex justify-between"><h2 className="font-semibold">Member Details</h2><button onClick={() => setDetailId(null)} aria-label="Close details"><X className="h-4 w-4" /></button></div><dl className="mt-4 space-y-2 text-xs"><div>Name: {detail.name || "Not provided"}</div><div>Email: {detail.email}</div><div>Roles: {detail.roles.map((r) => r.name).join(", ") || "None"}</div><div>Status: {detail.apiStatus}</div><div>Joined: {formatDate(detail.createdAt)}</div><div>Last updated: {formatDate(detail.updatedAt)}</div><div>Department and last activity are not provided by the membership API.</div></dl></div></div>}
    <ConfirmDialog open={Boolean(statusTarget)} title="Change membership status?" description="The member's organization access will be updated." confirmLabel="Confirm" onClose={() => setStatusTarget(null)} onConfirm={() => { if (statusTarget) void run(() => setApiMemberStatus(statusTarget.id, statusTarget.status), "Membership status updated."); }} />
    <ConfirmDialog open={Boolean(removeTarget)} title="Remove this member?" description="This removes the membership and assigned roles from the organization." confirmLabel="Remove Member" confirmTone="danger" onClose={() => setRemoveTarget(null)} onConfirm={() => { if (removeTarget) void run(async () => { await removeApiMember(removeTarget); setRemoveTarget(null); }, "Membership removed."); }} />
  </div>;
}
