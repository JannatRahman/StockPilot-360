import type { PlatformSettingsState, SuperAdminProfileState } from "@/types/super-admin";

export const INITIAL_PLATFORM_SETTINGS: PlatformSettingsState = {
  general: {
    platformName: "StockPilot 360",
    platformDescription:
      "Multi-tenant Inventory Management and Business Intelligence SaaS platform for modern supply chains.",
    contactEmail: "support@stockpilot360.io",
    website: "https://stockpilot360.io",
    logoPreviewUrl: "",
  },
  subscriptionDefaults: {
    defaultTrialDays: 14,
    gracePeriodDays: 7,
    autoRenewDefault: true,
    allowSelfServeDowngrade: true,
  },
  notifications: {
    emailAlerts: true,
    newOrgAlert: true,
    suspensionAlert: true,
    paymentFailureAlert: true,
    weeklyDigest: false,
  },
  security: {
    sessionTimeoutMinutes: 60,
    minPasswordLength: 10,
    requireUppercase: true,
    requireSpecialChar: true,
    securityEmailAlerts: true,
  },
};

export const INITIAL_SUPER_ADMIN_PROFILE: SuperAdminProfileState = {
  name: "Avery Sterling",
  email: "superadmin@stockpilot360.io",
  role: "Super Admin",
  avatarInitials: "AS",
  avatarPreviewUrl: "",
  phone: "+1 (415) 890-4420",
  timezone: "America/Los_Angeles (UTC-8)",
  department: "Platform Operations",
  createdAt: "2025-08-15",
  lastLoginAt: "2026-12-24 23:40",
};
