"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { OrganizationSelector } from "@/components/shared/organization-provider";
import {
  IconCalculator,
  IconFileBar,
  IconLayers,
  IconMenu,
  IconMoon,
  IconOverview,
  IconReceipt,
  IconSun,
  IconTrendingUp,
  IconX,
} from "@/components/modules/finance/icons";

type ThemeMode = "light" | "dark";

const THEME_STORAGE_KEY = "stockpilot-finance-theme";
const THEME_EVENT = "stockpilot-finance-theme-change";

function subscribeTheme(callback: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) callback();
  };
  const onCustom = () => callback();
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", onCustom);
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_EVENT, onCustom);
  return () => {
    media.removeEventListener("change", onCustom);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_EVENT, onCustom);
  };
}

function getThemeSnapshot(): ThemeMode {
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === "dark" || saved === "light") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function getServerThemeSnapshot(): ThemeMode {
  return "light";
}

function setStoredTheme(next: ThemeMode): void {
  window.localStorage.setItem(THEME_STORAGE_KEY, next);
  window.dispatchEvent(new Event(THEME_EVENT));
}

const NAV_ITEMS = [
  {
    href: "/dashboard/finance-officer",
    label: "Overview",
    description: "KPIs & snapshot",
    icon: IconOverview,
  },
  {
    href: "/dashboard/finance-officer/cogs",
    label: "COGS Calculator",
    description: "FIFO vs WAC layers",
    icon: IconCalculator,
  },
  {
    href: "/dashboard/finance-officer/valuation",
    label: "Inventory Valuation",
    description: "Product & warehouse",
    icon: IconLayers,
  },
  {
    href: "/dashboard/finance-officer/profitability",
    label: "Profitability",
    description: "Cost, revenue & margin",
    icon: IconTrendingUp,
  },
  {
    href: "/dashboard/finance-officer/supplier-payables",
    label: "Supplier Payables",
    description: "Balances & history",
    icon: IconReceipt,
  },
  {
    href: "/dashboard/finance-officer/reports",
    label: "Financial Reports",
    description: "Filters & CSV export",
    icon: IconFileBar,
  },
] as const;

export function FinanceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  const toggleTheme = () => {
    setStoredTheme(theme === "dark" ? "light" : "dark");
  };

  const isActive = (href: string) =>
    href === "/dashboard/finance-officer"
      ? pathname === href
      : pathname.startsWith(href);

  const currentNav =
    NAV_ITEMS.find((item) => isActive(item.href)) ?? NAV_ITEMS[0];

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav aria-label="Finance Officer navigation" className="space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isActive(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition",
              active
                ? "bg-[#174d3b] text-white shadow-sm dark:bg-[#2f8c6a]"
                : "text-[#42554a] hover:bg-[#edf5ef] hover:text-[#174d3b] dark:text-[#b2c2ba] dark:hover:bg-[#192621] dark:hover:text-[#e8f0ec]",
            )}
          >
            <Icon
              className={cn(
                "size-[18px] shrink-0",
                active
                  ? "text-white"
                  : "text-[#697870] group-hover:text-[#174d3b] dark:text-[#7f948a] dark:group-hover:text-[#5cb88a]",
              )}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium leading-tight">
                {item.label}
              </span>
              <span
                className={cn(
                  "mt-0.5 block truncate text-[11px]",
                  active
                    ? "text-white/75"
                    : "text-[#78867f] dark:text-[#788c83]",
                )}
              >
                {item.description}
              </span>
            </span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div
      className={cn(
        theme === "dark" && "dark",
        "min-h-screen",
      )}
    >
      <div className="min-h-screen bg-[#f7f8f5] text-[#17231f] transition-colors dark:bg-[#0d1512] dark:text-[#e8f0ec]">
        {/* Mobile drawer overlay */}
        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden no-print">
            <button
              type="button"
              aria-label="Close navigation menu"
              className="absolute inset-0 bg-[#0d1512]/45 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-[#e5eae5] bg-white p-5 shadow-xl dark:border-[#24352e] dark:bg-[#141f1b]">
              <div className="flex items-center justify-between border-b border-[#edf0ed] pb-4 dark:border-[#1d2c26]">
                <Link
                  href="/dashboard/finance-officer"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5"
                >
                  <span className="grid size-9 place-items-center rounded-xl bg-[#174d3b] text-sm font-bold text-white dark:bg-[#2f8c6a]">
                    S
                  </span>
                  <span>
                    <span className="block text-sm font-semibold tracking-tight">
                      StockPilot{" "}
                      <span className="text-[#438263] dark:text-[#5cb88a]">360</span>
                    </span>
                    <span className="block text-[11px] text-[#697870] dark:text-[#91a59b]">
                      Finance Officer
                    </span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close menu"
                  className="grid size-8 place-items-center rounded-lg border border-[#e5eae5] text-[#4c5b54] hover:bg-[#f2f5f1] dark:border-[#24352e] dark:text-[#b2c2ba] dark:hover:bg-[#192621]"
                >
                  <IconX className="size-4" />
                </button>
              </div>
              <div className="mt-5 flex-1 overflow-y-auto">
                {renderNavLinks(() => setMobileOpen(false))}
              </div>
              <div className="mt-4 rounded-xl border border-[#e5eae5] bg-[#fbfcfa] p-3 text-xs dark:border-[#24352e] dark:bg-[#192621]">
                <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                  Bengal Agro &amp; Logistics
                </p>
                <p className="mt-0.5 text-[#697870] dark:text-[#91a59b]">
                  Tenant · Currency: BDT (৳)
                </p>
              </div>
            </aside>
          </div>
        ) : null}

        <div className="mx-auto flex min-h-screen max-w-[1600px]">
          {/* Desktop sidebar */}
          <aside className="no-print sticky top-0 hidden h-screen w-68 shrink-0 flex-col border-r border-[#e5eae5] bg-white px-4 py-5 dark:border-[#24352e] dark:bg-[#141f1b] lg:flex">
            <Link
              href="/dashboard/finance-officer"
              className="flex items-center gap-3 px-2 pb-5"
            >
              <span className="grid size-9 place-items-center rounded-xl bg-[#174d3b] text-sm font-bold text-white shadow-sm dark:bg-[#2f8c6a]">
                S
              </span>
              <span>
                <span className="block text-sm font-semibold tracking-tight text-[#17231f] dark:text-[#e8f0ec]">
                  StockPilot{" "}
                  <span className="text-[#438263] dark:text-[#5cb88a]">360</span>
                </span>
                <span className="block text-[11px] font-medium text-[#697870] dark:text-[#91a59b]">
                  Finance Officer Workspace
                </span>
              </span>
            </Link>

            <div className="flex-1 overflow-y-auto pt-1">
              <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#78867f] dark:text-[#788c83]">
                Financial Controls
              </p>
              {renderNavLinks()}
            </div>

            <div className="mt-4 space-y-3 border-t border-[#edf0ed] pt-4 dark:border-[#1d2c26]">
              <div className="rounded-xl border border-[#e5eae5] bg-[#fbfcfa] p-3 text-xs dark:border-[#24352e] dark:bg-[#192621]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                    Bengal Agro Ltd
                  </span>
                  <span className="rounded-full bg-[#edf5ef] px-2 py-0.5 text-[10px] font-semibold text-[#174d3b] dark:bg-[#173329] dark:text-[#72cfa0]">
                    BDT
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#697870] dark:text-[#91a59b]">
                  Multi-warehouse tenant · FY 2026
                </p>
              </div>
              <Link
                href="/"
                className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-[#5a6962] transition hover:bg-[#f2f5f1] hover:text-[#174d3b] dark:text-[#9db0a7] dark:hover:bg-[#192621] dark:hover:text-[#e8f0ec]"
              >
                <span>Back to home</span>
                <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </aside>

          {/* Main content column */}
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#e5eae5] bg-[#f7f8f5]/90 px-4 py-3 backdrop-blur-md dark:border-[#24352e] dark:bg-[#0d1512]/90 sm:px-6 lg:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  aria-label="Open navigation menu"
                  className="grid size-9 shrink-0 place-items-center rounded-xl border border-[#e5eae5] bg-white text-[#17231f] hover:bg-[#f2f5f1] dark:border-[#24352e] dark:bg-[#141f1b] dark:text-[#e8f0ec] dark:hover:bg-[#192621] lg:hidden"
                >
                  <IconMenu className="size-4" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-[#697870] dark:text-[#91a59b]">
                    <span className="hidden sm:inline">Dashboard</span>
                    <span className="hidden sm:inline" aria-hidden="true">
                      /
                    </span>
                    <span className="hidden sm:inline">Finance Officer</span>
                    <span className="hidden sm:inline" aria-hidden="true">
                      /
                    </span>
                    <span className="truncate font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                      {currentNav.label}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <div className="max-w-[38vw] sm:max-w-none">
                  <OrganizationSelector variant="finance" />
                </div>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#e5eae5] bg-white px-3 py-2 text-xs font-medium text-[#34453d] shadow-xs transition hover:border-[#cfd8d0] hover:bg-[#f2f5f1] dark:border-[#24352e] dark:bg-[#141f1b] dark:text-[#d5e2db] dark:hover:bg-[#192621]"
                >
                  {theme === "dark" ? (
                    <>
                      <IconSun className="size-3.5 text-[#f0c064]" />
                      <span className="hidden sm:inline">Light</span>
                    </>
                  ) : (
                    <>
                      <IconMoon className="size-3.5 text-[#174d3b]" />
                      <span className="hidden sm:inline">Dark</span>
                    </>
                  )}
                </button>
                <div className="flex items-center gap-2 rounded-xl border border-[#e5eae5] bg-white py-1.5 pl-1.5 pr-3 dark:border-[#24352e] dark:bg-[#141f1b]">
                  <span className="grid size-7 place-items-center rounded-lg bg-[#edf5ef] text-xs font-semibold text-[#174d3b] dark:bg-[#173329] dark:text-[#72cfa0]">
                    NR
                  </span>
                  <div className="hidden leading-tight sm:block">
                    <p className="text-xs font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                      Nadia Rahman
                    </p>
                    <p className="text-[10px] text-[#697870] dark:text-[#91a59b]">
                      Finance Officer
                    </p>
                  </div>
                </div>
              </div>
            </header>

            <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
              {children}
            </main>

            <footer className="no-print border-t border-[#e5eae5] px-4 py-4 text-xs text-[#697870] dark:border-[#24352e] dark:text-[#788c83] sm:px-6 lg:px-8">
              <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2">
                <span>StockPilot 360 · Finance &amp; Valuation Module</span>
                <span>Sample multi-tenant dataset · Values displayed in BDT (৳)</span>
              </div>
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}
