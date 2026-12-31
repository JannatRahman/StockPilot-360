"use client";

import React, {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AVAILABLE_OWNER_PLANS,
  INITIAL_OWNER_APPROVALS,
  INITIAL_OWNER_AUDIT_LOGS,
  INITIAL_OWNER_MEMBERS,
  INITIAL_OWNER_ORG,
  INITIAL_OWNER_PROFILE,
  INITIAL_OWNER_SUBSCRIPTION,
  OWNER_USAGE_METRICS,
} from "@/data/owner/workspace";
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
import { useOrganization } from "@/hooks/use-organization";
import type {
  ApprovalRequest,
  OrgAuditCategory,
  OrgAuditLog,
  OrganizationMember,
  OwnerOrganizationSettings,
  OwnerPlanTier,
  OwnerProfileState,
  OwnerSubscriptionState,
} from "@/types/owner";
import type { OwnerMembershipListOptions } from "@/lib/owner-members-api";
import type {
  OwnerInvitationView,
  OwnerMembershipApiStatus,
  OwnerMembershipView,
  OwnerRoleApiRecord,
} from "@/types/owner-api";

interface OwnerContextValue {
  organization: OwnerOrganizationSettings;
  profile: OwnerProfileState;
  // Legacy demo members remain isolated for the other Owner overview/report views.
  members: OrganizationMember[];
  apiMembers: OwnerMembershipView[];
  filteredApiMembers: OwnerMembershipView[] | null;
  apiInvitations: OwnerInvitationView[];
  apiRoles: OwnerRoleApiRecord[];
  apiMembersLoading: boolean;
  apiInvitationsLoading: boolean;
  apiRolesLoading: boolean;
  apiMembersError: string | null;
  apiInvitationsError: string | null;
  apiRolesError: string | null;
  apiActiveOwnersCount: number;
  reloadApiWorkspace: () => Promise<void>;
  searchApiMembers: (options: OwnerMembershipListOptions) => Promise<void>;
  clearApiMemberFilter: () => void;
  addApiMemberRole: (membershipId: string, roleId: string) => Promise<void>;
  setApiMemberStatus: (
    membershipId: string,
    status: OwnerMembershipApiStatus,
  ) => Promise<void>;
  removeApiMember: (membershipId: string) => Promise<void>;
  createApiInvitation: (email: string, roleId: string) => Promise<void>;
  revokeApiInvitation: (invitationId: string) => Promise<void>;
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
  const activeOrganization = useOrganization();
  const organizationId = activeOrganization.organizationId;
  const organizationScope = useMemo(() => ({ id: organizationId }), [organizationId]);
  const currentScopeRef = useRef<typeof organizationScope | null>(null);
  useLayoutEffect(() => {
    currentScopeRef.current = organizationScope;
    return () => { if (currentScopeRef.current === organizationScope) currentScopeRef.current = null; };
  }, [organizationScope]);
  const isCurrentOrganization = useCallback((id: string | null, scope: typeof organizationScope) => currentScopeRef.current === scope && scope.id === id, []);
  const [organization, setOrganization] =
    useState<OwnerOrganizationSettings>(INITIAL_OWNER_ORG);
  const [profile, setProfile] =
    useState<OwnerProfileState>(INITIAL_OWNER_PROFILE);
  const [members] =
    useState<OrganizationMember[]>(INITIAL_OWNER_MEMBERS);
  const [apiMembers, setApiMembers] = useState<OwnerMembershipView[]>([]);
  const [filteredApiMembers, setFilteredApiMembers] =
    useState<OwnerMembershipView[] | null>(null);
  const [apiInvitations, setApiInvitations] = useState<OwnerInvitationView[]>([]);
  const [apiRoles, setApiRoles] = useState<OwnerRoleApiRecord[]>([]);
  const [apiDataOrganizationId, setApiDataOrganizationId] = useState<string | null>(null);
  const [apiMembersLoading, setApiMembersLoading] = useState(true);
  const [apiInvitationsLoading, setApiInvitationsLoading] = useState(true);
  const [apiRolesLoading, setApiRolesLoading] = useState(true);
  const [apiMembersError, setApiMembersError] = useState<string | null>(null);
  const [apiInvitationsError, setApiInvitationsError] = useState<string | null>(null);
  const [apiRolesError, setApiRolesError] = useState<string | null>(null);
  const memberRequest = useRef(0);
  const invitationRequest = useRef(0);
  const rolesRequest = useRef(0);
  const memberFilters = useRef<OwnerMembershipListOptions>({});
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

  const loadApiMembers = useCallback(async (options: OwnerMembershipListOptions = {}) => {
    const selectedOrganizationId = organizationId;
    const requestGeneration = organizationScope;
    if (!isCurrentOrganization(selectedOrganizationId, requestGeneration)) return;
    const requestId = ++memberRequest.current;
    const isFiltered = Boolean(options.search?.trim() || options.status);
    memberFilters.current = options;

    if (!selectedOrganizationId) {
      setApiMembers([]);
      setFilteredApiMembers(null);
      setApiMembersError(null);
      setApiMembersLoading(activeOrganization.loading);
      return;
    }

    setApiMembersLoading(true);
    setApiMembersError(null);
    if (isFiltered) setFilteredApiMembers([]);
    try {
      const result = await listAllOwnerMemberships(selectedOrganizationId, options);
      if (requestId !== memberRequest.current || !isCurrentOrganization(selectedOrganizationId, requestGeneration)) return;
      if (isFiltered) setFilteredApiMembers(result);
      else {
        setApiMembers(result);
        setFilteredApiMembers(null);
      }
    } catch (error) {
      if (requestId !== memberRequest.current || !isCurrentOrganization(selectedOrganizationId, requestGeneration)) return;
      setApiMembersError(error instanceof Error ? error.message : "Unable to load organization members.");
    } finally {
      if (requestId === memberRequest.current && isCurrentOrganization(selectedOrganizationId, requestGeneration)) {
        setApiMembersLoading(false);
      }
    }
  }, [activeOrganization.loading, isCurrentOrganization, organizationScope, organizationId]);

  const loadApiInvitations = useCallback(async () => {
    const selectedOrganizationId = organizationId;
    const requestGeneration = organizationScope;
    if (!isCurrentOrganization(selectedOrganizationId, requestGeneration)) return;
    const requestId = ++invitationRequest.current;
    if (!selectedOrganizationId) {
      setApiInvitations([]);
      setApiInvitationsError(null);
      setApiInvitationsLoading(activeOrganization.loading);
      return;
    }
    setApiInvitationsLoading(true);
    setApiInvitationsError(null);
    try {
      const result = await listAllOwnerInvitations(selectedOrganizationId);
      if (requestId === invitationRequest.current && isCurrentOrganization(selectedOrganizationId, requestGeneration)) {
        setApiInvitations(result);
      }
    } catch (error) {
      if (requestId === invitationRequest.current && isCurrentOrganization(selectedOrganizationId, requestGeneration)) {
        setApiInvitationsError(error instanceof Error ? error.message : "Unable to load invitations.");
      }
    } finally {
      if (requestId === invitationRequest.current && isCurrentOrganization(selectedOrganizationId, requestGeneration)) {
        setApiInvitationsLoading(false);
      }
    }
  }, [activeOrganization.loading, isCurrentOrganization, organizationScope, organizationId]);

  const loadApiRoles = useCallback(async () => {
    const selectedOrganizationId = organizationId;
    const requestGeneration = organizationScope;
    if (!isCurrentOrganization(selectedOrganizationId, requestGeneration)) return;
    const requestId = ++rolesRequest.current;
    if (!selectedOrganizationId) {
      setApiRoles([]);
      setApiRolesError(null);
      setApiRolesLoading(activeOrganization.loading);
      return;
    }
    setApiRolesLoading(true);
    setApiRolesError(null);
    try {
      const result = await listOwnerRoles(selectedOrganizationId);
      if (requestId === rolesRequest.current && isCurrentOrganization(selectedOrganizationId, requestGeneration)) {
        setApiRoles(result);
      }
    } catch (error) {
      if (requestId === rolesRequest.current && isCurrentOrganization(selectedOrganizationId, requestGeneration)) {
        setApiRolesError(error instanceof Error ? error.message : "Unable to load organization roles.");
      }
    } finally {
      if (requestId === rolesRequest.current && isCurrentOrganization(selectedOrganizationId, requestGeneration)) {
        setApiRolesLoading(false);
      }
    }
  }, [activeOrganization.loading, isCurrentOrganization, organizationScope, organizationId]);

  const reloadApiWorkspace = useCallback(async () => {
    const selectedOrganizationId = organizationId;
    const requestGeneration = organizationScope;
    if (!selectedOrganizationId || !isCurrentOrganization(selectedOrganizationId, requestGeneration)) return;
    setApiDataOrganizationId(selectedOrganizationId);
    setApiMembers([]);
    setFilteredApiMembers(null);
    setApiInvitations([]);
    setApiRoles([]);
    await Promise.all([loadApiMembers({}), loadApiInvitations(), loadApiRoles()]);
  }, [isCurrentOrganization, loadApiInvitations, loadApiMembers, loadApiRoles, organizationScope, organizationId]);

  useEffect(() => {
    if (activeOrganization.loading) return;
    if (!organizationId) {
      memberRequest.current += 1;
      invitationRequest.current += 1;
      rolesRequest.current += 1;
      return;
    }
    startTransition(() => { void reloadApiWorkspace(); });
    return () => {
      memberRequest.current += 1;
      invitationRequest.current += 1;
      rolesRequest.current += 1;
    };
  }, [activeOrganization.error, activeOrganization.loading, activeOrganization.status, organizationId, reloadApiWorkspace]);

  const apiActiveOwnersCount = (apiDataOrganizationId === organizationId ? apiMembers : []).filter(
    (member) => member.apiStatus === "ACTIVE" && member.roles.some((role) => role.key === "owner"),
  ).length;

  const addApiMemberRole = async (membershipId: string, roleId: string) => {
    const selectedOrganizationId = organizationId;
    const requestGeneration = organizationScope;
    if (!selectedOrganizationId || !isCurrentOrganization(selectedOrganizationId, requestGeneration)) throw new Error("Select an organization before changing member roles.");
    const member = apiMembers.find((candidate) => candidate.id === membershipId);
    if (!member) throw new Error("Member is no longer in the loaded organization list. Refresh and try again.");
    const existingRoleIds = member.roles.map((role) => role.id);
    const nextRoleIds = existingRoleIds.includes(roleId)
      ? existingRoleIds
      : [...existingRoleIds, roleId];
    if (nextRoleIds.length === existingRoleIds.length) return;
    await assignOwnerMembershipRoles(selectedOrganizationId, membershipId, nextRoleIds);
    if (isCurrentOrganization(selectedOrganizationId, requestGeneration)) await loadApiMembers(memberFilters.current);
  };

  const setApiMemberStatus = async (membershipId: string, status: OwnerMembershipApiStatus) => {
    const selectedOrganizationId = organizationId;
    const requestGeneration = organizationScope;
    if (!selectedOrganizationId || !isCurrentOrganization(selectedOrganizationId, requestGeneration)) throw new Error("Select an organization before changing member status.");
    await updateOwnerMembershipStatus(selectedOrganizationId, membershipId, status);
    if (isCurrentOrganization(selectedOrganizationId, requestGeneration)) await loadApiMembers(memberFilters.current);
  };

  const removeApiMember = async (membershipId: string) => {
    const selectedOrganizationId = organizationId;
    const requestGeneration = organizationScope;
    if (!selectedOrganizationId || !isCurrentOrganization(selectedOrganizationId, requestGeneration)) throw new Error("Select an organization before removing a member.");
    await removeOwnerMembership(selectedOrganizationId, membershipId);
    if (isCurrentOrganization(selectedOrganizationId, requestGeneration)) await loadApiMembers(memberFilters.current);
  };

  const createApiInvitation = async (email: string, roleId: string) => {
    const selectedOrganizationId = organizationId;
    const requestGeneration = organizationScope;
    if (!selectedOrganizationId || !isCurrentOrganization(selectedOrganizationId, requestGeneration)) throw new Error("Select an organization before creating an invitation.");
    await createOwnerInvitation(selectedOrganizationId, { email: email.trim(), roleId });
    if (isCurrentOrganization(selectedOrganizationId, requestGeneration)) await loadApiInvitations();
  };

  const revokeApiInvitation = async (invitationId: string) => {
    const selectedOrganizationId = organizationId;
    const requestGeneration = organizationScope;
    if (!selectedOrganizationId || !isCurrentOrganization(selectedOrganizationId, requestGeneration)) throw new Error("Select an organization before revoking an invitation.");
    await revokeOwnerInvitation(selectedOrganizationId, invitationId);
    if (isCurrentOrganization(selectedOrganizationId, requestGeneration)) await loadApiInvitations();
  };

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
        apiMembers: apiDataOrganizationId === organizationId ? apiMembers : [],
        filteredApiMembers: apiDataOrganizationId === organizationId ? filteredApiMembers : null,
        apiInvitations: apiDataOrganizationId === organizationId ? apiInvitations : [],
        apiRoles: apiDataOrganizationId === organizationId ? apiRoles : [],
        apiMembersLoading: activeOrganization.loading || apiMembersLoading,
        apiInvitationsLoading: activeOrganization.loading || apiInvitationsLoading,
        apiRolesLoading: activeOrganization.loading || apiRolesLoading,
        apiMembersError,
        apiInvitationsError,
        apiRolesError,
        apiActiveOwnersCount,
        reloadApiWorkspace,
        searchApiMembers: loadApiMembers,
        clearApiMemberFilter: () => {
          memberFilters.current = {};
          setFilteredApiMembers(null);
          setApiMembersError(null);
        },
        addApiMemberRole,
        setApiMemberStatus,
        removeApiMember,
        createApiInvitation,
        revokeApiInvitation,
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
