"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { AppSidebar } from "@/components/shared/sidebar/app-sidebar";
import { DashboardTopBar } from "@/components/shared/dashboard";
import { getNavigationForRole } from "@/config/navigation";
import { useOwner } from "./OwnerContext";

export function OwnerShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { organization, profile, auditLogs } = useOwner();

  const navConfig = getNavigationForRole("ORGANIZATION_OWNER");
  const currentItem = navConfig.items.find((item) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--sp-bg)] lg:flex-row">
      <AppSidebar
        role="ORGANIZATION_OWNER"
        userName={profile.name}
        userEmail={profile.email}
        userInitials={profile.avatarInitials}
        profileHref="/dashboard/owner/profile"
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <DashboardTopBar
          sectionLabel={organization.name}
          currentLabel={currentItem?.label ?? "Workspace"}
          navItems={navConfig.items}
          notifications={{
            title: "Recent Organization Activity",
            viewAllHref: "/dashboard/owner/audit-logs",
            items: auditLogs.slice(0, 4).map((log) => ({
              id: log.id,
              title: log.activity,
              timestamp: log.timestamp,
            })),
          }}
          profile={{
            name: profile.name,
            initials: profile.avatarInitials,
            href: "/dashboard/owner/profile",
          }}
        />

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
