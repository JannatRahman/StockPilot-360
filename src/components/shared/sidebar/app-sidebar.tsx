"use client";

import React, { useState } from "react";
import { Menu } from "lucide-react";
import { getNavigationForRole, type PlatformRole } from "@/config/navigation";
import { SidebarHeader } from "./sidebar-header";
import { SidebarNavigation } from "./sidebar-navigation";
import { SidebarFooter } from "./sidebar-footer";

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
  const config = getNavigationForRole(role);
  const resolvedProfileHref =
    profileHref ?? `${config.homeHref}/profile`;

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden h-full w-64 shrink-0 flex-col border-r border-[#DBE2EF] bg-white lg:flex">
        <SidebarHeader roleLabel={config.roleLabel} homeHref={config.homeHref} />
        <SidebarNavigation items={config.items} />
        <SidebarFooter
          userName={userName}
          userEmail={userEmail}
          userInitials={userInitials}
          profileHref={resolvedProfileHref}
        />
      </aside>

      {/* Mobile trigger button */}
      <div className="flex items-center border-b border-[#DBE2EF] bg-white px-4 py-2.5 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          className="inline-flex items-center gap-2 rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-1.5 text-xs font-medium text-[#112D4E] hover:bg-[#DBE2EF]/50"
        >
          <Menu className="h-4 w-4" />
          Menu
        </button>
        <span className="ml-3 text-sm font-semibold text-[#112D4E]">
          StockPilot 360
        </span>
      </div>

      {/* Mobile slide-over drawer */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation drawer"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-[#DBE2EF] bg-white shadow-xl">
            <SidebarHeader
              roleLabel={config.roleLabel}
              homeHref={config.homeHref}
              onCloseMobile={() => setMobileOpen(false)}
            />
            <SidebarNavigation
              items={config.items}
              onNavigate={() => setMobileOpen(false)}
            />
            <SidebarFooter
              userName={userName}
              userEmail={userEmail}
              userInitials={userInitials}
              profileHref={resolvedProfileHref}
              onNavigate={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      ) : null}
    </>
  );
}
