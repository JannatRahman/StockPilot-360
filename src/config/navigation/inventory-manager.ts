import {
  BarChart3,
  Boxes,
  ClipboardCheck,
  FolderTree,
  LayoutDashboard,
  Package,
} from "lucide-react";
import type { RoleSidebarConfig } from "./types";

export const INVENTORY_MANAGER_NAV_CONFIG: RoleSidebarConfig = {
  role: "INVENTORY_MANAGER",
  roleLabel: "INVENTORY MANAGEMENT",
  homeHref: "/dashboard/inventory-manager",
  items: [
    {
      label: "Dashboard",
      href: "/dashboard/inventory-manager",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      label: "Products",
      href: "/dashboard/inventory-manager/products",
      icon: Package,
    },
    {
      label: "Categories",
      href: "/dashboard/inventory-manager/categories",
      icon: FolderTree,
    },
    {
      label: "Stock Management",
      href: "/dashboard/inventory-manager/stock",
      icon: Boxes,
    },
    {
      label: "Stock Adjustments",
      href: "/dashboard/inventory-manager/adjustments",
      icon: ClipboardCheck,
    },
    {
      label: "Inventory Reports",
      href: "/dashboard/inventory-manager/reports",
      icon: BarChart3,
    },
  ],
};
