import {
  Activity,
  Bell,
  LayoutDashboard,
  Mail,
  Settings,
  Shield,
  UserCircle,
  Users,
} from "lucide-react";
import type { RoleSidebarConfig } from "./types";

export const ORGANIZATION_ADMIN_NAV_CONFIG: RoleSidebarConfig = {
  role: "ORGANIZATION_ADMIN",
  roleLabel: "ORGANIZATION ADMINISTRATION",
  homeHref: "/dashboard/admin",
  items: [
    {
      label: "Dashboard",
      href: "/dashboard/admin",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      label: "Users",
      href: "/dashboard/admin/users",
      icon: Users,
    },
    {
      label: "Roles & Permissions",
      href: "/dashboard/admin/roles",
      icon: Shield,
    },
    {
      label: "Invitations",
      href: "/dashboard/admin/invitations",
      icon: Mail,
    },
    {
      label: "Settings",
      href: "/dashboard/admin/settings",
      icon: Settings,
    },
    {
      label: "Activity",
      href: "/dashboard/admin/activity",
      icon: Activity,
    },
    {
      label: "Notifications",
      href: "/dashboard/admin/notifications",
      icon: Bell,
    },
    {
      label: "My Profile",
      href: "/dashboard/admin/profile",
      icon: UserCircle,
    },
  ],
};
