import type { ReactNode } from "react";
import { InventoryProvider } from "@/components/dashboards/inventory-manager/InventoryContext";
import { InventoryLiveProvider } from "@/components/dashboards/inventory-manager/InventoryLiveContext";
import { InventoryShell } from "@/components/dashboards/inventory-manager/InventoryShell";

export default function InventoryManagerLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <InventoryProvider>
      <InventoryLiveProvider>
        <InventoryShell>{children}</InventoryShell>
      </InventoryLiveProvider>
    </InventoryProvider>
  );
}
