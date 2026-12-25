import { INVENTORY_MANAGER_NAV_CONFIG } from "./inventory-manager";
import { ORGANIZATION_ADMIN_NAV_CONFIG } from "./organization-admin";
import { ORGANIZATION_OWNER_NAV_CONFIG } from "./organization-owner";
import { SUPER_ADMIN_NAV_CONFIG } from "./super-admin";
import type { PlatformRole, RoleSidebarConfig } from "./types";

export type { PlatformRole, RoleSidebarConfig, SidebarNavItem } from "./types";

/**
 * Role-to-navigation registry.
 * Additional roles can register their own flat module configs here as their
 * dashboards are implemented.
 */
export const ROLE_NAVIGATION_REGISTRY: Partial<
  Record<PlatformRole, RoleSidebarConfig>
> = {
  SUPER_ADMIN: SUPER_ADMIN_NAV_CONFIG,
  ORGANIZATION_OWNER: ORGANIZATION_OWNER_NAV_CONFIG,
  ORGANIZATION_ADMIN: ORGANIZATION_ADMIN_NAV_CONFIG,
  INVENTORY_MANAGER: INVENTORY_MANAGER_NAV_CONFIG,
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
