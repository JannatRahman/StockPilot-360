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
            className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 ${
              active
                ? "bg-[#3C2A21] text-[#FAF8F2] shadow-xs dark:bg-[#D5CEA3] dark:text-[#1A120B]"
                : "text-[#5C4B42] hover:bg-[#E5E5CB]/80 hover:text-[#1A120B] dark:text-[#BDB5AA] dark:hover:bg-[#33261E] dark:hover:text-[#F8F5ED]"
            }`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 transition-colors ${
                active
                  ? "text-[#D5CEA3] dark:text-[#3C2A21]"
                  : "text-[#8A735D] group-hover:text-[#3C2A21] dark:text-[#8C7B6E] dark:group-hover:text-[#D5CEA3]"
              }`}
            />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
