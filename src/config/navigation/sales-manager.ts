import {
  BarChart3,
  BookmarkCheck,
  LayoutDashboard,
  PackageCheck,
  RotateCcw,
  ShoppingBag,
  UserCircle,
  Users,
} from "lucide-react";
import type { RoleSidebarConfig } from "./types";

export const SALES_MANAGER_NAV_CONFIG: RoleSidebarConfig = {
  role: "SALES_MANAGER",
  roleLabel: "SALES OPERATIONS",
  homeHref: "/dashboard/sales-manager",
  items: [
    {
      label: "Dashboard",
      href: "/dashboard/sales-manager",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      label: "Customers",
      href: "/dashboard/sales-manager/customers",
      icon: Users,
    },
    {
      label: "Sales Orders",
      href: "/dashboard/sales-manager/orders",
      icon: ShoppingBag,
    },
    {
      label: "Stock Reservations",
      href: "/dashboard/sales-manager/reservations",
      icon: BookmarkCheck,
    },
    {
      label: "Order Fulfillment",
      href: "/dashboard/sales-manager/fulfillment",
      icon: PackageCheck,
    },
    {
      label: "Sales Returns",
      href: "/dashboard/sales-manager/returns",
      icon: RotateCcw,
    },
    {
      label: "Sales Reports",
      href: "/dashboard/sales-manager/reports",
      icon: BarChart3,
    },
    {
      label: "My Profile",
      href: "/dashboard/sales-manager/profile",
      icon: UserCircle,
    },
  ],
};
