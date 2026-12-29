"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Menu } from "lucide-react";
import { getNavigationForRole, type PlatformRole } from "@/config/navigation";
import { V22_EASE } from "@/components/shared/dashboard";
import { SidebarHeader } from "./sidebar-header";
import { SidebarNavigation } from "./sidebar-navigation";
import { SidebarFooter } from "./sidebar-footer";
import { OrganizationSelector } from "@/components/shared/organization-provider";

export interface AppSidebarProps {
  role: PlatformRole;
  userName?: string;
  userEmail?: string;
  userInitials?: string;
  profileHref?: string;
}

export function AppSidebar({
  role,
  userName = "Platform Admin",
  userEmail = "admin@stockpilot360.io",
  userInitials = "PA",
  profileHref,
}: AppSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const config = getNavigationForRole(role);
  const resolvedProfileHref = profileHref ?? `${config.homeHref}/profile`;

  return (
    <>
      {/* Desktop floating dark pine-green sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 76 : 256 }}
        transition={
          prefersReducedMotion ? { duration: 0 } : { duration: 0.24, ease: V22_EASE }
        }
        className="hidden h-[calc(100%-1.25rem)] shrink-0 flex-col overflow-hidden rounded-2xl border border-[#173E35] bg-gradient-to-b from-[#0B221E] via-[#0D2923] to-[#081A16] shadow-[0_12px_32px_-12px_rgba(7,22,19,0.55)] lg:my-2.5 lg:ml-2.5 lg:flex"
      >
        <SidebarHeader
          roleLabel={config.roleLabel}
          homeHref={config.homeHref}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((prev) => !prev)}
        />
        {!collapsed ? <div className="px-3 pt-3"><OrganizationSelector /></div> : null}
        <SidebarNavigation
          items={config.items}
          collapsed={collapsed}
          layoutGroupId={`sp-sidebar-${role}`}
        />
        <SidebarFooter
          userName={userName}
          userEmail={userEmail}
          userInitials={userInitials}
          profileHref={resolvedProfileHref}
          collapsed={collapsed}
        />
      </motion.aside>

      {/* Mobile trigger bar */}
      <div className="flex items-center justify-between border-b border-[var(--sp-border)] bg-[var(--sp-surface)] px-4 py-2.5 lg:hidden">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B221E] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#12352E]"
          >
            <Menu className="h-4 w-4 text-[#6EE7B7]" />
            Menu
          </button>
          <span className="text-sm font-semibold tracking-tight text-[var(--foreground)]">
            StockPilot 360
          </span>
        </div>
        <span className="rounded-full bg-[var(--sp-accent-soft)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--sp-primary)]">
          {config.roleLabel}
        </span>
      </div>

      {/* Mobile slide-over drawer */}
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
                roleLabel={config.roleLabel}
                homeHref={config.homeHref}
                onCloseMobile={() => setMobileOpen(false)}
              />
              <div className="px-3 pt-3"><OrganizationSelector /></div>
              <SidebarNavigation
                items={config.items}
                layoutGroupId={`sp-mobile-sidebar-${role}`}
                onNavigate={() => setMobileOpen(false)}
              />
              <SidebarFooter
                userName={userName}
                userEmail={userEmail}
                userInitials={userInitials}
                profileHref={resolvedProfileHref}
                onNavigate={() => setMobileOpen(false)}
              />
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
