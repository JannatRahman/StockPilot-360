import { INITIAL_AUDIT_LOGS } from "@/components/modules/sales/mock-data";
import type { AuditActionType, AuditLogEntry, AuditStatus } from "@/types/sales";

const auditStore: AuditLogEntry[] = INITIAL_AUDIT_LOGS.map((e) => ({ ...e }));

export function listAuditLogs(
  organizationId: string,
  filters?: {
    search?: string | null;
    role?: string | null;
    status?: string | null;
    action?: string | null;
  },
): AuditLogEntry[] {
  const query = filters?.search?.trim().toLowerCase() ?? "";
  const roleFilter = filters?.role?.trim().toUpperCase() ?? "";
  const statusFilter = filters?.status?.trim().toUpperCase() ?? "";
  const actionFilter = filters?.action?.trim().toUpperCase() ?? "";

  return auditStore
    .filter((entry) => {
      if (entry.organizationId !== organizationId) return false;
      if (roleFilter && roleFilter !== "ALL" && entry.role !== roleFilter) {
        return false;
      }
      if (
        statusFilter &&
        statusFilter !== "ALL" &&
        entry.status !== statusFilter
      ) {
        return false;
      }
      if (
        actionFilter &&
        actionFilter !== "ALL" &&
        entry.action !== actionFilter
      ) {
        return false;
      }
      if (query) {
        const hay = `${entry.user} ${entry.role} ${entry.action} ${entry.resource} ${entry.resourceId} ${entry.details}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export function appendAuditLog(input: {
  organizationId: string;
  user: string;
  role: string;
  action: AuditActionType;
  resource: string;
  resourceId: string;
  status: AuditStatus;
  details: string;
}): AuditLogEntry {
  const entry: AuditLogEntry = {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    ...input,
  };
  auditStore.unshift(entry);
  return entry;
}
