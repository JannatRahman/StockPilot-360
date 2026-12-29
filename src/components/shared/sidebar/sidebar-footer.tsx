"use client";

import React from "react";
import Link from "next/link";

interface SidebarFooterProps {
  userName: string;
  userEmail: string;
  userInitials: string;
  profileHref: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}

export function SidebarFooter({
  userName,
  userEmail,
  userInitials,
  profileHref,
  collapsed = false,
  onNavigate,
}: SidebarFooterProps) {
  return (
    <div className="border-t border-white/10 p-2.5">
      <Link
        href={profileHref}
        onClick={onNavigate}
        title={collapsed ? `${userName} (${userEmail})` : undefined}
        className={`flex items-center rounded-xl p-2 transition-colors hover:bg-white/[0.08] ${
          collapsed ? "justify-center" : "gap-3"
        }`}
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#34D399] to-[#059669] text-xs font-semibold text-[#04241B] ring-2 ring-[#34D399]/30">
          {userInitials}
        </div>
        {!collapsed ? (
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">
              {userName}
            </p>
            <p className="truncate text-[11px] text-[#9CC6B8]">{userEmail}</p>
          </div>
        ) : null}
      </Link>
    </div>
  );
}
