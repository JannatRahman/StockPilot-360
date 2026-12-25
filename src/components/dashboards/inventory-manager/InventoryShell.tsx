"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { AppSidebar } from "@/components/shared/sidebar/app-sidebar";
import { getNavigationForRole } from "@/config/navigation";
import { useInventory } from "./InventoryContext";

export function InventoryShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { costingMethod } = useInventory();

  const navConfig = getNavigationForRole("INVENTORY_MANAGER");
  const currentItem = navConfig.items.find((item) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#E5E5CB]/45 dark:bg-[#1A120B] lg:flex-row">
      <AppSidebar
        role="INVENTORY_MANAGER"
        userName="Sophia Patel"
        userEmail="spatel@apexsupply.io"
        userInitials="SP"
        profileHref="/dashboard/inventory-manager"
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-20 hidden items-center justify-between border-b border-[#D5CEA3]/70 bg-[#FAF8F2]/95 px-6 py-3 backdrop-blur-xs dark:border-[#4A382C] dark:bg-[#211813]/95 lg:flex">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[#8A735D] dark:text-[#D5CEA3]">
              Inventory Management
            </span>
            <span className="text-[#D5CEA3] dark:text-[#4A382C]">/</span>
            <span className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              {currentItem?.label ?? "Dashboard"}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="rounded-lg border border-[#D5CEA3]/70 bg-white px-2.5 py-1 font-medium text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#BDB5AA]">
              Costing: <strong className="text-[#1A120B] dark:text-[#F8F5ED]">{costingMethod}</strong>
            </span>
            <div className="flex items-center gap-2 rounded-lg border border-[#D5CEA3]/70 bg-white px-2.5 py-1.5 font-medium text-[#1A120B] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3C2A21] text-[10px] font-semibold text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]">
                SP
              </span>
              <span>Sophia Patel</span>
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
