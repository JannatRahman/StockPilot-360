"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Shield, Users } from "lucide-react";
import { useOwner } from "@/components/dashboards/organization-owner/OwnerContext";
import { PageHeader } from "@/components/dashboards/organization-owner/OwnerUi";

export default function OwnerRolesPage() {
  const { apiRoles, apiMembers, apiRolesLoading, apiMembersLoading, apiRolesError, apiMembersError, addApiMemberRole } = useOwner();
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [memberId, setMemberId] = useState("");
  const [roleId, setRoleId] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const selectedRole = apiRoles.find((role) => role.id === selectedRoleId) ?? apiRoles[0];
  const assignedMembers = useMemo(() => selectedRole ? apiMembers.filter((member) => member.roles.some((role) => role.id === selectedRole.id)) : [], [apiMembers, selectedRole]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!memberId || !roleId) return;
    setBusy(true);
    try {
      await addApiMemberRole(memberId, roleId);
      setFeedback({ type: "success", message: "Role assignment saved." });
    } catch (error) {
      setFeedback({ type: "error", message: error instanceof Error ? error.message : "Role assignment failed." });
    } finally {
      setBusy(false);
    }
  };

  return <div className="space-y-6">
    <PageHeader title="Roles & Permissions" description="Inspect organization roles, permissions, and current membership assignments." badge={`${apiRoles.length} Organization Roles`} actions={<Link href="/dashboard/owner/members" className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-white px-3.5 py-2 text-xs font-medium"><Users className="h-3.5 w-3.5" /> Manage Members</Link>} />
    {feedback && <div role="status" className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${feedback.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>{feedback.type === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}{feedback.message}</div>}
    {apiRolesLoading ? <p className="rounded-xl border p-6 text-xs text-slate-500">Loading organization roles…</p> : apiRolesError ? <p role="alert" className="rounded-xl border border-rose-200 p-6 text-xs text-rose-700">{apiRolesError}</p> : apiRoles.length === 0 ? <p className="rounded-xl border p-6 text-xs text-slate-500">No organization roles are available.</p> : <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <section className="space-y-2 lg:col-span-1"><h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Organization roles</h2>{apiRoles.map((role) => <button key={role.id} type="button" onClick={() => setSelectedRoleId(role.id)} className={`w-full rounded-xl border p-4 text-left ${selectedRole?.id === role.id ? "border-[#0B221E] bg-[#0B221E] text-white" : "bg-white"}`}><div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">{role.name}</span><span className="text-[11px]">{role._count.memberships} members</span></div><p className={`mt-1 text-xs ${selectedRole?.id === role.id ? "text-slate-200" : "text-slate-500"}`}>{role.description || role.key}</p></button>)}</section>
      <section className="space-y-6 lg:col-span-2"><div className="rounded-2xl border bg-white p-5"><div className="flex items-center gap-2"><Shield className="h-4 w-4" /><h2 className="text-base font-semibold">{selectedRole?.name}</h2></div><p className="mt-1 text-xs text-slate-500">{selectedRole?.description || "No description provided."}</p><h3 className="mt-5 text-xs font-semibold uppercase tracking-wider text-slate-500">Permissions</h3>{selectedRole?.permissions.length ? <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">{selectedRole.permissions.map(({ permission }) => <li key={permission.id} className="rounded-lg border bg-slate-50 px-3 py-2 text-xs"><span className="font-medium">{permission.key}</span><span className="block text-slate-500">{permission.description}</span></li>)}</ul> : <p className="mt-2 text-xs text-slate-500">No permissions are assigned to this role.</p>}<h3 className="mt-5 text-xs font-semibold uppercase tracking-wider text-slate-500">Assigned members ({assignedMembers.length})</h3>{apiMembersLoading ? <p className="mt-2 text-xs text-slate-500">Loading memberships…</p> : apiMembersError ? <p role="alert" className="mt-2 text-xs text-rose-700">{apiMembersError}</p> : assignedMembers.length ? <ul className="mt-2 space-y-1">{assignedMembers.map((member) => <li key={member.id} className="text-xs">{member.name || "Unnamed user"} <span className="text-slate-500">({member.email})</span></li>)}</ul> : <p className="mt-2 text-xs text-slate-500">No loaded memberships currently hold this role.</p>}</div>
        <form onSubmit={submit} className="rounded-2xl border bg-white p-5"><h2 className="text-sm font-semibold">Add role to member</h2><p className="mt-1 text-xs text-slate-500">Assignments preserve every role already held by the member.</p><div className="mt-4 grid gap-3 sm:grid-cols-3"><select aria-label="Select member" required value={memberId} onChange={(event) => setMemberId(event.target.value)} className="rounded-lg border px-3 py-2 text-xs"><option value="">Select member</option>{apiMembers.map((member) => <option key={member.id} value={member.id}>{member.name || member.email} ({member.roles.map((role) => role.name).join(", ") || "No roles"})</option>)}</select><select aria-label="Select role" required value={roleId} onChange={(event) => setRoleId(event.target.value)} className="rounded-lg border px-3 py-2 text-xs"><option value="">Select role</option>{apiRoles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select><button type="submit" disabled={busy || apiMembersLoading || apiRolesLoading || !memberId || !roleId} className="rounded-lg bg-[#0B221E] px-4 py-2 text-xs text-white disabled:opacity-50">Add role</button></div></form>
      </section>
    </div>}
  </div>;
}
