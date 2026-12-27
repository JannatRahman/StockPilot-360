import type { ReactNode } from "react";
import { InventoryProvider } from "@/components/dashboards/inventory-manager/InventoryContext";
import { InventoryShell } from "@/components/dashboards/inventory-manager/InventoryShell";

export default function InventoryManagerLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <InventoryProvider>
      <InventoryShell>{children}</InventoryShell>
    </InventoryProvider>
  );
}
