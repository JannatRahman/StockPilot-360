"use client";

import type {ComponentType, SVGProps} from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";

import {LayoutSideContentLeft, Bell, Envelope, Gear, House, Magnifier, Person} from "@gravity-ui/icons";
import {Button, Drawer} from "@heroui/react";
import { OrganizationSelector } from "@/components/shared/organization-provider";

export function DashboardSidebar() {
  const pathname = usePathname();
  const isViewerAuditor = pathname?.startsWith("/dashboard/viewer-auditor") ?? false;
  if (
    pathname?.startsWith("/dashboard/super-admin") ||
    pathname?.startsWith("/dashboard/owner") ||
    pathname?.startsWith("/dashboard/admin") ||
    pathname?.startsWith("/dashboard/inventory-manager") ||
    pathname?.startsWith("/dashboard/warehouse-manager") ||
    pathname?.startsWith("/dashboard/procurement-officer")
  ) {
    return null;
  }

  const navItems: {icon: ComponentType<SVGProps<SVGSVGElement>>; label: string}[] = [
    {icon: House, label: "Home"},
    {icon: Magnifier, label: "Search"},
    {icon: Bell, label: "Notifications"},
    {icon: Envelope, label: "Messages"},
    {icon: Person, label: "Profile"},
    {icon: Gear, label: "Settings"},
  ];

  const viewerNavItems = [
    {icon: House, label: "Dashboard", href: "/dashboard/viewer-auditor"},
    {icon: Magnifier, label: "Inventory Overview", href: "/dashboard/viewer-auditor/inventory"},
    {icon: LayoutSideContentLeft, label: "Warehouses", href: "/dashboard/viewer-auditor/warehouses"},
    {icon: Envelope, label: "Procurement Overview", href: "/dashboard/viewer-auditor/procurement"},
    {icon: Bell, label: "Sales Overview", href: "/dashboard/viewer-auditor/sales"},
    {icon: Gear, label: "Financial Reports", href: "/dashboard/viewer-auditor/financial-reports"},
    {icon: Gear, label: "Audit Logs", href: "/dashboard/viewer-auditor/audit-logs"},
    {icon: Magnifier, label: "Reports", href: "/dashboard/viewer-auditor/reports"},
    {icon: Person, label: "My Profile", href: "/dashboard/viewer-auditor/profile"},
  ];

  const navLinks = isViewerAuditor ? (
    <nav aria-label="Viewer and auditor navigation" className="flex flex-col gap-1">
      {viewerNavItems.map((item) => {
        const isActive = item.href === "/dashboard/viewer-auditor"
          ? pathname === item.href
          : pathname === item.href || pathname?.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
              isActive
                ? "bg-[#3C2A21] text-[#FAF8F2] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
                : "text-foreground hover:bg-default"
            }`}
          >
            <item.icon className="size-5 shrink-0" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  ) : (
    <nav className="flex flex-col gap-1">
      {navItems.map((item) => (
        <button
          key={item.label}
          className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-foreground transition-colors hover:bg-default"
          type="button"
        >
          <item.icon className="size-5 text-muted" />
          {item.label}
        </button>
      ))}
    </nav>
  );

  return (
    <>
    <aside className="hidden w-64 shrink-0 border-r  border-default p-4 lg:block ">
      <OrganizationSelector />
      <div className="mb-4" />
      {navLinks}
    </aside>
    <Drawer>
      <Button  className={"lg:hidden"} variant="secondary">
        <LayoutSideContentLeft />
        Dashboard
      </Button>
      <Drawer.Backdrop>
        <Drawer.Content placement="left">
          <Drawer.Dialog>
            <Drawer.CloseTrigger />
            <Drawer.Header>
              <Drawer.Heading>Navigation</Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body>
            <OrganizationSelector />
            <div className="mb-4" />
            {navLinks}
            </Drawer.Body>

          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    </Drawer>
    </>
  );
}
