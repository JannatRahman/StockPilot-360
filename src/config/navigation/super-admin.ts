import {
  BarChart3,
  Building2,
  CreditCard,
  Layers,
  LayoutDashboard,
  ScrollText,
  Settings,
  UserCircle,
  Users,
} from "lucide-react";
import type { RoleSidebarConfig } from "./types";

export const SUPER_ADMIN_NAV_CONFIG: RoleSidebarConfig = {
  role: "SUPER_ADMIN",
  roleLabel: "Super Admin",
  homeHref: "/dashboard/super-admin",
  items: [
    {
      label: "Dashboard",
      href: "/dashboard/super-admin",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      label: "Organizations",
      href: "/dashboard/super-admin/organizations",
      icon: Building2,
    },
    {
      label: "Subscriptions",
      href: "/dashboard/super-admin/subscriptions",
      icon: CreditCard,
    },
    {
      label: "Plans",
      href: "/dashboard/super-admin/plans",
      icon: Layers,
    },
    {
      label: "Users",
      href: "/dashboard/super-admin/users",
      icon: Users,
    },
    {
      label: "Analytics",
      href: "/dashboard/super-admin/analytics",
      icon: BarChart3,
    },
    {
      label: "Audit Logs",
      href: "/dashboard/super-admin/audit-logs",
      icon: ScrollText,
    },
    {
      label: "Settings",
      href: "/dashboard/super-admin/settings",
      icon: Settings,
    },
    {
      label: "Profile",
      href: "/dashboard/super-admin/profile",
      icon: UserCircle,
    },
  ],
};
