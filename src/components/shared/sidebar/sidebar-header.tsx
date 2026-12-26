"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, X } from "lucide-react";

interface SidebarHeaderProps {
  roleLabel: string;
  homeHref: string;
  onCloseMobile?: () => void;
}

export function SidebarHeader({
  roleLabel,
  homeHref,
  onCloseMobile,
}: SidebarHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-[#D5CEA3]/70 px-4 py-4 dark:border-[#4A382C]">
      <Link
        href={homeHref}
        onClick={onCloseMobile}
        className="flex min-w-0 items-center gap-2.5"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#3C2A21] text-[#E5E5CB] shadow-xs dark:bg-[#D5CEA3] dark:text-[#1A120B]">
          <ShieldCheck className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight tracking-tight text-[#1A120B] dark:text-[#F8F5ED]">
            StockPilot 360
          </p>
          <span className="mt-0.5 inline-block rounded-md bg-[#E5E5CB] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#3C2A21] dark:bg-[#3C2A21] dark:text-[#D5CEA3]">
            {roleLabel}
          </span>
        </div>
      </Link>

      {onCloseMobile ? (
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-[#6E5D53] hover:bg-[#E5E5CB]/70 hover:text-[#1A120B] dark:text-[#BDB5AA] dark:hover:bg-[#33261E] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
