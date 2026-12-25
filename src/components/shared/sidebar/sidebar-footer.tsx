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
    <div className="border-t border-[#DBE2EF] p-3">
      <Link
        href={profileHref}
        onClick={onNavigate}
        className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-[#F8FAFD]"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#112D4E] text-xs font-semibold text-white">
          {userInitials}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-[#112D4E]">
            {userName}
          </p>
          <p className="truncate text-[11px] text-slate-500">{userEmail}</p>
        </div>
      </Link>
    </div>
  );
}
