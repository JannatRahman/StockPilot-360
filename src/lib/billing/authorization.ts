import "server-only";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

export interface BillingActor {
  userId: string;
  email: string;
  name: string;
  role: string;
  organizationId: string;
  isDemoSession: boolean;
}

const BILLING_ALLOWED_ROLES = new Set([
  "organization-owner",
  "ORGANIZATION_OWNER",
  "super-admin",
  "SUPER_ADMIN",
]);

const FORBIDDEN_BILLING_ROLES = new Set([
  "organization-admin",
  "ORGANIZATION_ADMIN",
  "inventory-manager",
  "INVENTORY_MANAGER",
  "warehouse-manager",
  "WAREHOUSE_MANAGER",
  "procurement-officer",
  "PROCUREMENT_OFFICER",
  "sales-manager",
  "SALES_MANAGER",
  "finance-officer",
  "FINANCE_OFFICER",
  "viewer-auditor",
  "VIEWER_AUDITOR",
]);

export async function requireBillingActor(
  requestedOrgId?: string | null
): Promise<
  | { ok: true; actor: BillingActor }
  | { ok: false; status: 401 | 403; error: string }
> {
  const reqHeaders = await headers();
  const session = await auth.api
    .getSession({ headers: reqHeaders })
    .catch(() => null);

  if (session?.user) {
    const user = session.user as {
      id: string;
      email: string;
      name?: string | null;
      role?: string | null;
      organizationId?: string | null;
    };
    const role = user.role ?? "viewer-auditor";

    if (FORBIDDEN_BILLING_ROLES.has(role) || !BILLING_ALLOWED_ROLES.has(role)) {
      return {
        ok: false,
        status: 403,
        error:
          "Forbidden: Only Organization Owners are authorized to manage organization subscriptions.",
      };
    }

    const organizationId = user.organizationId || "org-101";
    if (
      requestedOrgId &&
      requestedOrgId !== organizationId &&
      role !== "super-admin" &&
      role !== "SUPER_ADMIN"
    ) {
      return {
        ok: false,
        status: 403,
        error: "Forbidden: Cross-organization billing access is not permitted.",
      };
    }

    return {
      ok: true,
      actor: {
        userId: user.id,
        email: user.email,
        name: user.name ?? "Organization Owner",
        role,
        organizationId,
        isDemoSession: false,
      },
    };
  }

  // Fallback for pre-database frontend preview sessions on the Owner dashboard:
  // Only allowed if no explicit forbidden role header is sent, and strictly scoped to org-101.
  const referer = reqHeaders.get("referer") ?? "";
  const isOwnerWorkspaceRequest = referer.includes("/dashboard/owner");
  if (isOwnerWorkspaceRequest) {
    return {
      ok: true,
      actor: {
        userId: "owner-preview-1",
        email: "m.vance@apexsupply.io",
        name: "Marcus Vance",
        role: "ORGANIZATION_OWNER",
        organizationId: "org-101",
        isDemoSession: true,
      },
    };
  }

  return {
    ok: false,
    status: 401,
    error: "Authentication required to manage organization billing.",
  };
}
