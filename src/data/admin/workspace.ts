import { INITIAL_OWNER_MEMBERS } from "@/data/owner/workspace";
import type {
  AdminActivityLog,
  AdminInvitation,
  AdminMemberRecord,
  AdminNotificationItem,
  AdminOperationalSettings,
  AdminProfileState,
} from "@/types/admin";

export const ADMIN_ORG_PLAN_LIMITS = {
  planName: "Pro",
  maxUsers: 35,
  maxWarehouses: 10,
  warehousesUsed: 4,
  pendingApprovalsCount: 3,
  lowStockAlertsCount: 4,
};

export const INITIAL_ADMIN_MEMBERS: AdminMemberRecord[] =
  INITIAL_OWNER_MEMBERS.map((m) => ({ ...m }));

export const INITIAL_ADMIN_INVITATIONS: AdminInvitation[] = [
  {
    id: "ainv-1",
    email: "l.chen@apexsupply.io",
    role: "Warehouse Manager",
    status: "pending",
    invitedBy: "Marcus Vance",
    sentAt: "2026-12-21",
    expiresAt: "2026-12-28",
  },
  {
    id: "ainv-2",
    email: "k.zimmerman@apexsupply.io",
    role: "Sales Manager",
    status: "pending",
    invitedBy: "Claire Bennett",
    sentAt: "2026-12-23",
    expiresAt: "2026-12-30",
  },
  {
    id: "ainv-3",
    email: "spatel@apexsupply.io",
    role: "Inventory Manager",
    status: "accepted",
    invitedBy: "Claire Bennett",
    sentAt: "2026-01-18",
    expiresAt: "2026-01-25",
  },
  {
    id: "ainv-4",
    email: "contractor.ops@apexsupply.io",
    role: "Viewer / Auditor",
    status: "expired",
    invitedBy: "Claire Bennett",
    sentAt: "2026-10-02",
    expiresAt: "2026-10-09",
  },
];

export const INITIAL_ADMIN_ACTIVITIES: AdminActivityLog[] = [
  {
    id: "aaud-1",
    activity: "Sent workspace invitation to k.zimmerman@apexsupply.io",
    performedBy: "Claire Bennett",
    category: "Invitations",
    relatedEntity: "ainv-2",
    timestamp: "2026-12-23 11:14:22",
    status: "info",
    details: "Assigned Sales Manager role; 7-day invitation window.",
  },
  {
    id: "aaud-2",
    activity: "Updated default warehouse preference to Chicago Central Hub",
    performedBy: "Claire Bennett",
    category: "Operational Settings",
    relatedEntity: "org-101",
    timestamp: "2026-12-20 15:40:09",
    status: "info",
    details: "Applied for new stock receiving workflows.",
  },
  {
    id: "aaud-3",
    activity: "Deactivated member account for Julian Reed",
    performedBy: "Claire Bennett",
    category: "Member Management",
    relatedEntity: "mem-8",
    timestamp: "2026-11-18 16:30:22",
    status: "warning",
    details: "Auditor contract period concluded.",
  },
  {
    id: "aaud-4",
    activity: "Assigned Warehouse Manager role to Devon Brooks",
    performedBy: "Claire Bennett",
    category: "Role & Access",
    relatedEntity: "mem-4",
    timestamp: "2026-02-10 09:25:14",
    status: "success",
    details: "Granted Midwest Hub warehouse operations access.",
  },
  {
    id: "aaud-5",
    activity: "Sophia Patel accepted workspace invitation",
    performedBy: "Sophia Patel",
    category: "Invitations",
    relatedEntity: "ainv-3",
    timestamp: "2026-01-22 10:05:48",
    status: "success",
    details: "Joined as Inventory Manager.",
  },
];

export const INITIAL_ADMIN_NOTIFICATIONS: AdminNotificationItem[] = [
  {
    id: "anot-1",
    title: "Invitation pending acceptance",
    description:
      "k.zimmerman@apexsupply.io has not yet accepted the Sales Manager invitation.",
    category: "Invitation",
    timestamp: "2026-12-23 11:15",
    read: false,
    priority: "normal",
    href: "/dashboard/admin/invitations",
  },
  {
    id: "anot-2",
    title: "Pending approval awaiting Owner review",
    description:
      "3 operational requests (PO-2026-884, Cycle Count Write-Off, TRF-912) are awaiting approval.",
    category: "Approval",
    timestamp: "2026-12-24 09:30",
    read: false,
    priority: "important",
    href: "/dashboard/admin/activity",
  },
  {
    id: "anot-3",
    title: "Low-stock operational alert",
    description:
      "4 SKUs across Chicago, Dallas, Newark, and Seattle warehouses are below minimum thresholds.",
    category: "System",
    timestamp: "2026-12-24 08:00",
    read: false,
    priority: "important",
    href: "/dashboard/admin",
  },
  {
    id: "anot-4",
    title: "Invitation expired",
    description:
      "Invitation for contractor.ops@apexsupply.io expired without acceptance.",
    category: "Invitation",
    timestamp: "2026-10-09 23:59",
    read: true,
    priority: "normal",
    href: "/dashboard/admin/invitations",
  },
  {
    id: "anot-5",
    title: "Member account deactivated",
    description:
      "Julian Reed (Viewer / Auditor) was deactivated in the organization directory.",
    category: "Member",
    timestamp: "2026-11-18 16:30",
    read: true,
    priority: "normal",
    href: "/dashboard/admin/users",
  },
];

export const INITIAL_ADMIN_SETTINGS: AdminOperationalSettings = {
  readOnlyOrg: {
    name: "Apex Supply Chain",
    logoInitials: "AS",
    contactEmail: "operations@apexsupply.io",
    contactPhone: "+1 (312) 555-0194",
    status: "active",
    currency: "USD ($)",
    taxLabel: "Sales Tax",
    taxRatePercent: 8.25,
  },
  operational: {
    defaultMeasurementUnit: "Units / lb",
    defaultWarehouse: "Chicago Central Hub",
    autoLowStockThresholdPct: 20,
    requireReasonForStockAdjustment: true,
    enableBarcodeScanning: true,
  },
  notifications: {
    invitationAlerts: true,
    memberActivityAlerts: true,
    roleUpdateAlerts: true,
    usageLimitWarnings: true,
    approvalStatusAlerts: true,
  },
};

export const INITIAL_ADMIN_PROFILE: AdminProfileState = {
  name: "Claire Bennett",
  email: "c.bennett@apexsupply.io",
  phone: "+1 (312) 555-0188",
  avatarInitials: "CB",
  avatarUrl: "",
  timezone: "America/Chicago (UTC-6)",
  department: "Operations Administration",
  lastLoginAt: "2026-12-24 20:05",
  activeSessions: 1,
};
