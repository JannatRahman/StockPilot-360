"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { AppSidebar } from "@/components/shared/sidebar/app-sidebar";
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
    <div className="flex h-full flex-col overflow-hidden bg-[#E5E5CB]/45 dark:bg-[#1A120B] lg:flex-row">
      <AppSidebar
        role="FINANCE_OFFICER"
        userName={profile.name}
        userEmail={profile.email}
        userInitials={profile.avatarInitials}
        profileHref="/dashboard/finance-officer/profile"
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-20 hidden items-center justify-between border-b border-[#D5CEA3]/70 bg-[#FAF8F2]/95 px-6 py-3 backdrop-blur-xs dark:border-[#4A382C] dark:bg-[#211813]/95 lg:flex">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[#8A735D] dark:text-[#D5CEA3]">
              Finance & Costing
            </span>
            <span className="text-[#D5CEA3] dark:text-[#4A382C]">/</span>
            <span className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              {currentItem?.label ?? "Dashboard"}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1 rounded-lg border border-[#D5CEA3]/70 bg-white p-0.5 dark:border-[#4A382C] dark:bg-[#2B2019]">
              {(["FIFO", "WAC"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setValuationMethod(m)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                    valuationMethod === m
                      ? "bg-[#3C2A21] text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
                      : "text-[#6E5D53] hover:text-[#1A120B] dark:text-[#BDB5AA]"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <Link
              href="/dashboard/finance-officer/profile"
              className="flex items-center gap-2 rounded-lg border border-[#D5CEA3]/70 bg-white px-2.5 py-1.5 font-medium text-[#1A120B] hover:bg-[#EFEBD6] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3C2A21] text-[10px] font-semibold text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]">
                {profile.avatarInitials}
              </span>
              <span>{profile.name}</span>
            </Link>
          </div>
        </header>

        {toastMessage && (
          <div className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] px-4 py-2.5 dark:border-[#4A382C] dark:bg-[#241A14] sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-7xl items-center justify-between rounded-lg border border-[#D5CEA3] bg-[#EFEBD6] px-3.5 py-2 text-xs font-medium text-[#1A120B] dark:border-[#4A382C] dark:bg-[#33261E] dark:text-[#E5E5CB]">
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
