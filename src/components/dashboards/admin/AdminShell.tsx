"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PageTransition } from "@/components/shared/dashboard";
import { DashboardTopBar } from "@/components/shared/dashboard";
import { getNavigationForRole } from "@/config/navigation";
import { useAdmin } from "./AdminContext";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { orgName, profile, notifications, unreadCount } = useAdmin();

  const navConfig = getNavigationForRole("ORGANIZATION_ADMIN");
  const currentItem = navConfig.items.find((item) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  return (
    <div className="flex min-h-full flex-col bg-[var(--sp-bg)] text-[var(--foreground)] lg:min-h-screen lg:flex-row">
      <aside
        aria-label="Organization Admin navigation"
        className="z-30 shrink-0 px-3 pt-3 lg:sticky lg:top-4 lg:h-[calc(100vh-2rem)] lg:w-[272px] lg:py-0"
      >
        <div className="rounded-3xl bg-gradient-to-br from-[#0B221E] via-[#0F2F28] to-[#154438] p-4 text-white shadow-xl shadow-[#0B221E]/15 lg:flex lg:h-full lg:flex-col lg:p-5">
          <Link
            href="/dashboard/admin"
            className="flex items-center gap-3 rounded-2xl px-1 py-1.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-400/15 text-sm font-bold tracking-tight text-emerald-200 ring-1 ring-emerald-200/20">
              SP
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold tracking-tight">
                StockPilot 360
              </span>
              <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-[0.16em] text-emerald-100/65">
                Admin workspace
              </span>
            </span>
          </Link>

          <nav
            aria-label="Admin pages"
            className="mt-4 flex gap-1.5 overflow-x-auto pb-1 lg:mt-8 lg:flex-1 lg:flex-col lg:overflow-visible lg:pb-0"
          >
            {navConfig.items.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`group relative inline-flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium transition-colors duration-200 motion-reduce:transition-none lg:w-full ${
                    active
                      ? "bg-emerald-400/15 text-white ring-1 ring-inset ring-emerald-300/20"
                      : "text-emerald-50/70 hover:bg-white/[0.07] hover:text-white"
                  }`}
                >
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-emerald-300"
                    />
                  ) : null}
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active
                        ? "text-emerald-300"
                        : "text-emerald-100/55 group-hover:text-emerald-200"
                    }`}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 hidden border-t border-white/10 pt-4 lg:block">
            <Link
              href="/dashboard/admin/profile"
              className="flex min-w-0 items-center gap-3 rounded-xl p-2 transition-colors hover:bg-white/[0.07] motion-reduce:transition-none"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-300/15 text-xs font-semibold text-emerald-100 ring-1 ring-emerald-200/15">
                {profile.avatarInitials}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-white">
                  {profile.name}
                </span>
                <span className="mt-0.5 block truncate text-[10px] text-emerald-100/60">
                  Organization Admin
                </span>
              </span>
            </Link>
          </div>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 px-5 pb-3 pt-4 lg:hidden">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-[var(--sp-text-muted)]">
              {orgName}
            </p>
            <h1 className="truncate text-base font-semibold text-[var(--foreground)]">
              {currentItem?.label ?? "Administration"}
            </h1>
          </div>
          <Link
            href="/dashboard/admin/profile"
            aria-label={`Open profile for ${profile.name}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0B221E] text-xs font-semibold text-emerald-200 ring-2 ring-emerald-200/30"
          >
            {profile.avatarInitials}
          </Link>
        </header>

        <DashboardTopBar
          sectionLabel={orgName}
          currentLabel={currentItem?.label ?? "Administration"}
          navItems={navConfig.items}
          notifications={{
            title: `Notifications (${unreadCount} unread)`,
            unreadCount,
            viewAllHref: "/dashboard/admin/notifications",
            items: notifications.slice(0, 4).map((item) => ({
              id: item.id,
              title: item.title,
              timestamp: item.description,
            })),
          }}
          profile={{
            name: profile.name,
            initials: profile.avatarInitials,
            href: "/dashboard/admin/profile",
          }}
        />

        <main className="min-h-0 flex-1 px-4 pb-8 pt-3 sm:px-6 lg:overflow-y-auto lg:px-8 lg:pt-6">
          <div className="mx-auto max-w-7xl">
            <PageTransition>{children}</PageTransition>
          </div>
        </main>
      </div>
    </div>
  );
}
