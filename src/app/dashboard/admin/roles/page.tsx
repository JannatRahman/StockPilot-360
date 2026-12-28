"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  Shield,
  Users,
} from "lucide-react";
import {
  ADMIN_ASSIGNABLE_ROLES,
  useAdmin,
} from "@/components/dashboards/admin/AdminContext";
import {
  PageHeader,
  StatusBadge,
} from "@/components/dashboards/super-admin/ui";
import { OWNER_ROLE_DEFINITIONS } from "@/data/owner/workspace";
import type { AdminAssignableRole } from "@/types/admin";
import type { RoleDefinition } from "@/types/owner";
import {
  LiveDataStatusStrip,
  useLiveApiQuery,
} from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

interface LiveRole {
  id: string;
  key: string;
  name: string;
  memberCount: number;
  permissions: Array<{ key: string; description: string }>;
}

interface LiveRolesResponse {
  items: LiveRole[];
  total: number;
}

interface PermissionDefinition {
  id: string;
  key: string;
  description: string;
}

interface LivePermissionsResponse {
  items: PermissionDefinition[];
  total: number;
}

const ACCESS_BADGE: Record<string, string> = {
  Manage: "bg-[#1A120B] text-white",
  Write: "bg-[#D5CEA3] text-[#1A120B]",
  Read: "bg-sky-50 text-sky-700 border border-sky-200",
  None: "bg-slate-100 text-slate-400",
};

export default function AdminRolesPage() {
  const organization = useOrganization();
  const liveRoles = useLiveApiQuery<LiveRolesResponse>(
    organization.organizationId
      ? `/api/v1/roles?organizationId=${encodeURIComponent(organization.organizationId)}`
      : null,
  );
  const livePermissions = useLiveApiQuery<LivePermissionsResponse>(
    "/api/v1/permissions",
  );
  const { members, assignOperationalRole } = useAdmin();
  const [selectedRole, setSelectedRole] = useState<RoleDefinition>(
    OWNER_ROLE_DEFINITIONS[2]
  );

  const operationalMembers = useMemo(
    () =>
      members.filter(
        (m) =>
          m.role !== "Organization Owner" && m.role !== "Organization Admin"
      ),
    [members]
  );

  const [assignMemberId, setAssignMemberId] = useState<string>(
    operationalMembers[0]?.id ?? ""
  );
  const [assignRole, setAssignRole] =
    useState<AdminAssignableRole>("Inventory Manager");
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
    const res = assignOperationalRole(assignMemberId, assignRole);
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
        description="Inspect predefined organization roles and assign operational roles within Admin boundaries."
        badge={`${OWNER_ROLE_DEFINITIONS.length} Roles`}
        actions={
          <Link
            href="/dashboard/admin/users"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-white px-3.5 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
          >
            <Users className="h-3.5 w-3.5 text-[#3C2A21]" />
            Manage Users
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

      <section className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#D5CEA3] pb-3 dark:border-[#4A382C]">
          <div>
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Live Roles & Permissions
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#BDB5AA]">
              Read-only definitions from the authenticated organization APIs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              organization.refetch();
              liveRoles.refetch();
              livePermissions.refetch();
            }}
            className="rounded-lg border border-[#D5CEA3] px-3 py-1.5 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2] dark:text-[#F8F5ED]"
          >
            Refresh live data
          </button>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Organization Roles
              </h3>
              <span className="text-xs text-slate-500">{liveRoles.data?.total ?? 0} total</span>
            </div>
            <LiveDataStatusStrip
              label="organization roles"
              loading={organization.loading || liveRoles.loading}
              error={organization.error || liveRoles.error}
              empty={
                !organization.loading &&
                !liveRoles.loading &&
                !organization.error &&
                !liveRoles.error &&
                (liveRoles.data?.total ?? 0) === 0
              }
              organizationName={organization.organization?.name}
              onRefresh={() => {
                organization.refetch();
                liveRoles.refetch();
              }}
              emptyMessage="No organization roles were returned for this membership."
            />
            {!organization.loading && !liveRoles.loading && !organization.error && !liveRoles.error ? (
              <div className="mt-3 space-y-2">
                {liveRoles.data?.items.map((role) => (
                  <article key={role.id} className="rounded-lg border border-[#D5CEA3]/70 bg-[#FAF8F2] p-3 text-xs dark:border-[#4A382C] dark:bg-[#2B2019]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{role.name}</p>
                      <span className="text-slate-600 dark:text-[#BDB5AA]">{role.memberCount} members</span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-[#BDB5AA]">{role.key}</p>
                    {role.permissions.length ? (
                      <ul className="mt-2 space-y-1 border-t border-[#D5CEA3]/60 pt-2 dark:border-[#4A382C]">
                        {role.permissions.map((permission) => (
                          <li key={permission.key}>
                            <span className="font-medium">{permission.key}</span>
                            {permission.description ? ` · ${permission.description}` : ""}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-slate-500 dark:text-[#BDB5AA]">No permissions returned.</p>
                    )}
                  </article>
                ))}
              </div>
            ) : null}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Permission Definitions
              </h3>
              <span className="text-xs text-slate-500">{livePermissions.data?.total ?? 0} total</span>
            </div>
            <LiveDataStatusStrip
              label="permission definitions"
              loading={livePermissions.loading}
              error={livePermissions.error}
              empty={!livePermissions.loading && !livePermissions.error && (livePermissions.data?.total ?? 0) === 0}
              onRefresh={() => livePermissions.refetch()}
              emptyMessage="No permission definitions were returned."
            />
            {!livePermissions.loading && !livePermissions.error ? (
              <div className="mt-3 max-h-[28rem] space-y-2 overflow-y-auto">
                {livePermissions.data?.items.map((permission) => (
                  <article key={permission.id} className="rounded-lg border border-[#D5CEA3]/70 bg-[#FAF8F2] p-3 text-xs dark:border-[#4A382C] dark:bg-[#2B2019]">
                    <p className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{permission.key}</p>
                    <p className="mt-1 text-slate-600 dark:text-[#BDB5AA]">{permission.description}</p>
                  </article>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Role List */}
        <section className="space-y-2.5 lg:col-span-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Predefined Roles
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
                    ? "border-[#1A120B] bg-[#1A120B] text-white shadow-sm"
                    : "border-[#D5CEA3] bg-white text-[#1A120B] hover:bg-[#FAF8F2]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{role.name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      active
                        ? "bg-white/15 text-white"
                        : "bg-[#D5CEA3]/70 text-[#1A120B]"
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

        {/* Role Details + Operational Role Assignment */}
        <section className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D5CEA3] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-[#3C2A21]" />
                  <h2 className="text-base font-semibold text-[#1A120B]">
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

            {selectedRole.roleType === "System Protected" ? (
              <div className="mt-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                System-protected roles ({selectedRole.name}) cannot be assigned
                or modified by Organization Admins.
              </div>
            ) : null}

            <h3 className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Module Permissions
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {selectedRole.permissions.map((perm) => (
                <div
                  key={perm.module}
                  className="flex items-center justify-between rounded-lg border border-[#D5CEA3]/80 bg-[#FAF8F2] px-3 py-2.5 text-xs"
                >
                  <span className="font-medium text-[#1A120B]">{perm.module}</span>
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
                    className="inline-flex items-center gap-2 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-1.5 text-xs font-medium text-[#1A120B]"
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#1A120B] text-[10px] text-white">
                      {m.avatarInitials}
                    </span>
                    {m.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleAssignSubmit}
            className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs"
          >
            <h2 className="text-sm font-semibold text-[#1A120B]">
              Assign Operational Role
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Organization Admins can assign operational roles to non-protected
              members. Owner, Admin, and Super Admin privileges cannot be
              assigned here.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                aria-label="Select operational member"
                value={assignMemberId}
                onChange={(e) => setAssignMemberId(e.target.value)}
                className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              >
                {operationalMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
              <select
                aria-label="Select operational role"
                value={assignRole}
                onChange={(e) =>
                  setAssignRole(e.target.value as AdminAssignableRole)
                }
                className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              >
                {ADMIN_ASSIGNABLE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3C2A21]"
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
