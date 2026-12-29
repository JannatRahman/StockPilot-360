"use client";

import type { ComponentType, SVGProps } from "react";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Bell,
  Envelope,
  Gear,
  House,
  LayoutSideContentLeft,
  Magnifier,
  Person,
} from "@gravity-ui/icons";
import { Menu } from "lucide-react";
import { V22_EASE, V22_SPRING } from "@/components/shared/dashboard";
import { SidebarHeader } from "@/components/shared/sidebar/sidebar-header";
import { OrganizationSelector } from "@/components/shared/organization-provider";

export function DashboardSidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const isViewerAuditor =
    pathname?.startsWith("/dashboard/viewer-auditor") ?? false;

  if (
    pathname?.startsWith("/dashboard/super-admin") ||
    pathname?.startsWith("/dashboard/owner") ||
    pathname?.startsWith("/dashboard/admin") ||
    pathname?.startsWith("/dashboard/inventory-manager") ||
    pathname?.startsWith("/dashboard/warehouse-manager") ||
    pathname?.startsWith("/dashboard/procurement-officer") ||
    pathname?.startsWith("/dashboard/sales-manager") ||
    pathname?.startsWith("/dashboard/finance-officer")
  ) {
    return null;
  }

  const navItems: {
    icon: ComponentType<SVGProps<SVGSVGElement>>;
    label: string;
    href: string;
  }[] = [
    { icon: House, label: "Home", href: "/dashboard" },
    { icon: Magnifier, label: "Search", href: "/dashboard" },
    { icon: Bell, label: "Notifications", href: "/dashboard" },
    { icon: Envelope, label: "Messages", href: "/dashboard" },
    { icon: Person, label: "Profile", href: "/dashboard" },
    { icon: Gear, label: "Settings", href: "/dashboard" },
  ];

  const viewerNavItems = [
    { icon: House, label: "Dashboard", href: "/dashboard/viewer-auditor" },
    {
      icon: Magnifier,
      label: "Inventory Overview",
      href: "/dashboard/viewer-auditor/inventory",
    },
    {
      icon: LayoutSideContentLeft,
      label: "Warehouses",
      href: "/dashboard/viewer-auditor/warehouses",
    },
    {
      icon: Envelope,
      label: "Procurement Overview",
      href: "/dashboard/viewer-auditor/procurement",
    },
    {
      icon: Bell,
      label: "Sales Overview",
      href: "/dashboard/viewer-auditor/sales",
    },
    {
      icon: Gear,
      label: "Financial Reports",
      href: "/dashboard/viewer-auditor/financial-reports",
    },
    {
      icon: Gear,
      label: "Audit Logs",
      href: "/dashboard/viewer-auditor/audit-logs",
    },
    {
      icon: Magnifier,
      label: "Reports",
      href: "/dashboard/viewer-auditor/reports",
    },
    {
      icon: Person,
      label: "My Profile",
      href: "/dashboard/viewer-auditor/profile",
    },
  ];

  const renderLinks = (isMobile: boolean, layoutGroupId: string) => {
    if (!isViewerAuditor) {
      return (
        <nav className="flex-1 space-y-1.5 overflow-y-auto px-2.5 py-4">
          {navItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              onClick={isMobile ? () => setMobileOpen(false) : undefined}
              title={collapsed && !isMobile ? item.label : undefined}
              className={`group relative flex items-center rounded-xl text-sm font-medium text-[#A7CBC0] transition-colors hover:bg-white/[0.07] hover:text-white ${
                collapsed && !isMobile
                  ? "justify-center px-2 py-2.5"
                  : "gap-3 px-3 py-2.5"
              }`}
            >
              <item.icon className="size-4 shrink-0 text-[#7FB2A2] transition-colors group-hover:text-[#A7F3D0]" />
              {!collapsed || isMobile ? (
                <span className="truncate">{item.label}</span>
              ) : null}
            </Link>
          ))}
        </nav>
      );
    }

    return (
      <nav
        aria-label="Viewer and auditor navigation"
        className="flex-1 space-y-1.5 overflow-y-auto overflow-x-hidden px-2.5 py-4"
      >
        {viewerNavItems.map((item) => {
          const isActive =
            item.href === "/dashboard/viewer-auditor"
              ? pathname === item.href
              : pathname === item.href || pathname?.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={isMobile ? () => setMobileOpen(false) : undefined}
              aria-current={isActive ? "page" : undefined}
              title={collapsed && !isMobile ? item.label : undefined}
              className={`group relative flex items-center rounded-xl text-sm font-medium transition-colors duration-150 ${
                collapsed && !isMobile
                  ? "justify-center px-2 py-2.5"
                  : "gap-3 px-3 py-2.5"
              } ${
                isActive
                  ? "text-white"
                  : "text-[#A7CBC0] hover:bg-white/[0.07] hover:text-white"
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId={layoutGroupId}
                  transition={prefersReducedMotion ? { duration: 0 } : V22_SPRING}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl border border-[#34D399]/35 bg-gradient-to-r from-[#10B981]/25 via-[#10B981]/15 to-transparent shadow-[0_0_20px_rgba(52,211,153,0.22)]"
                />
              ) : null}

              <item.icon
                className={`relative z-10 size-4 shrink-0 transition-transform duration-150 ${
                  isActive
                    ? "text-[#6EE7B7]"
                    : "text-[#7FB2A2] group-hover:scale-105 group-hover:text-[#A7F3D0]"
                }`}
              />

              {!collapsed || isMobile ? (
                <span className="relative z-10 truncate transition-transform duration-150 group-hover:translate-x-0.5">
                  {item.label}
                </span>
              ) : (
                <span
                  role="tooltip"
                  className="pointer-events-none fixed left-[88px] z-50 hidden -translate-x-1 whitespace-nowrap rounded-lg border border-white/10 bg-[#0B221E] px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100 lg:inline-block"
                >
                  {item.label}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    );
  };

  const roleLabel = isViewerAuditor ? "Viewer / Auditor" : "Workspace";
  const homeHref = isViewerAuditor ? "/dashboard/viewer-auditor" : "/dashboard";

  return (
    <>
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 76 : 256 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { duration: 0.24, ease: V22_EASE }
        }
        className="hidden h-[calc(100%-1.25rem)] shrink-0 flex-col overflow-hidden rounded-2xl border border-[#173E35] bg-gradient-to-b from-[#0B221E] via-[#0D2923] to-[#081A16] shadow-[0_12px_32px_-12px_rgba(7,22,19,0.55)] lg:my-2.5 lg:ml-2.5 lg:flex"
      >
        <SidebarHeader
          roleLabel={roleLabel}
          homeHref={homeHref}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((prev) => !prev)}
        />
        {!collapsed ? <div className="px-3 pt-3"><OrganizationSelector /></div> : null}
        {renderLinks(false, "sp-viewer-sidebar-active")}
      </motion.aside>

      {/* Mobile floating trigger */}
      <div className="fixed bottom-4 left-4 z-40 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={mobileOpen}
          className="inline-flex items-center gap-2 rounded-full border border-[#173E35] bg-[#0B221E] px-4 py-2.5 text-xs font-semibold text-white shadow-xl transition-transform active:scale-95"
        >
          <Menu className="h-4 w-4 text-[#6EE7B7]" />
          Menu
        </button>
      </div>

      <AnimatePresence>
        {mobileOpen ? (
          <div
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation drawer"
          >
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: V22_EASE }}
              className="fixed inset-0 bg-[#05110E]/60 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={prefersReducedMotion ? false : { x: -288 }}
              animate={{ x: 0 }}
              exit={{ x: -288 }}
              transition={{ duration: 0.24, ease: V22_EASE }}
              className="relative z-10 m-2 flex h-[calc(100%-1rem)] w-72 max-w-[85vw] flex-col overflow-hidden rounded-2xl border border-[#173E35] bg-gradient-to-b from-[#0B221E] via-[#0D2923] to-[#081A16] shadow-2xl"
            >
              <SidebarHeader
                roleLabel={roleLabel}
                homeHref={homeHref}
                onCloseMobile={() => setMobileOpen(false)}
              />
              <div className="px-3 pt-3"><OrganizationSelector /></div>
              {renderLinks(true, "sp-viewer-mobile-sidebar-active")}
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
