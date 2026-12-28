const ROLE_DASHBOARDS: Readonly<Record<string, string>> = {
  SUPER_ADMIN: "/dashboard/super-admin",
  OWNER: "/dashboard/owner",
  ADMIN: "/dashboard/admin",
  INVENTORY_MANAGER: "/dashboard/inventory-manager",
  WAREHOUSE_MANAGER: "/dashboard/warehouse-manager",
  PROCUREMENT_OFFICER: "/dashboard/procurement-officer",
  SALES_MANAGER: "/dashboard/sales-manager",
  FINANCE_OFFICER: "/dashboard/finance-officer",
  VIEWER: "/dashboard/viewer-auditor",
  AUDITOR: "/dashboard/viewer-auditor",
};

/** Resolves persisted role keys and supported display labels to dashboard routes. */
export function getDashboardPath(role: string | undefined | null): string {
  if (!role) return "/unauthorized";

  const normalized = role.trim().toUpperCase().replace(/[\s-]+/g, "_");
  const roleKey =
    normalized === "ORGANIZATION_OWNER"
      ? "OWNER"
      : normalized === "ORGANIZATION_ADMIN"
        ? "ADMIN"
        : normalized === "VIEWER_AUDITOR"
          ? "VIEWER"
          : normalized;

  return Object.hasOwn(ROLE_DASHBOARDS, roleKey)
    ? ROLE_DASHBOARDS[roleKey]
    : "/unauthorized";
}

export interface MembershipRoleSummary {
  roleKeys: readonly string[];
}

/**
 * Uses the first membership from the organizations API. That API sorts by
 * organization name and ID, matching the existing useOrganization default.
 * Ambiguous role sets fail closed instead of choosing a role arbitrarily.
 */
export function getMembershipDashboardPath(
  memberships: readonly MembershipRoleSummary[],
): string | null {
  const selectedMembership = memberships[0];
  if (!selectedMembership) return null;

  const paths = new Set(selectedMembership.roleKeys.map(getDashboardPath));
  if (paths.size !== 1) return "/unauthorized";

  const [path] = paths;
  return !path || path === "/unauthorized" ? "/unauthorized" : path;
}
