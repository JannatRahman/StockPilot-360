import type { ReactNode } from "react";
import { DashboardSidebar } from "@/components/dashboards/DashboardSidebar";
import { OrganizationProvider } from "@/components/shared/organization-provider";

const DashboardLayout = ({ children }: Readonly<{ children: ReactNode }>) => {
  return (
    <OrganizationProvider>
      <div className="flex h-screen w-screen overflow-hidden bg-default text-foreground">
        <DashboardSidebar />
        <div className="flex-1">{children}</div>
      </div>
    </OrganizationProvider>
  );
};

export default DashboardLayout;
