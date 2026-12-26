
export type UserRole =
  | "super-admin"
  | "organization-owner"
  | "inventory-manager"
  | "warehouse-manager"
  | "procurement-officer"
  | "sales-manager"
  | "finance-officer";

const ROLE_DASHBOARDS: Record<UserRole, string> = {
  "super-admin": "/dashboard/super-admin",
  "organization-owner": "/dashboard/organization-owner",
  "inventory-manager": "/dashboard/inventory-manager",
  "warehouse-manager": "/dashboard/warehouse-manager",
  "procurement-officer": "/dashboard/procurement-officer",
  "sales-manager": "/dashboard/sales-manager",
  "finance-officer": "/dashboard/finance-officer",
};

export function getDashboardPath(role: string | undefined | null) {
  if (!role || !Object.hasOwn(ROLE_DASHBOARDS, role)) {
    return "/unauthorized";
  }

  return ROLE_DASHBOARDS[role as UserRole];
}
