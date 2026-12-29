"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { AppSidebar } from "@/components/shared/sidebar/app-sidebar";
import { DashboardTopBar } from "@/components/shared/dashboard";
import { getNavigationForRole } from "@/config/navigation";
import { useFinance } from "./FinanceContext";

export function FinanceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const navConfig = getNavigationForRole("FINANCE_OFFICER");
  const { valuationMethod, setValuationMethod, profile, toastMessage, dismissToast } =
    useFinance();

  const currentItem = navConfig.items.find((item) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--sp-bg)] lg:flex-row">
      <AppSidebar
        role="FINANCE_OFFICER"
        userName={profile.name}
        userEmail={profile.email}
        userInitials={profile.avatarInitials}
        profileHref="/dashboard/finance-officer/profile"
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <DashboardTopBar
          sectionLabel="Finance & Costing"
          currentLabel={currentItem?.label ?? "Dashboard"}
          navItems={navConfig.items}
          rightSlot={
            <div className="flex items-center gap-1 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-0.5">
              {(["FIFO", "WAC"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setValuationMethod(m)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    valuationMethod === m
                      ? "bg-[#0B221E] text-[#6EE7B7]"
                      : "text-[var(--sp-text-muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          }
          profile={{
            name: profile.name,
            initials: profile.avatarInitials,
            href: "/dashboard/finance-officer/profile",
          }}
        />

        {toastMessage && (
          <div className="border-b border-[var(--sp-border)] bg-[var(--sp-surface)] px-4 py-2.5 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-7xl items-center justify-between rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3.5 py-2 text-xs font-medium text-[var(--foreground)]">
              <span>{toastMessage}</span>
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
