"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { AppSidebar } from "@/components/shared/sidebar/app-sidebar";
import { getNavigationForRole } from "@/config/navigation";
import { useProcurement } from "./ProcurementContext";

export function ProcurementShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const navConfig = getNavigationForRole("PROCUREMENT_OFFICER");
  const { toast, dismissToast, suppliers, purchaseOrders } = useProcurement();

  const currentItem = navConfig.items.find((item) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  const activeSuppliersCount = suppliers.filter((s) => s.status === "Active").length;
  const openPoCount = purchaseOrders.filter(
    (po) =>
      po.status === "Sent to Supplier" ||
      po.status === "Partially Received" ||
      po.status === "Approved"
  ).length;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#F8FAFD] lg:flex-row">
      <AppSidebar
        role="PROCUREMENT_OFFICER"
        userName="Nadia Patel"
        userEmail="npatel@apexsupply.io"
        userInitials="NP"
        profileHref="/dashboard/procurement-officer"
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-20 hidden items-center justify-between border-b border-[#DBE2EF] bg-white/95 px-6 py-3 backdrop-blur-xs lg:flex">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[#3F72AF]">
              Procurement Operations
            </span>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-[#112D4E]">
              {currentItem?.label ?? "Dashboard"}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-2.5 py-1 font-medium text-slate-600">
              Active Suppliers: <strong className="text-[#112D4E]">{activeSuppliersCount}</strong>
            </span>
            <span className="rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-2.5 py-1 font-medium text-slate-600">
              Open POs: <strong className="text-[#112D4E]">{openPoCount}</strong>
            </span>
            <div className="flex items-center gap-2 rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-2.5 py-1.5 font-medium text-[#112D4E]">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#112D4E] text-[10px] font-semibold text-white">
                NP
              </span>
              <span>Nadia Patel</span>
            </div>
          </div>
        </header>

        {toast && (
          <div className="border-b border-[#DBE2EF] bg-white px-4 py-2.5 sm:px-6 lg:px-8">
            <div
              className={`mx-auto flex max-w-7xl items-center justify-between rounded-lg border px-3.5 py-2 text-xs font-medium ${
                toast.tone === "warning"
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : toast.tone === "info"
                    ? "border-[#DBE2EF] bg-[#F8FAFD] text-[#112D4E]"
                    : "border-emerald-200 bg-emerald-50 text-emerald-900"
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
