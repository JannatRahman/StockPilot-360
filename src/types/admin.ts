import type {
  InvitationStatus,
  MemberStatus,
  OrgAssignableRole,
} from "@/types/owner";

export type AdminAssignableRole = Exclude<
  OrgAssignableRole,
  "Organization Owner" | "Organization Admin"
>;

export interface AdminInvitation {
  id: string;
  email: string;
  role: AdminAssignableRole;
  status: InvitationStatus;
  invitedBy: string;
  sentAt: string;
  expiresAt: string;
  message?: string;
}

export type AdminActivityCategory =
  | "Member Management"
  | "Role & Access"
  | "Invitations"
  | "Operational Settings";

export interface AdminActivityLog {
  id: string;
  activity: string;
  performedBy: string;
  category: AdminActivityCategory;
  relatedEntity: string;
  timestamp: string;
  status: "success" | "info" | "warning";
  details: string;
}

export type AdminNotificationCategory =
  | "Member"
  | "Invitation"
  | "Role"
  | "Usage"
  | "Approval"
  | "System";

export interface AdminNotificationItem {
  id: string;
  title: string;
  description: string;
  category: AdminNotificationCategory;
  timestamp: string;
  read: boolean;
  priority: "normal" | "important";
  href: string;
}

export interface AdminOperationalSettings {
  readOnlyOrg: {
    name: string;
    logoInitials: string;
    contactEmail: string;
    contactPhone: string;
    status: "active";
    currency: string;
    taxLabel: string;
    taxRatePercent: number;
  };
  operational: {
    defaultMeasurementUnit: "Units / lb" | "Units / kg";
    defaultWarehouse: string;
    autoLowStockThresholdPct: number;
    requireReasonForStockAdjustment: boolean;
    enableBarcodeScanning: boolean;
  };
  notifications: {
    invitationAlerts: boolean;
    memberActivityAlerts: boolean;
    roleUpdateAlerts: boolean;
    usageLimitWarnings: boolean;
    approvalStatusAlerts: boolean;
  };
}

export interface AdminProfileState {
  name: string;
  email: string;
  phone: string;
  avatarInitials: string;
  avatarUrl: string;
  timezone: string;
  department: string;
  lastLoginAt: string;
  activeSessions: number;
}

export interface AdminMemberRecord {
  id: string;
  name: string;
  email: string;
  avatarInitials: string;
  role: OrgAssignableRole;
  status: MemberStatus;
  joinedAt: string;
  lastActiveAt: string;
  department: string;
}
