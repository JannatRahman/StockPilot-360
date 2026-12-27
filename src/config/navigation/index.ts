import { FINANCE_OFFICER_NAV_CONFIG } from "./finance-officer";
import { INVENTORY_MANAGER_NAV_CONFIG } from "./inventory-manager";
import { ORGANIZATION_ADMIN_NAV_CONFIG } from "./organization-admin";
import { ORGANIZATION_OWNER_NAV_CONFIG } from "./organization-owner";
import { PROCUREMENT_OFFICER_NAV_CONFIG } from "./procurement-officer";
import { SALES_MANAGER_NAV_CONFIG } from "./sales-manager";
import { SUPER_ADMIN_NAV_CONFIG } from "./super-admin";
import { WAREHOUSE_MANAGER_NAV_CONFIG } from "./warehouse-manager";
import type { PlatformRole, RoleSidebarConfig } from "./types";

export type { PlatformRole, RoleSidebarConfig, SidebarNavItem } from "./types";

/**
 * Role-to-navigation registry.
 */
export const ROLE_NAVIGATION_REGISTRY: Partial<
  Record<PlatformRole, RoleSidebarConfig>
> = {
  SUPER_ADMIN: SUPER_ADMIN_NAV_CONFIG,
  ORGANIZATION_OWNER: ORGANIZATION_OWNER_NAV_CONFIG,
  ORGANIZATION_ADMIN: ORGANIZATION_ADMIN_NAV_CONFIG,
  INVENTORY_MANAGER: INVENTORY_MANAGER_NAV_CONFIG,
  WAREHOUSE_MANAGER: WAREHOUSE_MANAGER_NAV_CONFIG,
  PROCUREMENT_OFFICER: PROCUREMENT_OFFICER_NAV_CONFIG,
  SALES_MANAGER: SALES_MANAGER_NAV_CONFIG,
  FINANCE_OFFICER: FINANCE_OFFICER_NAV_CONFIG,
};

export function getNavigationForRole(role: PlatformRole): RoleSidebarConfig {
  return (
    ROLE_NAVIGATION_REGISTRY[role] ?? {
      role,
      roleLabel: role.replace(/_/g, " "),
      homeHref: "/dashboard",
      items: [],
    }
  );
}
