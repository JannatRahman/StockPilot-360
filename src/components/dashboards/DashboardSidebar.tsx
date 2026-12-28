"use client";

import type {ComponentType, SVGProps} from "react";
import {usePathname} from "next/navigation";

import {LayoutSideContentLeft, Bell, Envelope, Gear, House, Magnifier, Person} from "@gravity-ui/icons";
import {Button, Drawer} from "@heroui/react";
import { OrganizationSelector } from "@/components/shared/organization-provider";

export function DashboardSidebar() {
  const pathname = usePathname();
  if (
    pathname?.startsWith("/dashboard/super-admin") ||
    pathname?.startsWith("/dashboard/owner") ||
    pathname?.startsWith("/dashboard/admin") ||
    pathname?.startsWith("/dashboard/inventory-manager") ||
    pathname?.startsWith("/dashboard/warehouse-manager") ||
    pathname?.startsWith("/dashboard/procurement-officer") ||
    pathname?.startsWith("/dashboard/sales-manager") ||
    pathname?.startsWith("/dashboard/finance-officer")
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

  const navLinks = 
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
