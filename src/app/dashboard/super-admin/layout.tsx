import type { ReactNode } from "react";
import { SuperAdminProvider } from "@/components/dashboards/super-admin/SuperAdminContext";
import { SuperAdminShell } from "@/components/dashboards/super-admin/SuperAdminNav";

export default function SuperAdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <SuperAdminProvider>
      <SuperAdminShell>{children}</SuperAdminShell>
    </SuperAdminProvider>
  );
}
