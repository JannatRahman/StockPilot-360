import type { ReactNode } from "react";
import { SuperAdminProvider } from "@/components/dashboards/super-admin/SuperAdminContext";
import { SuperAdminShell } from "@/components/dashboards/super-admin/SuperAdminNav";

export default function SuperAdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <SuperAdminProvider>
      <SuperAdminShell>
        <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200" role="status">
          Platform-wide organization, user, billing, analytics, audit, and settings APIs are not available. The Super Admin records and controls in this workspace are demo/session state; changes here do not update backend records.
        </div>
        {children}
      </SuperAdminShell>
    </SuperAdminProvider>
  );
}
