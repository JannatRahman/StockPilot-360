import type { TenantSession } from "@/types/role";
import { assertTenantMatch } from "./authorize";

export interface TenantScopedRecord {
  organizationId: string;
}

export function scopeByTenant<T extends TenantScopedRecord>(
  records: T[],
  session: TenantSession,
): T[] {
  return records.filter(
    (record) => record.organizationId === session.organizationId,
  );
}

export function ensurePayloadTenant(
  session: TenantSession,
  payloadOrganizationId: unknown,
): string {
  if (typeof payloadOrganizationId === "string" && payloadOrganizationId.trim()) {
    assertTenantMatch(session, payloadOrganizationId.trim());
  }
  return session.organizationId;
}
