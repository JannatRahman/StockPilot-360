"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Shield,
  Users,
} from "lucide-react";
import { useOwner } from "@/components/dashboards/organization-owner/OwnerContext";
import {
  PageHeader,
  StatusBadge,
} from "@/components/dashboards/organization-owner/OwnerUi";
import { OWNER_ROLE_DEFINITIONS } from "@/data/owner/workspace";
import type { OrgAssignableRole, RoleDefinition } from "@/types/owner";

const ACCESS_BADGE: Record<string, string> = {
  Manage: "bg-[#0B221E] text-white",
  Write: "bg-[var(--sp-accent-soft)] text-[var(--foreground)]",
  Read: "bg-sky-50 text-sky-700 border border-sky-200",
  None: "bg-slate-100 text-slate-400",
};

export default function OwnerRolesPage() {
  const { members, activeOwnersCount, changeMemberRole } = useOwner();
  const [selectedRole, setSelectedRole] = useState<RoleDefinition>(
    OWNER_ROLE_DEFINITIONS[0]
  );
  const [assignMemberId, setAssignMemberId] = useState<string>(
    members[1]?.id ?? members[0]?.id ?? ""
  );
  const [assignRole, setAssignRole] =
    useState<OrgAssignableRole>("Inventory Manager");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const roleCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const def of OWNER_ROLE_DEFINITIONS) {
      map[def.name] = members.filter((m) => m.role === def.name).length;
    }
    return map;
  }, [members]);

  const assignedMembers = useMemo(
    () => members.filter((m) => m.role === selectedRole.name),
    [members, selectedRole]
  );

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignMemberId) return;
    const res = changeMemberRole(assignMemberId, assignRole);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Assignment blocked." });
    } else {
      const target = members.find((m) => m.id === assignMemberId);
      setFeedback({
        type: "success",
        message: `Assigned ${assignRole} to ${target?.name ?? "member"}.`,
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles & Permissions"
        description="Inspect predefined organization roles, module permissions, and member assignments."
        badge={`${OWNER_ROLE_DEFINITIONS.length} Predefined Roles`}
        actions={
          <Link
            href="/dashboard/owner/members"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-white px-3.5 py-2 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--sp-surface-muted)]"
          >
            <Users className="h-3.5 w-3.5 text-[var(--sp-primary)]" />
            Manage Members
          </Link>
        }
      />

      {feedback ? (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          {feedback.message}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Role List */}
        <section className="space-y-2.5 lg:col-span-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Organization Roles
          </h2>
          {OWNER_ROLE_DEFINITIONS.map((role) => {
            const active = selectedRole.id === role.id;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => setSelectedRole(role)}
                className={`w-full rounded-xl border p-4 text-left transition-all ${
                  active
                    ? "border-[#1A120B] bg-[#0B221E] text-white shadow-sm"
                    : "border-[var(--sp-border)] bg-white text-[var(--foreground)] hover:bg-[var(--sp-surface-muted)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{role.name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      active
                        ? "bg-white/15 text-white"
                        : "bg-[var(--sp-accent-soft)]/70 text-[var(--foreground)]"
                    }`}
                  >
                    {roleCounts[role.name] ?? 0} members
                  </span>
                </div>
                <p
                  className={`mt-1 text-xs ${
                    active ? "text-slate-200" : "text-slate-500"
                  }`}
                >
                  {role.description}
                </p>
              </button>
            );
          })}
        </section>

        {/* Role Details + Quick Assignment */}
        <section className="space-y-6 lg:col-span-2">
          <div className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sp-border)] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-[var(--sp-primary)]" />
                  <h2 className="text-base font-semibold text-[var(--foreground)]">
                    {selectedRole.name}
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  {selectedRole.description}
                </p>
              </div>
              <StatusBadge
                status={
                  selectedRole.roleType === "System Protected"
                    ? "enterprise"
                    : selectedRole.roleType === "Operational"
                    ? "pro"
                    : "basic"
                }
                label={selectedRole.roleType}
              />
            </div>

            <h3 className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Module Permissions
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {selectedRole.permissions.map((perm) => (
                <div
                  key={perm.module}
                  className="flex items-center justify-between rounded-lg border border-[var(--sp-border)]/80 bg-[var(--sp-surface-muted)] px-3 py-2.5 text-xs"
                >
                  <span className="font-medium text-[var(--foreground)]">{perm.module}</span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      ACCESS_BADGE[perm.access]
                    }`}
                  >
                    {perm.access}
                  </span>
                </div>
              ))}
            </div>

            <h3 className="mt-6 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Assigned Members ({assignedMembers.length})
            </h3>
            {assignedMembers.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No members currently hold this role.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {assignedMembers.map((m) => (
                  <span
                    key={m.id}
                    className="inline-flex items-center gap-2 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)]"
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0B221E] text-[10px] text-white">
                      {m.avatarInitials}
                    </span>
                    {m.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Assign Role to Member */}
          <form
            onSubmit={handleAssignSubmit}
            className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs"
          >
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Quick Role Assignment
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Update an organization member&apos;s role. Super Admin cannot be
              assigned from an organization workspace, and the last active
              Owner is protected ({activeOwnersCount} active).
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                aria-label="Select member"
                value={assignMemberId}
                onChange={(e) => setAssignMemberId(e.target.value)}
                className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2 text-xs text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
              <select
                aria-label="Select target role"
                value={assignRole}
                onChange={(e) =>
                  setAssignRole(e.target.value as OrgAssignableRole)
                }
                className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2 text-xs text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
              >
                {OWNER_ROLE_DEFINITIONS.map((r) => (
                  <option key={r.id} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-lg bg-[#0B221E] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#14533C]"
              >
                Assign Role
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
