"use client";

import React, { createContext, startTransition, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ADMIN_ORG_PLAN_LIMITS,
  INITIAL_ADMIN_ACTIVITIES,
  INITIAL_ADMIN_INVITATIONS,
  INITIAL_ADMIN_MEMBERS,
  INITIAL_ADMIN_NOTIFICATIONS,
  INITIAL_ADMIN_PROFILE,
  INITIAL_ADMIN_SETTINGS,
} from "@/data/admin/workspace";
import type {
  AdminActivityCategory,
  AdminActivityLog,
  AdminAssignableRole,
  AdminInvitation,
  AdminMemberRecord,
  AdminNotificationItem,
  AdminOperationalSettings,
  AdminProfileState,
} from "@/types/admin";
import { useOrganization } from "@/hooks/use-organization";
import {
  assignOwnerMembershipRoles,
  createOwnerInvitation,
  listAllOwnerInvitations,
  listAllOwnerMemberships,
  listOwnerRoles,
  removeOwnerMembership,
  revokeOwnerInvitation,
  updateOwnerMembershipStatus,
} from "@/lib/owner-members-api";
import type { OwnerInvitationView, OwnerMembershipView, OwnerRoleApiRecord } from "@/types/owner-api";

export const ADMIN_ASSIGNABLE_ROLES: AdminAssignableRole[] = [
  "Inventory Manager",
  "Warehouse Manager",
  "Procurement Officer",
  "Sales Manager",
  "Finance Officer",
  "Viewer / Auditor",
];

interface AdminContextValue {
  orgName: string;
  planLimits: typeof ADMIN_ORG_PLAN_LIMITS;
  members: AdminMemberRecord[];
  invitations: AdminInvitation[];
  activities: AdminActivityLog[];
  notifications: AdminNotificationItem[];
  settings: AdminOperationalSettings;
  profile: AdminProfileState;
  unreadCount: number;
  apiMembers: OwnerMembershipView[];
  apiInvitations: OwnerInvitationView[];
  apiRoles: OwnerRoleApiRecord[];
  apiLoading: boolean;
  apiError: string | null;
  reloadApiData: () => Promise<void>;
  assignApiRole: (membershipId: string, roleId: string) => Promise<void>;
  setApiMemberStatus: (membershipId: string, status: "ACTIVE" | "SUSPENDED") => Promise<void>;
  removeApiMember: (membershipId: string) => Promise<void>;
  createApiInvitation: (email: string, roleId: string) => Promise<void>;
  revokeApiInvitation: (invitationId: string) => Promise<void>;
  assignOperationalRole: (
    memberId: string,
    role: AdminAssignableRole
  ) => { ok: boolean; error?: string };
  updateMemberDepartment: (
    memberId: string,
    department: string
  ) => { ok: boolean; error?: string };
  toggleMemberStatus: (memberId: string) => { ok: boolean; error?: string };
  removeMember: (memberId: string) => { ok: boolean; error?: string };
  sendInvitation: (
    email: string,
    role: AdminAssignableRole,
    message?: string
  ) => { ok: boolean; error?: string };
  resendInvitation: (invitationId: string) => void;
  cancelInvitation: (invitationId: string) => void;
  updateOperationalSettings: (
    nextOperational: AdminOperationalSettings["operational"],
    nextNotifications: AdminOperationalSettings["notifications"]
  ) => void;
  toggleNotificationRead: (notificationId: string, read?: boolean) => void;
  markAllNotificationsRead: () => void;
  updateProfile: (next: AdminProfileState) => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

function nowTimestamp(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
}

function isProtectedRole(role: AdminMemberRecord["role"]): boolean {
  return role === "Organization Owner" || role === "Organization Admin";
}

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const activeOrganization = useOrganization();
  const organizationId = activeOrganization.organizationId;
  const scope = useMemo(() => ({ id: organizationId }), [organizationId]);
  const currentScopeRef = useRef<typeof scope | null>(null);
  useLayoutEffect(() => {
    currentScopeRef.current = scope;
    return () => { if (currentScopeRef.current === scope) currentScopeRef.current = null; };
  }, [scope]);
  const currentScope = useCallback((id: string | null, requestScope: typeof scope) => currentScopeRef.current === requestScope && requestScope.id === id, []);
  const [apiMembers, setApiMembers] = useState<OwnerMembershipView[]>([]);
  const [apiInvitations, setApiInvitations] = useState<OwnerInvitationView[]>([]);
  const [apiRoles, setApiRoles] = useState<OwnerRoleApiRecord[]>([]);
  const [apiDataOrganizationId, setApiDataOrganizationId] = useState<string | null>(null);
  const [apiLoading, setApiLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const requestGeneration = useRef(0);
  const [members, setMembers] =
    useState<AdminMemberRecord[]>(INITIAL_ADMIN_MEMBERS);
  const [invitations, setInvitations] =
    useState<AdminInvitation[]>(INITIAL_ADMIN_INVITATIONS);
  const [activities, setActivities] =
    useState<AdminActivityLog[]>(INITIAL_ADMIN_ACTIVITIES);
  const [notifications, setNotifications] = useState<AdminNotificationItem[]>(
    INITIAL_ADMIN_NOTIFICATIONS
  );
  const [settings, setSettings] =
    useState<AdminOperationalSettings>(INITIAL_ADMIN_SETTINGS);
  const [profile, setProfile] =
    useState<AdminProfileState>(INITIAL_ADMIN_PROFILE);

  const reloadApiData = useCallback(async () => {
    const selectedId = organizationId;
    const selectedScope = scope;
    if (!selectedId || !currentScope(selectedId, selectedScope)) return;
    const requestId = ++requestGeneration.current;
    setApiLoading(true);
    setApiError(null);
    try {
      const [nextMembers, nextInvitations, nextRoles] = await Promise.all([
        listAllOwnerMemberships(selectedId),
        listAllOwnerInvitations(selectedId),
        listOwnerRoles(selectedId),
      ]);
      if (requestId !== requestGeneration.current || !currentScope(selectedId, selectedScope)) return;
      setApiMembers(nextMembers);
      setApiInvitations(nextInvitations);
      setApiRoles(nextRoles);
      setApiDataOrganizationId(selectedId);
    } catch (error) {
      if (requestId === requestGeneration.current && currentScope(selectedId, selectedScope)) {
        setApiError(error instanceof Error ? error.message : "Unable to load organization administration data.");
        setApiDataOrganizationId(selectedId);
      }
    } finally {
      if (requestId === requestGeneration.current && currentScope(selectedId, selectedScope)) setApiLoading(false);
    }
  }, [currentScope, organizationId, scope]);

  useEffect(() => {
    requestGeneration.current += 1;
    if (!organizationId) {
      return;
    }
    startTransition(() => { void reloadApiData(); });
    return () => { requestGeneration.current += 1; };
  }, [activeOrganization.error, activeOrganization.loading, organizationId, reloadApiData]);

  const assignApiRole = async (membershipId: string, roleId: string) => {
    const selectedId = organizationId;
    const selectedScope = scope;
    if (!selectedId) throw new Error("Select an organization before assigning a role.");
    const member = apiMembers.find((candidate) => candidate.id === membershipId);
    if (!member) throw new Error("Membership is not available in the selected organization.");
    const roleIds = member.roles.map((role) => role.id);
    if (!roleIds.includes(roleId)) await assignOwnerMembershipRoles(selectedId, membershipId, [...roleIds, roleId]);
    if (currentScope(selectedId, selectedScope)) await reloadApiData();
  };
  const setApiMemberStatus = async (membershipId: string, status: "ACTIVE" | "SUSPENDED") => {
    const selectedId = organizationId;
    const selectedScope = scope;
    if (!selectedId) throw new Error("Select an organization before changing membership status.");
    await updateOwnerMembershipStatus(selectedId, membershipId, status);
    if (currentScope(selectedId, selectedScope)) await reloadApiData();
  };
  const removeApiMember = async (membershipId: string) => {
    const selectedId = organizationId;
    const selectedScope = scope;
    if (!selectedId) throw new Error("Select an organization before removing a member.");
    await removeOwnerMembership(selectedId, membershipId);
    if (currentScope(selectedId, selectedScope)) await reloadApiData();
  };
  const createApiInvitation = async (email: string, roleId: string) => {
    const selectedId = organizationId;
    const selectedScope = scope;
    if (!selectedId) throw new Error("Select an organization before creating an invitation.");
    await createOwnerInvitation(selectedId, { email: email.trim(), roleId });
    if (currentScope(selectedId, selectedScope)) await reloadApiData();
  };
  const revokeApiInvitation = async (invitationId: string) => {
    const selectedId = organizationId;
    const selectedScope = scope;
    if (!selectedId) throw new Error("Select an organization before revoking an invitation.");
    await revokeOwnerInvitation(selectedId, invitationId);
    if (currentScope(selectedId, selectedScope)) await reloadApiData();
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const appendActivity = (
    activity: string,
    category: AdminActivityCategory,
    relatedEntity: string,
    status: AdminActivityLog["status"],
    details: string
  ) => {
    const entry: AdminActivityLog = {
      id: `aaud-${Date.now()}`,
      activity,
      performedBy: profile.name,
      category,
      relatedEntity,
      timestamp: nowTimestamp(),
      status,
      details,
    };
    setActivities((prev) => [entry, ...prev]);
  };

  const assignOperationalRole = (
    memberId: string,
    role: AdminAssignableRole
  ): { ok: boolean; error?: string } => {
    const target = members.find((m) => m.id === memberId);
    if (!target) return { ok: false, error: "Member not found." };
    if (isProtectedRole(target.role)) {
      return {
        ok: false,
        error:
          "Organization Owner and Organization Admin accounts are protected and cannot be modified here.",
      };
    }

    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, role } : m))
    );
    appendActivity(
      `Changed role for ${target.name} from ${target.role} to ${role}`,
      "Role & Access",
      target.id,
      "success",
      `Operational role updated by Organization Admin.`
    );
    return { ok: true };
  };

  const updateMemberDepartment = (
    memberId: string,
    department: string
  ): { ok: boolean; error?: string } => {
    const target = members.find((m) => m.id === memberId);
    if (!target) return { ok: false, error: "Member not found." };
    if (isProtectedRole(target.role)) {
      return {
        ok: false,
        error: "Protected Owner/Admin accounts cannot be edited here.",
      };
    }
    const clean = department.trim();
    if (!clean) return { ok: false, error: "Department cannot be empty." };

    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, department: clean } : m))
    );
    appendActivity(
      `Updated department for ${target.name} to ${clean}`,
      "Member Management",
      target.id,
      "info",
      "Permitted member metadata updated."
    );
    return { ok: true };
  };

  const toggleMemberStatus = (
    memberId: string
  ): { ok: boolean; error?: string } => {
    const target = members.find((m) => m.id === memberId);
    if (!target) return { ok: false, error: "Member not found." };
    if (isProtectedRole(target.role)) {
      return {
        ok: false,
        error:
          "Organization Owner and Organization Admin accounts cannot be deactivated by an Admin.",
      };
    }

    const nextStatus = target.status === "active" ? "inactive" : "active";
    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, status: nextStatus } : m))
    );
    appendActivity(
      nextStatus === "active"
        ? `Activated member ${target.name}`
        : `Deactivated member ${target.name}`,
      "Member Management",
      target.id,
      nextStatus === "active" ? "success" : "warning",
      `Account status set to ${nextStatus}.`
    );
    return { ok: true };
  };

  const removeMember = (
    memberId: string
  ): { ok: boolean; error?: string } => {
    const target = members.find((m) => m.id === memberId);
    if (!target) return { ok: false, error: "Member not found." };
    if (isProtectedRole(target.role)) {
      return {
        ok: false,
        error:
          "Cannot remove Organization Owner or Organization Admin accounts.",
      };
    }

    setMembers((prev) => prev.filter((m) => m.id !== memberId));
    appendActivity(
      `Removed member ${target.name} (${target.email})`,
      "Member Management",
      target.id,
      "warning",
      `Former role: ${target.role}.`
    );
    return { ok: true };
  };

  const sendInvitation = (
    email: string,
    role: AdminAssignableRole,
    message?: string
  ): { ok: boolean; error?: string } => {
    const normalized = email.trim().toLowerCase();
    if (!normalized || !normalized.includes("@")) {
      return { ok: false, error: "Please enter a valid email address." };
    }
    if (members.some((m) => m.email.toLowerCase() === normalized)) {
      return {
        ok: false,
        error: "This user is already an organization member.",
      };
    }
    if (
      invitations.some(
        (i) => i.email.toLowerCase() === normalized && i.status === "pending"
      )
    ) {
      return {
        ok: false,
        error: "A pending invitation already exists for this email.",
      };
    }

    const pendingCount = invitations.filter(
      (i) => i.status === "pending"
    ).length;
    if (members.length + pendingCount >= ADMIN_ORG_PLAN_LIMITS.maxUsers) {
      return {
        ok: false,
        error: `User seat limit (${ADMIN_ORG_PLAN_LIMITS.maxUsers}) reached for the ${ADMIN_ORG_PLAN_LIMITS.planName} plan. Contact the Organization Owner to manage subscription capacity.`,
      };
    }

    const today = new Date().toISOString().slice(0, 10);
    const expires = new Date(Date.now() + 7 * 86400000)
      .toISOString()
      .slice(0, 10);
    const newInv: AdminInvitation = {
      id: `ainv-${Date.now()}`,
      email: normalized,
      role,
      status: "pending",
      invitedBy: profile.name,
      sentAt: today,
      expiresAt: expires,
      message: message?.trim() || undefined,
    };

    setInvitations((prev) => [newInv, ...prev]);
    appendActivity(
      `Sent workspace invitation to ${normalized} as ${role}`,
      "Invitations",
      newInv.id,
      "info",
      "Invitation created in session state (backend email dispatch pending)."
    );
    return { ok: true };
  };

  const resendInvitation = (invitationId: string) => {
    const target = invitations.find((i) => i.id === invitationId);
    if (!target) return;
    const today = new Date().toISOString().slice(0, 10);
    setInvitations((prev) =>
      prev.map((i) => (i.id === invitationId ? { ...i, sentAt: today } : i))
    );
    appendActivity(
      `Resent invitation to ${target.email}`,
      "Invitations",
      target.id,
      "info",
      `Assigned role: ${target.role}.`
    );
  };

  const cancelInvitation = (invitationId: string) => {
    const target = invitations.find((i) => i.id === invitationId);
    if (!target) return;
    setInvitations((prev) =>
      prev.map((i) =>
        i.id === invitationId ? { ...i, status: "cancelled" } : i
      )
    );
    appendActivity(
      `Cancelled invitation for ${target.email}`,
      "Invitations",
      target.id,
      "warning",
      `Invitation cancelled by ${profile.name}.`
    );
  };

  const updateOperationalSettings = (
    nextOperational: AdminOperationalSettings["operational"],
    nextNotifications: AdminOperationalSettings["notifications"]
  ) => {
    setSettings((prev) => ({
      ...prev,
      operational: nextOperational,
      notifications: nextNotifications,
    }));
    appendActivity(
      "Updated organization operational and notification preferences",
      "Operational Settings",
      "org-101",
      "info",
      `Default warehouse: ${nextOperational.defaultWarehouse}, Units: ${nextOperational.defaultMeasurementUnit}.`
    );
  };

  const toggleNotificationRead = (notificationId: string, read?: boolean) => {
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === notificationId
          ? { ...n, read: read !== undefined ? read : !n.read }
          : n
      )
    );
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const updateProfile = (next: AdminProfileState) => {
    setProfile(next);
  };

  return (
    <AdminContext.Provider
      value={{
        orgName: settings.readOnlyOrg.name,
        planLimits: ADMIN_ORG_PLAN_LIMITS,
        members,
        invitations,
        activities,
        notifications,
        settings,
        profile,
        unreadCount,
        apiMembers: apiDataOrganizationId === organizationId ? apiMembers : [],
        apiInvitations: apiDataOrganizationId === organizationId ? apiInvitations : [],
        apiRoles: apiDataOrganizationId === organizationId ? apiRoles : [],
        apiLoading: activeOrganization.loading || (!!organizationId && (apiLoading || apiDataOrganizationId !== organizationId)),
        apiError: apiDataOrganizationId === organizationId ? apiError : null,
        reloadApiData,
        assignApiRole,
        setApiMemberStatus,
        removeApiMember,
        createApiInvitation,
        revokeApiInvitation,
        assignOperationalRole,
        updateMemberDepartment,
        toggleMemberStatus,
        removeMember,
        sendInvitation,
        resendInvitation,
        cancelInvitation,
        updateOperationalSettings,
        toggleNotificationRead,
        markAllNotificationsRead,
        updateProfile,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) {
    throw new Error("useAdmin must be used within an AdminProvider");
  }
  return ctx;
}
