import type { LucideIcon } from "lucide-react";

export type PlatformRole =
  | "SUPER_ADMIN"
  | "ORGANIZATION_OWNER"
  | "ORGANIZATION_ADMIN"
  | "INVENTORY_MANAGER"
  | "WAREHOUSE_MANAGER"
  | "PROCUREMENT_OFFICER"
  | "SALES_MANAGER"
  | "FINANCE_OFFICER"
  | "VIEWER_AUDITOR";

export interface SidebarNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  exact?: boolean;
}

export interface RoleSidebarConfig {
  role: PlatformRole;
  roleLabel: string;
  homeHref: string;
  items: SidebarNavItem[];
}
