import type { ReactNode } from "react";
import { ProcurementProvider } from "@/components/dashboards/procurement-officer/ProcurementContext";
import { ProcurementShell } from "@/components/dashboards/procurement-officer/ProcurementShell";

export default function ProcurementOfficerLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <ProcurementProvider>
      <ProcurementShell>{children}</ProcurementShell>
    </ProcurementProvider>
  );
}
