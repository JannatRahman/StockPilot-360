import {
  BarChart3,
  Calculator,
  FileSpreadsheet,
  LayoutDashboard,
  PackageSearch,
  Receipt,
  TrendingUp,
  UserCircle,
} from "lucide-react";
import type { RoleSidebarConfig } from "./types";

export const FINANCE_OFFICER_NAV_CONFIG: RoleSidebarConfig = {
  role: "FINANCE_OFFICER",
  roleLabel: "FINANCE & ACCOUNTING",
  homeHref: "/dashboard/finance-officer",
  items: [
    {
      label: "Dashboard",
      href: "/dashboard/finance-officer",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      label: "Inventory Valuation",
      href: "/dashboard/finance-officer/inventory-valuation",
      icon: PackageSearch,
    },
    {
      label: "Purchase Costs",
      href: "/dashboard/finance-officer/purchase-costs",
      icon: Receipt,
    },
    {
      label: "Cost of Goods Sold",
      href: "/dashboard/finance-officer/cogs",
      icon: Calculator,
    },
    {
      label: "Profitability",
      href: "/dashboard/finance-officer/profitability",
      icon: TrendingUp,
    },
    {
      label: "Supplier Payables",
      href: "/dashboard/finance-officer/supplier-payables",
      icon: FileSpreadsheet,
    },
    {
      label: "Financial Reports",
      href: "/dashboard/finance-officer/reports",
      icon: BarChart3,
    },
    {
      label: "My Profile",
      href: "/dashboard/finance-officer/profile",
      icon: UserCircle,
    },
  ],
};
