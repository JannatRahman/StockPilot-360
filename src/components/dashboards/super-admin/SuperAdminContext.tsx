"use client";

import React, { createContext, useContext, useState } from "react";
import { INITIAL_ORGANIZATIONS } from "@/data/super-admin/organizations";
import { INITIAL_PLANS } from "@/data/super-admin/plans";
import { INITIAL_SUBSCRIPTIONS } from "@/data/super-admin/subscriptions";
import { INITIAL_USERS } from "@/data/super-admin/users";
import { INITIAL_AUDIT_LOGS } from "@/data/super-admin/audit-logs";
import {
  INITIAL_PLATFORM_SETTINGS,
  INITIAL_SUPER_ADMIN_PROFILE,
} from "@/data/super-admin/settings";
import type {
  AuditActionType,
  AuditLogEntry,
  BillingCycle,
  Organization,
  Plan,
  PlatformSettingsState,
  PlatformUser,
  Subscription,
  SuperAdminProfileState,
} from "@/types/super-admin";

interface SuperAdminContextValue {
  organizations: Organization[];
  plans: Plan[];
  subscriptions: Subscription[];
  users: PlatformUser[];
  auditLogs: AuditLogEntry[];
  settings: PlatformSettingsState;
  profile: SuperAdminProfileState;
  toggleOrganizationStatus: (orgId: string) => void;
  createPlan: (plan: Omit<Plan, "id">) => Plan;
  updatePlan: (planId: string, updates: Partial<Omit<Plan, "id">>) => void;
  togglePlanStatus: (planId: string) => void;
  changeSubscriptionPlan: (
    subscriptionId: string,
    newPlanId: string,
    billingCycle: BillingCycle
  ) => void;
  toggleUserStatus: (userId: string) => void;
  updateSettings: (nextSettings: PlatformSettingsState) => void;
  updateProfile: (nextProfile: SuperAdminProfileState) => void;
}

const SuperAdminContext = createContext<SuperAdminContextValue | null>(null);

function formatNowTimestamp(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
}

export function SuperAdminProvider({ children }: { children: React.ReactNode }) {
  const [organizations, setOrganizations] = useState<Organization[]>(INITIAL_ORGANIZATIONS);
  const [plans, setPlans] = useState<Plan[]>(INITIAL_PLANS);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>(INITIAL_SUBSCRIPTIONS);
  const [users, setUsers] = useState<PlatformUser[]>(INITIAL_USERS);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(INITIAL_AUDIT_LOGS);
  const [settings, setSettings] = useState<PlatformSettingsState>(INITIAL_PLATFORM_SETTINGS);
  const [profile, setProfile] = useState<SuperAdminProfileState>(INITIAL_SUPER_ADMIN_PROFILE);

  const appendAuditLog = (
    description: string,
    actionType: AuditActionType,
    result: AuditLogEntry["result"],
    org?: { id: string; name: string }
  ) => {
    const entry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      description,
      actorName: profile.name,
      actorEmail: profile.email,
      actorRole: "Super Admin",
      actionType,
      organizationId: org?.id,
      organizationName: org?.name,
      timestamp: formatNowTimestamp(),
      result,
    };
    setAuditLogs((prev) => [entry, ...prev]);
  };

  const toggleOrganizationStatus = (orgId: string) => {
    const target = organizations.find((o) => o.id === orgId);
    if (!target) return;

    const nextStatus = target.status === "suspended" ? "active" : "suspended";
    setOrganizations((prev) =>
      prev.map((org) => (org.id === orgId ? { ...org, status: nextStatus } : org))
    );

    appendAuditLog(
      nextStatus === "suspended"
        ? `Suspended organization ${target.name}`
        : `Reactivated organization ${target.name}`,
      nextStatus === "suspended" ? "organization_suspended" : "organization_reactivated",
      nextStatus === "suspended" ? "warning" : "success",
      { id: target.id, name: target.name }
    );
  };

  const createPlan = (planData: Omit<Plan, "id">): Plan => {
    const newPlan: Plan = {
      ...planData,
      id: `plan-${planData.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`,
    };
    setPlans((prev) => [...prev, newPlan]);
    appendAuditLog(`Created subscription plan ${newPlan.name}`, "plan_created", "success");
    return newPlan;
  };

  const updatePlan = (planId: string, updates: Partial<Omit<Plan, "id">>) => {
    const target = plans.find((p) => p.id === planId);
    if (!target) return;

    const updatedName = updates.name ?? target.name;
    setPlans((prev) =>
      prev.map((p) => (p.id === planId ? { ...p, ...updates } : p))
    );

    if (updates.name) {
      setOrganizations((prev) =>
        prev.map((org) => (org.planId === planId ? { ...org, planName: updatedName } : org))
      );
      setSubscriptions((prev) =>
        prev.map((sub) => (sub.planId === planId ? { ...sub, planName: updatedName } : sub))
      );
    }

    appendAuditLog(`Modified subscription plan ${updatedName}`, "plan_modified", "info");
  };

  const togglePlanStatus = (planId: string) => {
    const target = plans.find((p) => p.id === planId);
    if (!target) return;

    const nextStatus = target.status === "active" ? "disabled" : "active";
    setPlans((prev) =>
      prev.map((p) => (p.id === planId ? { ...p, status: nextStatus } : p))
    );

    appendAuditLog(
      nextStatus === "disabled"
        ? `Disabled subscription plan ${target.name}`
        : `Enabled subscription plan ${target.name}`,
      nextStatus === "disabled" ? "plan_disabled" : "plan_enabled",
      nextStatus === "disabled" ? "warning" : "success"
    );
  };

  const changeSubscriptionPlan = (
    subscriptionId: string,
    newPlanId: string,
    billingCycle: BillingCycle
  ) => {
    const sub = subscriptions.find((s) => s.id === subscriptionId);
    const nextPlan = plans.find((p) => p.id === newPlanId);
    if (!sub || !nextPlan) return;

    const amount =
      billingCycle === "annual" ? nextPlan.annualPrice : nextPlan.monthlyPrice;
    const mrrContribution =
      billingCycle === "annual"
        ? Math.round(nextPlan.annualPrice / 12)
        : nextPlan.monthlyPrice;

    const isUpgrade = nextPlan.monthlyPrice >= (plans.find((p) => p.id === sub.planId)?.monthlyPrice ?? 0);

    setSubscriptions((prev) =>
      prev.map((item) =>
        item.id === subscriptionId
          ? {
              ...item,
              planId: nextPlan.id,
              planName: nextPlan.name,
              billingCycle,
              status: "active",
              amount,
              mrrContribution,
              history: [
                {
                  id: `sh-${Date.now()}`,
                  date: new Date().toISOString().slice(0, 10),
                  action: `Changed to ${nextPlan.name} (${billingCycle})`,
                  previousPlan: item.planName,
                  currentPlan: nextPlan.name,
                  amount,
                },
                ...item.history,
              ],
            }
          : item
      )
    );

    setOrganizations((prev) =>
      prev.map((org) =>
        org.id === sub.organizationId
          ? {
              ...org,
              planId: nextPlan.id,
              planName: nextPlan.name,
              billingCycle,
            }
          : org
      )
    );

    appendAuditLog(
      `Changed ${sub.organizationName} subscription from ${sub.planName} to ${nextPlan.name} (${billingCycle})`,
      isUpgrade ? "subscription_upgraded" : "subscription_downgraded",
      "success",
      { id: sub.organizationId, name: sub.organizationName }
    );
  };

  const toggleUserStatus = (userId: string) => {
    const target = users.find((u) => u.id === userId);
    if (!target) return;

    const nextStatus = target.status === "active" ? "inactive" : "active";
    setUsers((prev) =>
      prev.map((u) =>
        u.id === userId
          ? {
              ...u,
              status: nextStatus,
              memberships: u.memberships.map((m) => ({ ...m, status: nextStatus })),
            }
          : u
      )
    );

    appendAuditLog(
      nextStatus === "active"
        ? `Activated platform user ${target.name}`
        : `Deactivated platform user ${target.name}`,
      nextStatus === "active" ? "user_activated" : "user_deactivated",
      nextStatus === "active" ? "success" : "warning",
      { id: target.primaryOrgId, name: target.primaryOrgName }
    );
  };

  const updateSettings = (nextSettings: PlatformSettingsState) => {
    setSettings(nextSettings);
    appendAuditLog("Updated platform configuration settings", "settings_updated", "info");
  };

  const updateProfile = (nextProfile: SuperAdminProfileState) => {
    setProfile(nextProfile);
  };

  return (
    <SuperAdminContext.Provider
      value={{
        organizations,
        plans,
        subscriptions,
        users,
        auditLogs,
        settings,
        profile,
        toggleOrganizationStatus,
        createPlan,
        updatePlan,
        togglePlanStatus,
        changeSubscriptionPlan,
        toggleUserStatus,
        updateSettings,
        updateProfile,
      }}
    >
      {children}
    </SuperAdminContext.Provider>
  );
}

export function useSuperAdmin(): SuperAdminContextValue {
  const ctx = useContext(SuperAdminContext);
  if (!ctx) {
    throw new Error("useSuperAdmin must be used within a SuperAdminProvider");
  }
  return ctx;
}
