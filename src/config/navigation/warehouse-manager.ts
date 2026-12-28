import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Boxes,
  ClipboardCheck,
  LayoutDashboard,
  PackageCheck,
  PackageOpen,
  RotateCcw,
  Truck,
  Warehouse,
} from "lucide-react";
import type { RoleSidebarConfig } from "./types";

export const WAREHOUSE_MANAGER_NAV_CONFIG: RoleSidebarConfig = {
  role: "WAREHOUSE_MANAGER",
  roleLabel: "WAREHOUSE OPERATIONS",
  homeHref: "/dashboard/warehouse-manager",
  items: [
    {
      label: "Dashboard",
      href: "/dashboard/warehouse-manager",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      label: "Warehouses",
      href: "/dashboard/warehouse-manager/warehouses",
      icon: Warehouse,
    },
    {
      label: "Inventory",
      href: "/dashboard/warehouse-manager/inventory",
      icon: Boxes,
    },
    {
      label: "Receiving",
      href: "/dashboard/warehouse-manager/receiving",
      icon: PackageCheck,
    },
    {
      label: "Return Inspections",
      href: "/dashboard/warehouse-manager/returns",
      icon: RotateCcw,
    },
    {
      label: "Transfers",
      href: "/dashboard/warehouse-manager/transfers",
      icon: ArrowLeftRight,
    },
    {
      label: "Picking",
      href: "/dashboard/warehouse-manager/picking",
      icon: PackageOpen,
    },
    {
      label: "Dispatch",
      href: "/dashboard/warehouse-manager/dispatch",
      icon: Truck,
    },
    {
      label: "Stock Counts",
      href: "/dashboard/warehouse-manager/stock-counts",
      icon: ClipboardCheck,
    },
    {
      label: "Discrepancies",
      href: "/dashboard/warehouse-manager/discrepancies",
      icon: AlertTriangle,
    },
    {
      label: "Reports",
      href: "/dashboard/warehouse-manager/reports",
      icon: BarChart3,
    },
  ],
};
