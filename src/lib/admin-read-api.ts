import { apiRequest } from "@/lib/api-client";

export interface AdminOrganizationRecord {
  id: string;
  name: string;
  slug: string;
  status: string;
  baseCurrencyCode: string | null;
  timezone: string;
  defaultLandedCostMethod: string;
  createdAt: string;
  _count: { memberships: number; roles: number };
}

export interface AdminAnalyticsRecord {
  organizationId: string;
  counts: {
    products: number;
    warehouses: number;
    suppliers: number;
    openPurchaseOrders: number;
    openSalesOrders: number;
  };
  financialSummary: unknown | null;
}

export interface AdminAuditRecord {
  id: string;
  organizationId: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: unknown;
  createdAt: string;
  actor: { id: string; name: string | null; email: string } | null;
}

export interface AdminNotificationRecord {
  id: string;
  severity: "WARNING" | "INFO";
  category: string;
  title: string;
  message: string;
}

export interface AdminApiPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

function organizationHeaders(organizationId: string) {
  const selectedId = organizationId.trim();
  if (!selectedId) throw new Error("Select an organization first.");
  return { "x-organization-id": selectedId };
}

export function getAdminOrganization(organizationId: string) {
  return apiRequest<AdminOrganizationRecord>(
    `/api/v1/organizations/${encodeURIComponent(organizationId)}`,
    { headers: organizationHeaders(organizationId), cache: "no-store" },
  );
}

export function getAdminAnalytics(organizationId: string, asOfDate?: string) {
  return apiRequest<AdminAnalyticsRecord>("/api/v1/analytics", {
    headers: organizationHeaders(organizationId),
    cache: "no-store",
    query: { organizationId, asOfDate },
  });
}

export function listAdminAuditLogs(
  organizationId: string,
  options: { page?: number; pageSize?: number; action?: string; entityType?: string; entityId?: string } = {},
) {
  return apiRequest<AdminApiPage<AdminAuditRecord>>("/api/v1/audit-logs", {
    headers: organizationHeaders(organizationId),
    cache: "no-store",
    query: options,
  });
}

export async function listAllAdminAuditLogs(organizationId: string) {
  const first = await listAdminAuditLogs(organizationId, { page: 1, pageSize: 100 });
  const remaining = await Promise.all(
    Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) =>
      listAdminAuditLogs(organizationId, { page: index + 2, pageSize: 100 }),
    ),
  );
  return [first, ...remaining].flatMap((page) => page.items);
}

export function listAdminNotifications(organizationId: string) {
  return apiRequest<{ items: AdminNotificationRecord[]; total: number }>(
    "/api/v1/notifications",
    {
      headers: organizationHeaders(organizationId),
      cache: "no-store",
      query: { organizationId },
    },
  );
}
