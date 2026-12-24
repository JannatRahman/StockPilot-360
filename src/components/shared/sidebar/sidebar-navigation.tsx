"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SidebarNavItem } from "@/config/navigation";

interface SidebarNavigationProps {
  items: SidebarNavItem[];
  onNavigate?: () => void;
}

export function SidebarNavigation({
  items,
  onNavigate,
}: SidebarNavigationProps) {
  const pathname = usePathname();

  const isItemActive = (item: SidebarNavItem): boolean => {
    if (item.exact) {
      return pathname === item.href;
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  return (
    <nav
      aria-label="Dashboard modules"
      className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = isItemActive(item);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              active
                ? "bg-[#112D4E] text-white shadow-xs"
                : "text-slate-600 hover:bg-[#DBE2EF]/50 hover:text-[#112D4E]"
            }`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 transition-colors ${
                active
                  ? "text-[#8DB7EB]"
                  : "text-slate-400 group-hover:text-[#3F72AF]"
              }`}
            />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
