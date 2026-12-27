import {
  BarChart3,
  Building2,
  ClipboardList,
  CreditCard,
  FileText,
  LayoutDashboard,
  PackageCheck,
  RotateCcw,
} from "lucide-react";
import type { RoleSidebarConfig } from "./types";

export const PROCUREMENT_OFFICER_NAV_CONFIG: RoleSidebarConfig = {
  role: "PROCUREMENT_OFFICER",
  roleLabel: "PROCUREMENT OPERATIONS",
  homeHref: "/dashboard/procurement-officer",
  items: [
    {
      label: "Dashboard",
      href: "/dashboard/procurement-officer",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      label: "Suppliers",
      href: "/dashboard/procurement-officer/suppliers",
      icon: Building2,
    },
    {
      label: "Purchase Requisitions",
      href: "/dashboard/procurement-officer/requisitions",
      icon: ClipboardList,
    },
    {
      label: "Purchase Orders",
      href: "/dashboard/procurement-officer/purchase-orders",
      icon: FileText,
    },
    {
      label: "Receiving",
      href: "/dashboard/procurement-officer/goods-received",
      icon: PackageCheck,
    },
    {
      label: "Purchase Returns",
      href: "/dashboard/procurement-officer/returns",
      icon: RotateCcw,
    },
    {
      label: "Payments",
      href: "/dashboard/procurement-officer/payments",
      icon: CreditCard,
    },
    {
      label: "Reports",
      href: "/dashboard/procurement-officer/reports",
      icon: BarChart3,
    },
  ],
};
