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
    <div className="flex items-center justify-between gap-2 border-b border-[#DBE2EF] px-4 py-4">
      <Link
        href={homeHref}
        onClick={onCloseMobile}
        className="flex items-center gap-2.5 min-w-0"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#112D4E] text-white shadow-2xs">
          <ShieldCheck className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight text-[#112D4E]">
            StockPilot 360
          </p>
          <span className="mt-0.5 inline-block rounded-md bg-[#DBE2EF]/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#3F72AF]">
            {roleLabel}
          </span>
        </div>
      </Link>

      {onCloseMobile ? (
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-[#F8FAFD] hover:text-[#112D4E] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
