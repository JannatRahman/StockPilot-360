"use client";

import React from "react";
import Link from "next/link";

interface SidebarFooterProps {
  userName: string;
  userEmail: string;
  userInitials: string;
  profileHref: string;
  onNavigate?: () => void;
}

export function SidebarFooter({
  userName,
  userEmail,
  userInitials,
  profileHref,
  onNavigate,
}: SidebarFooterProps) {
  return (
    <div className="border-t border-[#D5CEA3]/70 p-3 dark:border-[#4A382C]">
      <Link
        href={profileHref}
        onClick={onNavigate}
        className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-[#E5E5CB]/70 dark:hover:bg-[#33261E]"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#3C2A21] text-xs font-semibold text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]">
          {userInitials}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            {userName}
          </p>
          <p className="truncate text-[11px] text-[#6E5D53] dark:text-[#BDB5AA]">
            {userEmail}
          </p>
        </div>
      </Link>
    </div>
  );
}
