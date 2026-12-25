"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { AppSidebar } from "@/components/shared/sidebar/app-sidebar";
import { getNavigationForRole } from "@/config/navigation";

export function WarehouseShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const navConfig = getNavigationForRole("WAREHOUSE_MANAGER");
  const currentItem = navConfig.items.find((item) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#F8FAFD] lg:flex-row">
      <AppSidebar
        role="WAREHOUSE_MANAGER"
        userName="Devon Brooks"
        userEmail="dbrooks@apexsupply.io"
        userInitials="DB"
        profileHref="/dashboard/warehouse-manager"
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-20 hidden items-center justify-between border-b border-[#DBE2EF] bg-white/95 px-6 py-3 backdrop-blur-xs lg:flex">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[#3F72AF]">
              Warehouse Operations
            </span>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-[#112D4E]">
              {currentItem?.label ?? "Dashboard"}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-2.5 py-1 font-medium text-slate-600">
              Assigned Hubs: <strong className="text-[#112D4E]">4</strong>
            </span>
            <div className="flex items-center gap-2 rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-2.5 py-1.5 font-medium text-[#112D4E]">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#112D4E] text-[10px] font-semibold text-white">
                DB
              </span>
              <span>Devon Brooks</span>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
