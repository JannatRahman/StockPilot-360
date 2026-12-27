"use client";

import React, { createContext, useContext, useState } from "react";
import {
  AVAILABLE_OWNER_PLANS,
  INITIAL_OWNER_APPROVALS,
  INITIAL_OWNER_AUDIT_LOGS,
  INITIAL_OWNER_INVITATIONS,
  INITIAL_OWNER_MEMBERS,
  INITIAL_OWNER_ORG,
  INITIAL_OWNER_PROFILE,
  INITIAL_OWNER_SUBSCRIPTION,
  OWNER_USAGE_METRICS,
} from "@/data/owner/workspace";
import type {
  ApprovalRequest,
  MemberInvitation,
  OrgAssignableRole,
  OrgAuditCategory,
  OrgAuditLog,
  OrganizationMember,
  OwnerOrganizationSettings,
  OwnerPlanTier,
  OwnerProfileState,
  OwnerSubscriptionState,
} from "@/types/owner";

interface OwnerContextValue {
  organization: OwnerOrganizationSettings;
  profile: OwnerProfileState;
  members: OrganizationMember[];
  invitations: MemberInvitation[];
  subscription: OwnerSubscriptionState;
  plans: OwnerPlanTier[];
  currentPlan: OwnerPlanTier;
  approvals: ApprovalRequest[];
  auditLogs: OrgAuditLog[];
  usage: {
    usersUsed: number;
    warehousesUsed: number;
    productsUsed: number;
    storageUsedGb: number;
  };
  activeOwnersCount: number;
  updateOrganization: (next: OwnerOrganizationSettings) => void;
  updateProfile: (next: OwnerProfileState) => void;
  changeMemberRole: (
    memberId: string,
    role: OrgAssignableRole
  ) => { ok: boolean; error?: string };
  toggleMemberStatus: (memberId: string) => { ok: boolean; error?: string };
  removeMember: (memberId: string) => { ok: boolean; error?: string };
  sendInvitation: (
    email: string,
    role: Exclude<OrgAssignableRole, "Organization Owner">
  ) => { ok: boolean; error?: string };
  resendInvitation: (invitationId: string) => void;
  cancelInvitation: (invitationId: string) => void;
  requestPlanUpgrade: (planId: string, billingCycle: "monthly" | "annual") => void;
  approveRequest: (approvalId: string) => void;
  rejectRequest: (approvalId: string, reason: string) => void;
}

const OwnerContext = createContext<OwnerContextValue | null>(null);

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

export function OwnerProvider({ children }: { children: React.ReactNode }) {
  const [organization, setOrganization] =
    useState<OwnerOrganizationSettings>(INITIAL_OWNER_ORG);
  const [profile, setProfile] =
    useState<OwnerProfileState>(INITIAL_OWNER_PROFILE);
  const [members, setMembers] =
    useState<OrganizationMember[]>(INITIAL_OWNER_MEMBERS);
  const [invitations, setInvitations] =
    useState<MemberInvitation[]>(INITIAL_OWNER_INVITATIONS);
  const [subscription, setSubscription] =
    useState<OwnerSubscriptionState>(INITIAL_OWNER_SUBSCRIPTION);
  const [approvals, setApprovals] =
    useState<ApprovalRequest[]>(INITIAL_OWNER_APPROVALS);
  const [auditLogs, setAuditLogs] =
    useState<OrgAuditLog[]>(INITIAL_OWNER_AUDIT_LOGS);

  const currentPlan =
    AVAILABLE_OWNER_PLANS.find((p) => p.id === subscription.planId) ??
    AVAILABLE_OWNER_PLANS[2];

  const activeOwnersCount = members.filter(
    (m) => m.role === "Organization Owner" && m.status === "active"
  ).length;

  const appendAudit = (
    activity: string,
    category: OrgAuditCategory,
    relatedEntity: string,
    status: OrgAuditLog["status"],
    details: string
  ) => {
    const entry: OrgAuditLog = {
      id: `oaud-${Date.now()}`,
      activity,
      performedBy: profile.name,
      category,
      relatedEntity,
      timestamp: nowTimestamp(),
      status,
      details,
    };
    setAuditLogs((prev) => [entry, ...prev]);
  };

  const updateOrganization = (next: OwnerOrganizationSettings) => {
    setOrganization(next);
    appendAudit(
      `Updated organization profile and configuration for ${next.name}`,
      "Organization Settings",
      next.id,
      "info",
      "Organization details, regional preferences, or tax settings updated."
    );
  };

  const updateProfile = (next: OwnerProfileState) => {
    setProfile(next);
  };

  const changeMemberRole = (
    memberId: string,
    role: OrgAssignableRole
  ): { ok: boolean; error?: string } => {
    const target = members.find((m) => m.id === memberId);
    if (!target) return { ok: false, error: "Member not found." };

    if (
      target.role === "Organization Owner" &&
      role !== "Organization Owner" &&
      activeOwnersCount <= 1
    ) {
      return {
        ok: false,
        error: "Cannot demote the last active Organization Owner.",
      };
    }

    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, role } : m))
    );
    appendAudit(
      `Changed role for ${target.name} from ${target.role} to ${role}`,
      "Role & Access",
      target.id,
      "success",
      `Role assignment updated in ${organization.name}.`
    );
    return { ok: true };
  };

  const toggleMemberStatus = (
    memberId: string
  ): { ok: boolean; error?: string } => {
    const target = members.find((m) => m.id === memberId);
    if (!target) return { ok: false, error: "Member not found." };

    if (
      target.role === "Organization Owner" &&
      target.status === "active" &&
      activeOwnersCount <= 1
    ) {
      return {
        ok: false,
        error: "Cannot deactivate the last active Organization Owner.",
      };
    }

    const nextStatus = target.status === "active" ? "inactive" : "active";
    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, status: nextStatus } : m))
    );
    appendAudit(
      nextStatus === "active"
        ? `Activated member ${target.name}`
        : `Deactivated member ${target.name}`,
      "Member Management",
      target.id,
      nextStatus === "active" ? "success" : "warning",
      `Member status set to ${nextStatus}.`
    );
    return { ok: true };
  };

  const removeMember = (memberId: string): { ok: boolean; error?: string } => {
    const target = members.find((m) => m.id === memberId);
    if (!target) return { ok: false, error: "Member not found." };

    if (target.role === "Organization Owner" && activeOwnersCount <= 1) {
      return {
        ok: false,
        error: "Cannot remove the last active Organization Owner.",
      };
    }

    setMembers((prev) => prev.filter((m) => m.id !== memberId));
    appendAudit(
      `Removed member ${target.name} (${target.email}) from organization`,
      "Member Management",
      target.id,
      "warning",
      `Former role: ${target.role}.`
    );
    return { ok: true };
  };

  const sendInvitation = (
    email: string,
    role: Exclude<OrgAssignableRole, "Organization Owner">
  ): { ok: boolean; error?: string } => {
    const normalized = email.trim().toLowerCase();
    if (!normalized || !normalized.includes("@")) {
      return { ok: false, error: "Please enter a valid email address." };
    }
    if (members.some((m) => m.email.toLowerCase() === normalized)) {
      return { ok: false, error: "This user is already a member of the organization." };
    }
    if (
      invitations.some(
        (i) => i.email.toLowerCase() === normalized && i.status === "pending"
      )
    ) {
      return { ok: false, error: "A pending invitation already exists for this email." };
    }
    const pendingCount = invitations.filter((i) => i.status === "pending").length;
    if (members.length + pendingCount >= currentPlan.maxUsers) {
      return {
        ok: false,
        error: `User limit (${currentPlan.maxUsers}) reached for the ${currentPlan.name} plan. Upgrade to invite more members.`,
      };
    }

    const today = new Date().toISOString().slice(0, 10);
    const expires = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const newInv: MemberInvitation = {
      id: `inv-${Date.now()}`,
      email: normalized,
      role,
      status: "pending",
      invitedBy: profile.name,
      sentAt: today,
      expiresAt: expires,
    };

    setInvitations((prev) => [newInv, ...prev]);
    appendAudit(
      `Sent invitation to ${normalized} as ${role}`,
      "Member Management",
      newInv.id,
      "info",
      "Invitation created (demo session state; backend email dispatch pending)."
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
    appendAudit(
      `Resent invitation to ${target.email}`,
      "Member Management",
      target.id,
      "info",
      `Role: ${target.role}.`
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
    appendAudit(
      `Cancelled pending invitation for ${target.email}`,
      "Member Management",
      target.id,
      "warning",
      `Invitation cancelled by ${profile.name}.`
    );
  };

  const requestPlanUpgrade = (
    planId: string,
    billingCycle: "monthly" | "annual"
  ) => {
    const targetPlan = AVAILABLE_OWNER_PLANS.find((p) => p.id === planId);
    if (!targetPlan) return;

    const today = new Date().toISOString().slice(0, 10);
    setSubscription((prev) => ({
      ...prev,
      pendingUpgradeRequest: `${targetPlan.name} (${billingCycle})`,
      history: [
        {
          id: `osh-${Date.now()}`,
          date: today,
          event: `Upgrade requested (${billingCycle})`,
          previousPlan: prev.planName,
          currentPlan: targetPlan.name,
          status: "Requested",
        },
        ...prev.history,
      ],
    }));
    appendAudit(
      `Submitted subscription upgrade request to ${targetPlan.name} (${billingCycle})`,
      "Organization Settings",
      targetPlan.id,
      "info",
      "Billing checkout integration is pending backend Stripe session setup."
    );
  };

  const approveRequest = (approvalId: string) => {
    const target = approvals.find((a) => a.id === approvalId);
    if (!target) return;
    const today = new Date().toISOString().slice(0, 10);
    setApprovals((prev) =>
      prev.map((a) =>
        a.id === approvalId
          ? {
              ...a,
              status: "approved",
              reviewedBy: profile.name,
              reviewedAt: today,
            }
          : a
      )
    );
    appendAudit(
      `Approved ${target.id}: ${target.title}`,
      "Approvals",
      target.id,
      "success",
      `Submitted by ${target.submittedBy} (${target.amountOrImpact}).`
    );
  };

  const rejectRequest = (approvalId: string, reason: string) => {
    const target = approvals.find((a) => a.id === approvalId);
    if (!target) return;
    const today = new Date().toISOString().slice(0, 10);
    setApprovals((prev) =>
      prev.map((a) =>
        a.id === approvalId
          ? {
              ...a,
              status: "rejected",
              reviewedBy: profile.name,
              reviewedAt: today,
              rejectionReason: reason.trim() || "Rejected by Organization Owner",
            }
          : a
      )
    );
    appendAudit(
      `Rejected ${target.id}: ${target.title}`,
      "Approvals",
      target.id,
      "warning",
      `Reason: ${reason.trim() || "Rejected by Organization Owner"}`
    );
  };

  return (
    <OwnerContext.Provider
      value={{
        organization,
        profile,
        members,
        invitations,
        subscription,
        plans: AVAILABLE_OWNER_PLANS,
        currentPlan,
        approvals,
        auditLogs,
        usage: {
          ...OWNER_USAGE_METRICS,
          usersUsed: members.length,
        },
        activeOwnersCount,
        updateOrganization,
        updateProfile,
        changeMemberRole,
        toggleMemberStatus,
        removeMember,
        sendInvitation,
        resendInvitation,
        cancelInvitation,
        requestPlanUpgrade,
        approveRequest,
        rejectRequest,
      }}
    >
      {children}
    </OwnerContext.Provider>
  );
}

export function useOwner(): OwnerContextValue {
  const ctx = useContext(OwnerContext);
  if (!ctx) {
    throw new Error("useOwner must be used within an OwnerProvider");
  }
  return ctx;
}
