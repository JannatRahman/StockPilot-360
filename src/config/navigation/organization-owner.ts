import {
  Activity,
  BarChart3,
  Building2,
  CheckSquare,
  CreditCard,
  LayoutDashboard,
  ScrollText,
  Shield,
  UserCircle,
  Users,
} from "lucide-react";
import type { RoleSidebarConfig } from "./types";

export const ORGANIZATION_OWNER_NAV_CONFIG: RoleSidebarConfig = {
  role: "ORGANIZATION_OWNER",
  roleLabel: "ORGANIZATION WORKSPACE",
  homeHref: "/dashboard/owner",
  items: [
    {
      label: "Dashboard",
      href: "/dashboard/owner",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      label: "Organization",
      href: "/dashboard/owner/organization",
      icon: Building2,
    },
    {
      label: "Members",
      href: "/dashboard/owner/members",
      icon: Users,
    },
    {
      label: "Roles & Permissions",
      href: "/dashboard/owner/roles",
      icon: Shield,
    },
    {
      label: "Subscription",
      href: "/dashboard/owner/subscription",
      icon: CreditCard,
    },
    {
      label: "Usage & Limits",
      href: "/dashboard/owner/usage",
      icon: Activity,
    },
    {
      label: "Reports & Analytics",
      href: "/dashboard/owner/reports",
      icon: BarChart3,
    },
    {
      label: "Approvals",
      href: "/dashboard/owner/approvals",
      icon: CheckSquare,
    },
    {
      label: "Audit Logs",
      href: "/dashboard/owner/audit-logs",
      icon: ScrollText,
    },
    {
      label: "My Profile",
      href: "/dashboard/owner/profile",
      icon: UserCircle,
    },
  ],
};
