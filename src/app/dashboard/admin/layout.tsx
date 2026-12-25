import type { ReactNode } from "react";
import { AdminProvider } from "@/components/dashboards/admin/AdminContext";
import { AdminShell } from "@/components/dashboards/admin/AdminShell";

export default function AdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <AdminProvider>
      <AdminShell>{children}</AdminShell>
    </AdminProvider>
  );
}
