import type { ReactNode } from "react";
import { WarehouseProvider } from "@/components/dashboards/warehouse-manager/WarehouseContext";
import { WarehouseShell } from "@/components/dashboards/warehouse-manager/WarehouseShell";

export default function WarehouseManagerLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <WarehouseProvider>
      <WarehouseShell>{children}</WarehouseShell>
    </WarehouseProvider>
  );
}
