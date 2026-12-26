export type OrganizationStatus = "active" | "suspended" | "trial";

export type PlanTier = "free" | "basic" | "pro" | "enterprise";

export type PlanStatus = "active" | "disabled";

export type BillingCycle = "monthly" | "annual";

export type SubscriptionStatus = "active" | "trial" | "expired" | "cancelled";

export type UserStatus = "active" | "inactive";

export type AuditActionType =
  | "organization_registered"
  | "organization_suspended"
  | "organization_reactivated"
  | "subscription_upgraded"
  | "subscription_downgraded"
  | "plan_created"
  | "plan_modified"
  | "plan_disabled"
  | "plan_enabled"
  | "user_activated"
  | "user_deactivated"
  | "settings_updated";

export interface Plan {
  id: string;
  tier: PlanTier;
  name: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  trialDays: number;
  maxUsers: number;
  maxProducts: number;
  maxWarehouses: number;
  maxStorageGb: number;
  advancedAnalytics: boolean;
  status: PlanStatus;
  features: string[];
}

export interface Organization {
  id: string;
  name: string;
  initials: string;
  industry: string;
  country: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  planId: string;
  planName: string;
  status: OrganizationStatus;
  registeredAt: string;
  usersCount: number;
  productsCount: number;
  warehousesCount: number;
  storageUsedGb: number;
  subscriptionId: string;
  billingCycle: BillingCycle;
  renewalDate: string;
}

export interface UserMembership {
  organizationId: string;
  organizationName: string;
  role: string;
  status: UserStatus;
  joinedAt: string;
}

export interface PlatformUser {
  id: string;
  name: string;
  email: string;
  avatarInitials: string;
  status: UserStatus;
  registeredAt: string;
  lastActiveAt: string;
  primaryOrgId: string;
  primaryOrgName: string;
  primaryRole: string;
  memberships: UserMembership[];
}

export interface SubscriptionHistoryEntry {
  id: string;
  date: string;
  action: string;
  previousPlan: string;
  currentPlan: string;
  amount: number;
}

export interface Subscription {
  id: string;
  organizationId: string;
  organizationName: string;
  planId: string;
  planName: string;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  startDate: string;
  renewalDate: string;
  amount: number;
  mrrContribution: number;
  history: SubscriptionHistoryEntry[];
}

export interface AuditLogEntry {
  id: string;
  description: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  actionType: AuditActionType;
  organizationId?: string;
  organizationName?: string;
  timestamp: string;
  result: "success" | "warning" | "info";
}

export interface SubscriptionActivityItem {
  id: string;
  organizationId: string;
  organizationName: string;
  previousPlan: string;
  currentPlan: string;
  activityType: "Upgraded" | "Downgraded" | "Renewed" | "Trial Started" | "Cancelled";
  date: string;
}

export interface PlatformActivityItem {
  id: string;
  title: string;
  description: string;
  category: "organization" | "subscription" | "plan" | "user" | "system";
  organizationId?: string;
  organizationName?: string;
  timestamp: string;
}

export interface MonthlyMetricPoint {
  month: string;
  organizations: number;
  newOrganizations: number;
  users: number;
  newUsers: number;
  mrr: number;
  activeOrgs: number;
  suspendedOrgs: number;
  trialConversions: number;
  activityCount: number;
}

export interface PlatformSettingsState {
  general: {
    platformName: string;
    platformDescription: string;
    contactEmail: string;
    website: string;
    logoPreviewUrl: string;
  };
  subscriptionDefaults: {
    defaultTrialDays: number;
    gracePeriodDays: number;
    autoRenewDefault: boolean;
    allowSelfServeDowngrade: boolean;
  };
  notifications: {
    emailAlerts: boolean;
    newOrgAlert: boolean;
    suspensionAlert: boolean;
    paymentFailureAlert: boolean;
    weeklyDigest: boolean;
  };
  security: {
    sessionTimeoutMinutes: number;
    minPasswordLength: number;
    requireUppercase: boolean;
    requireSpecialChar: boolean;
    securityEmailAlerts: boolean;
  };
}

export interface SuperAdminProfileState {
  name: string;
  email: string;
  role: "Super Admin";
  avatarInitials: string;
  avatarPreviewUrl: string;
  phone: string;
  timezone: string;
  department: string;
  createdAt: string;
  lastLoginAt: string;
}
