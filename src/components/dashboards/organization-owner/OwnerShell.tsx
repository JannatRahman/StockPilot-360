"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Bell } from "lucide-react";
import { AppSidebar } from "@/components/shared/sidebar/app-sidebar";
import { getNavigationForRole } from "@/config/navigation";
import { useOwner } from "./OwnerContext";

export function OwnerShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { organization, profile, auditLogs } = useOwner();
  const [notifOpen, setNotifOpen] = useState(false);

  const navConfig = getNavigationForRole("ORGANIZATION_OWNER");
  const currentItem = navConfig.items.find((item) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#E5E5CB]/45 dark:bg-[#1A120B] lg:flex-row">
      <AppSidebar
        role="ORGANIZATION_OWNER"
        userName={profile.name}
        userEmail={profile.email}
        userInitials={profile.avatarInitials}
        profileHref="/dashboard/owner/profile"
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-20 hidden items-center justify-between border-b border-[#D5CEA3]/70 bg-[#FAF8F2]/95 px-6 py-3 backdrop-blur-xs dark:border-[#4A382C] dark:bg-[#211813]/95 lg:flex">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[#8A735D] dark:text-[#D5CEA3]">
              {organization.name}
            </span>
            <span className="text-[#D5CEA3] dark:text-[#4A382C]">/</span>
            <span className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              {currentItem?.label ?? "Workspace"}
            </span>
          </div>

          <div className="relative flex items-center gap-3">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Toggle organization notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#D5CEA3]/70 bg-white text-[#1A120B] transition-colors hover:bg-[#EFEBD6] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#E5E5CB]"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#3C2A21] dark:bg-[#D5CEA3]" />
            </button>

            <Link
              href="/dashboard/owner/profile"
              className="flex items-center gap-2 rounded-lg border border-[#D5CEA3]/70 bg-white px-2.5 py-1.5 text-xs font-medium text-[#1A120B] transition-colors hover:bg-[#EFEBD6] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3C2A21] text-[10px] font-semibold text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]">
                {profile.avatarInitials}
              </span>
              <span>{profile.name}</span>
            </Link>

            {notifOpen ? (
              <div className="absolute right-0 top-11 z-40 w-80 rounded-xl border border-[#D5CEA3] bg-[#FAF8F2] p-3 shadow-lg dark:border-[#4A382C] dark:bg-[#241A14]">
                <div className="mb-2 flex items-center justify-between border-b border-[#D5CEA3]/70 pb-2 dark:border-[#4A382C]">
                  <span className="text-xs font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                    Recent Organization Activity
                  </span>
                  <Link
                    href="/dashboard/owner/audit-logs"
                    onClick={() => setNotifOpen(false)}
                    className="text-[11px] font-medium text-[#3C2A21] hover:underline dark:text-[#D5CEA3]"
                  >
                    View all
                  </Link>
                </div>
                <div className="space-y-2">
                  {auditLogs.slice(0, 4).map((log) => (
                    <div
                      key={log.id}
                      className="flex items-start gap-2 rounded-lg p-1.5 text-xs hover:bg-[#EFEBD6]/70 dark:hover:bg-[#33261E]"
                    >
                      <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3C2A21] dark:text-[#D5CEA3]" />
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-[#1A120B] dark:text-[#E5E5CB]">
                          {log.activity}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[#6E5D53] dark:text-[#BDB5AA]">
                          {log.timestamp}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
