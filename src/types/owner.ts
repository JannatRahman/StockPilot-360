export type OrgAssignableRole =
  | "Organization Owner"
  | "Organization Admin"
  | "Inventory Manager"
  | "Warehouse Manager"
  | "Procurement Officer"
  | "Sales Manager"
  | "Finance Officer"
  | "Viewer / Auditor";

export type MemberStatus = "active" | "inactive";

export type InvitationStatus = "pending" | "accepted" | "expired" | "cancelled";

export type ApprovalCategory =
  | "High-Value Stock Adjustment"
  | "Large Warehouse Transfer"
  | "Purchase Order Threshold"
  | "Administrative Change";

export type ApprovalStatus = "pending" | "approved" | "rejected";

export type OrgAuditCategory =
  | "Organization Settings"
  | "Member Management"
  | "Role & Access"
  | "Approvals"
  | "Inventory"
  | "Finance";

export interface OwnerOrganizationSettings {
  id: string;
  name: string;
  logoInitials: string;
  logoUrl: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  currency: "USD" | "CAD" | "EUR" | "GBP";
  timezone: string;
  dateFormat: "MMM D, YYYY" | "YYYY-MM-DD" | "DD/MM/YYYY";
  measurementUnit: "Units / kg" | "Units / lb";
  taxEnabled: boolean;
  taxLabel: string;
  taxRatePercent: number;
  taxRegistrationId: string;
  brandAccentColor: string;
}

export interface OrganizationMember {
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

export interface MemberInvitation {
  id: string;
  email: string;
  role: Exclude<OrgAssignableRole, "Organization Owner">;
  status: InvitationStatus;
  invitedBy: string;
  sentAt: string;
  expiresAt: string;
}

export interface RoleDefinition {
  id: string;
  name: OrgAssignableRole;
  description: string;
  roleType: "System Protected" | "Operational" | "Read-Only";
  permissions: {
    module:
      | "Product Management"
      | "Inventory Management"
      | "Warehouse Operations"
      | "Procurement"
      | "Sales"
      | "Financial Reports"
      | "User Management"
      | "Organization Settings";
    access: "Manage" | "Write" | "Read" | "None";
  }[];
}

export interface OwnerPlanTier {
  id: string;
  name: string;
  monthlyPrice: number;
  annualPrice: number;
  maxUsers: number;
  maxWarehouses: number;
  maxProducts: number;
  maxStorageGb: number;
  advancedAnalytics: boolean;
  features: string[];
}

export interface OwnerSubscriptionState {
  planId: string;
  planName: string;
  status: "active" | "trial";
  billingCycle: "monthly" | "annual";
  startDate: string;
  renewalDate: string;
  trialExpiryDate?: string;
  price: number;
  pendingUpgradeRequest?: string;
  history: {
    id: string;
    date: string;
    event: string;
    previousPlan: string;
    currentPlan: string;
    status: "Completed" | "Requested";
  }[];
}

export interface ApprovalRequest {
  id: string;
  category: ApprovalCategory;
  title: string;
  description: string;
  submittedBy: string;
  submittedByRole: string;
  submittedAt: string;
  amountOrImpact: string;
  status: ApprovalStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string;
}

export interface OrgAuditLog {
  id: string;
  activity: string;
  performedBy: string;
  category: OrgAuditCategory;
  relatedEntity: string;
  timestamp: string;
  status: "success" | "warning" | "info";
  details: string;
}

export interface WarehouseStockSummary {
  id: string;
  name: string;
  location: string;
  skuCount: number;
  totalUnits: number;
  stockValue: number;
  utilizationPct: number;
}

export interface LowStockAlertItem {
  id: string;
  sku: string;
  productName: string;
  warehouseName: string;
  currentQty: number;
  minQty: number;
}

export interface MonthlyPerformancePoint {
  month: string;
  sales: number;
  purchases: number;
  cogs: number;
  grossProfit: number;
}

export interface OwnerProfileState {
  name: string;
  email: string;
  phone: string;
  avatarInitials: string;
  avatarUrl: string;
  timezone: string;
  lastLoginAt: string;
  activeSessions: number;
}
