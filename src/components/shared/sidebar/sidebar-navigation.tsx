"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import type { SidebarNavItem } from "@/config/navigation";
import { V22_SPRING } from "@/components/shared/dashboard";

interface SidebarNavigationProps {
  items: SidebarNavItem[];
  collapsed?: boolean;
  layoutGroupId?: string;
  onNavigate?: () => void;
}

export function SidebarNavigation({
  items,
  collapsed = false,
  layoutGroupId = "sp-sidebar-active",
  onNavigate,
}: SidebarNavigationProps) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();

  const isItemActive = (item: SidebarNavItem): boolean => {
    if (item.exact) {
      return pathname === item.href;
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  return (
    <nav
      aria-label="Dashboard modules"
      className="flex-1 space-y-1.5 overflow-y-auto overflow-x-hidden px-2.5 py-4"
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
            title={collapsed ? item.label : undefined}
            className={`group relative flex items-center rounded-xl text-sm font-medium transition-colors duration-150 ${
              collapsed ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2.5"
            } ${
              active
                ? "text-white"
                : "text-[#A7CBC0] hover:bg-white/[0.07] hover:text-white"
            }`}
          >
            {active ? (
              <motion.span
                layoutId={layoutGroupId}
                transition={prefersReducedMotion ? { duration: 0 } : V22_SPRING}
                aria-hidden="true"
                className="absolute inset-0 rounded-xl border border-[#34D399]/35 bg-gradient-to-r from-[#10B981]/25 via-[#10B981]/15 to-transparent shadow-[0_0_20px_rgba(52,211,153,0.22)]"
              />
            ) : null}

            <Icon
              className={`relative z-10 h-4 w-4 shrink-0 transition-transform duration-150 ${
                active
                  ? "text-[#6EE7B7]"
                  : "text-[#7FB2A2] group-hover:scale-105 group-hover:text-[#A7F3D0]"
              }`}
            />

            {!collapsed ? (
              <span className="relative z-10 truncate transition-transform duration-150 group-hover:translate-x-0.5">
                {item.label}
              </span>
            ) : (
              <span
                role="tooltip"
                className="pointer-events-none fixed left-[88px] z-50 hidden -translate-x-1 whitespace-nowrap rounded-lg border border-white/10 bg-[#0B221E] px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100 lg:inline-block"
              >
                {item.label}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
