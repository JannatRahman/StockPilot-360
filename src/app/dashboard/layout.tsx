import type { ReactNode } from "react";
import { DashboardSidebar } from "@/components/dashboards/DashboardSidebar";

const DashboardLayout = ({ children }: Readonly<{ children: ReactNode }>) => {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-default text-foreground">
      <DashboardSidebar />
      <div className="flex-1">{children}</div>
    </div>
  );
};

export default DashboardLayout;
