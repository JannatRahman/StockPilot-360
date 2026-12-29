"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { AppSidebar } from "@/components/shared/sidebar/app-sidebar";
import { DashboardTopBar } from "@/components/shared/dashboard";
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
    <div className="flex h-full flex-col overflow-hidden bg-[var(--sp-bg)] lg:flex-row">
      <AppSidebar
        role="INVENTORY_MANAGER"
        userName="Sophia Patel"
        userEmail="spatel@apexsupply.io"
        userInitials="SP"
        profileHref="/dashboard/inventory-manager"
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <DashboardTopBar
          sectionLabel="Inventory Management"
          currentLabel={currentItem?.label ?? "Dashboard"}
          navItems={navConfig.items}
          rightSlot={
            <span className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--sp-text-muted)]">
              Costing:{" "}
              <strong className="text-[var(--foreground)]">{costingMethod}</strong>
            </span>
          }
          profile={{
            name: "Sophia Patel",
            initials: "SP",
          }}
        />

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
