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
    <div className="flex h-full flex-col overflow-hidden bg-[#F8FAFD] lg:flex-row">
      <AppSidebar
        role="ORGANIZATION_OWNER"
        userName={profile.name}
        userEmail={profile.email}
        userInitials={profile.avatarInitials}
        profileHref="/dashboard/owner/profile"
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-20 hidden items-center justify-between border-b border-[#DBE2EF] bg-white/95 px-6 py-3 backdrop-blur-xs lg:flex">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[#3F72AF]">
              {organization.name}
            </span>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-[#112D4E]">
              {currentItem?.label ?? "Workspace"}
            </span>
          </div>

          <div className="relative flex items-center gap-3">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Toggle organization notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] text-[#112D4E] transition-colors hover:bg-[#DBE2EF]/50"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#3F72AF]" />
            </button>

            <Link
              href="/dashboard/owner/profile"
              className="flex items-center gap-2 rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-2.5 py-1.5 text-xs font-medium text-[#112D4E] transition-colors hover:bg-[#DBE2EF]/40"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#112D4E] text-[10px] font-semibold text-white">
                {profile.avatarInitials}
              </span>
              <span>{profile.name}</span>
            </Link>

            {notifOpen ? (
              <div className="absolute right-0 top-11 z-40 w-80 rounded-xl border border-[#DBE2EF] bg-white p-3 shadow-lg">
                <div className="mb-2 flex items-center justify-between border-b border-[#DBE2EF] pb-2">
                  <span className="text-xs font-semibold text-[#112D4E]">
                    Recent Organization Activity
                  </span>
                  <Link
                    href="/dashboard/owner/audit-logs"
                    onClick={() => setNotifOpen(false)}
                    className="text-[11px] font-medium text-[#3F72AF] hover:underline"
                  >
                    View all
                  </Link>
                </div>
                <div className="space-y-2">
                  {auditLogs.slice(0, 4).map((log) => (
                    <div
                      key={log.id}
                      className="flex items-start gap-2 rounded-lg p-1.5 text-xs hover:bg-[#F8FAFD]"
                    >
                      <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3F72AF]" />
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-slate-700">
                          {log.activity}
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-400">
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
