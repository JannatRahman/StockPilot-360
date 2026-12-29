"use client";

import React from "react";
import Link from "next/link";
import { PanelLeftClose, PanelLeftOpen, X } from "lucide-react";

interface SidebarHeaderProps {
  roleLabel: string;
  homeHref: string;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onCloseMobile?: () => void;
}

export function SidebarHeader({
  roleLabel,
  homeHref,
  collapsed = false,
  onToggleCollapse,
  onCloseMobile,
}: SidebarHeaderProps) {
  return (
    <div
      className={`flex items-center border-b border-white/10 px-3.5 py-4 ${
        collapsed ? "flex-col gap-3" : "justify-between gap-2"
      }`}
    >
      <Link
        href={homeHref}
        onClick={onCloseMobile}
        title={collapsed ? `StockPilot 360 — ${roleLabel}` : undefined}
        className="flex min-w-0 items-center gap-2.5"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#34D399] to-[#10B981] text-[#052E24] shadow-[0_0_16px_rgba(52,211,153,0.35)]">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4 w-4 fill-none stroke-current"
            strokeWidth={2.5}
            strokeLinecap="round"
          >
            <path d="M9 5L5 19" />
            <path d="M16 5L12 19" />
            <circle cx="18.5" cy="6.5" r="1.5" className="fill-current stroke-none" />
          </svg>
        </div>

        {!collapsed ? (
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight tracking-tight text-white">
              StockPilot 360
            </p>
            <span className="mt-0.5 inline-block rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6EE7B7]">
              {roleLabel}
            </span>
          </div>
        ) : null}
      </Link>

      {onToggleCollapse ? (
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden rounded-lg p-1.5 text-[#9CC6B8] transition-colors hover:bg-white/10 hover:text-white lg:inline-flex"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      ) : null}

      {onCloseMobile ? (
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-[#9CC6B8] transition-colors hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
