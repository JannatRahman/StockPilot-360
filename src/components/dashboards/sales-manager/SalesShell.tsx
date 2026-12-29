"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { AppSidebar } from "@/components/shared/sidebar/app-sidebar";
import { DashboardTopBar } from "@/components/shared/dashboard";
import { getNavigationForRole } from "@/config/navigation";
import { useSales } from "./SalesContext";

export function SalesShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const navConfig = getNavigationForRole("SALES_MANAGER");
  const { toast, dismissToast, profile, orders, reservations } = useSales();

  const currentItem = navConfig.items.find((item) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  const openOrdersCount = orders.filter(
    (o) => o.status !== "Dispatched" && o.status !== "Cancelled"
  ).length;
  const activeReservationsCount = reservations.filter(
    (r) => r.status === "Active"
  ).length;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--sp-bg)] lg:flex-row">
      <AppSidebar
        role="SALES_MANAGER"
        userName={profile.name}
        userEmail={profile.email}
        userInitials={profile.avatarInitials}
        profileHref="/dashboard/sales-manager/profile"
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <DashboardTopBar
          sectionLabel="Sales Operations"
          currentLabel={currentItem?.label ?? "Dashboard"}
          navItems={navConfig.items}
          rightSlot={
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] px-2.5 py-1.5 font-medium text-[var(--sp-text-muted)]">
                Open Orders:{" "}
                <strong className="text-[var(--foreground)]">
                  {openOrdersCount}
                </strong>
              </span>
              <span className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] px-2.5 py-1.5 font-medium text-[var(--sp-text-muted)]">
                Active Reservations:{" "}
                <strong className="text-[var(--foreground)]">
                  {activeReservationsCount}
                </strong>
              </span>
            </div>
          }
          profile={{
            name: profile.name,
            initials: profile.avatarInitials,
            href: "/dashboard/sales-manager/profile",
          }}
        />

        {toast && (
          <div className="border-b border-[var(--sp-border)] bg-[var(--sp-surface)] px-4 py-2.5 sm:px-6 lg:px-8">
            <div
              className={`mx-auto flex max-w-7xl items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-medium ${
                toast.tone === "warning"
                  ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200"
                  : toast.tone === "info"
                    ? "border-[var(--sp-border)] bg-[var(--sp-surface-muted)] text-[var(--foreground)]"
                    : "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200"
              }`}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={dismissToast}
                className="ml-3 rounded p-0.5 hover:bg-black/5"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
