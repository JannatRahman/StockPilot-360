"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Activity, Bell, Search } from "lucide-react";
import type { SidebarNavItem } from "@/config/navigation";
import { V22_EASE } from "./DashboardPrimitives";

export interface TopBarNotificationItem {
  id: string;
  title: string;
  timestamp: string;
  unread?: boolean;
}

export interface DashboardTopBarProps {
  sectionLabel: string;
  currentLabel: string;
  navItems?: SidebarNavItem[];
  searchPlaceholder?: string;
  notifications?: {
    title?: string;
    unreadCount?: number;
    viewAllHref?: string;
    items: TopBarNotificationItem[];
  };
  profile?: {
    name: string;
    initials: string;
    href?: string;
  };
  rightSlot?: React.ReactNode;
}

export function DashboardTopBar({
  sectionLabel,
  currentLabel,
  navItems,
  searchPlaceholder = "Jump to module...",
  notifications,
  profile,
  rightSlot,
}: DashboardTopBarProps) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const [searchTerm, setSearchTerm] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const filteredNavItems = useMemo(() => {
    if (!navItems || navItems.length === 0) return [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return navItems.slice(0, 6);
    return navItems.filter((item) => item.label.toLowerCase().includes(q)).slice(0, 6);
  }, [navItems, searchTerm]);

  const handleSearchNavigate = (href: string) => {
    setSearchTerm("");
    setSearchFocused(false);
    router.push(href);
  };

  return (
    <header className="sticky top-0 z-20 hidden items-center justify-between gap-4 border-b border-[var(--sp-border)] bg-[var(--sp-surface)]/95 px-6 py-3 backdrop-blur-md lg:flex">
      <div className="flex min-w-0 items-center gap-2 text-xs">
        <span className="truncate font-semibold text-[var(--sp-primary)]">
          {sectionLabel}
        </span>
        <span className="text-[var(--sp-border)]">/</span>
        <span className="truncate font-semibold text-[var(--foreground)]">
          {currentLabel}
        </span>
      </div>

      <div className="relative flex items-center gap-3">
        {navItems && navItems.length > 0 ? (
          <div className="relative w-56 xl:w-64">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sp-text-muted)]"
            />
            <input
              type="search"
              value={searchTerm}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && filteredNavItems[0]) {
                  e.preventDefault();
                  handleSearchNavigate(filteredNavItems[0].href);
                }
              }}
              aria-label={searchPlaceholder}
              placeholder={searchPlaceholder}
              className="h-9 w-full rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] pl-8 pr-3 text-xs text-[var(--foreground)] placeholder:text-[var(--sp-text-muted)] outline-none transition-colors focus:border-[var(--sp-primary)] focus:bg-[var(--sp-surface)]"
            />

            <AnimatePresence>
              {searchFocused && filteredNavItems.length > 0 ? (
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: V22_EASE }}
                  className="absolute left-0 right-0 top-11 z-40 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-1.5 shadow-lg"
                >
                  {filteredNavItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.href}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleSearchNavigate(item.href);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--sp-accent-soft)] hover:text-[var(--sp-primary)]"
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--sp-text-muted)]" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        ) : null}

        {rightSlot}

        {notifications ? (
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Toggle notifications"
              aria-expanded={notifOpen}
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] text-[var(--foreground)] transition-colors hover:bg-[var(--sp-surface-muted)]"
            >
              <Bell className="h-4 w-4" />
              {(notifications.unreadCount ?? notifications.items.length) > 0 ? (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[var(--sp-accent)]" />
              ) : null}
            </button>

            <AnimatePresence>
              {notifOpen ? (
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.18, ease: V22_EASE }}
                  className="absolute right-0 top-11 z-40 w-80 rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-3.5 shadow-xl"
                >
                  <div className="mb-2.5 flex items-center justify-between border-b border-[var(--sp-border)] pb-2">
                    <span className="text-xs font-semibold text-[var(--foreground)]">
                      {notifications.title ?? "Recent Activity"}
                    </span>
                    {notifications.viewAllHref ? (
                      <Link
                        href={notifications.viewAllHref}
                        onClick={() => setNotifOpen(false)}
                        className="text-[11px] font-semibold text-[var(--sp-primary)] hover:underline"
                      >
                        View all
                      </Link>
                    ) : null}
                  </div>
                  <div className="space-y-1.5">
                    {notifications.items.length === 0 ? (
                      <p className="py-3 text-center text-xs text-[var(--sp-text-muted)]">
                        No recent notifications.
                      </p>
                    ) : (
                      notifications.items.slice(0, 4).map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start gap-2.5 rounded-xl p-2 text-xs transition-colors hover:bg-[var(--sp-surface-muted)]"
                        >
                          <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sp-primary)]" />
                          <div className="min-w-0">
                            <p className="line-clamp-2 text-[var(--foreground)]">
                              {item.title}
                            </p>
                            <p className="mt-0.5 text-[10px] text-[var(--sp-text-muted)]">
                              {item.timestamp}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        ) : null}

        {profile ? (
          profile.href ? (
            <Link
              href={profile.href}
              className="flex items-center gap-2 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--sp-surface-muted)]"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0B221E] text-[10px] font-semibold text-[#6EE7B7]">
                {profile.initials}
              </span>
              <span>{profile.name}</span>
            </Link>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)]">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0B221E] text-[10px] font-semibold text-[#6EE7B7]">
                {profile.initials}
              </span>
              <span>{profile.name}</span>
            </div>
          )
        ) : null}
      </div>
    </header>
  );
}
