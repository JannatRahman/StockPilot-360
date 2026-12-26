import type { ReactNode } from "react";
import { SalesProvider } from "@/components/dashboards/sales-manager/SalesContext";
import { SalesShell } from "@/components/dashboards/sales-manager/SalesShell";

export default function SalesManagerLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <SalesProvider>
      <SalesShell>{children}</SalesShell>
    </SalesProvider>
  );
}
