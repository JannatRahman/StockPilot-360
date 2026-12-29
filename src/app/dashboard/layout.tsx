import type { ReactNode } from "react";
import { DashboardSidebar } from "@/components/dashboards/DashboardSidebar";
import { MotionProvider } from "@/components/shared/dashboard";
import { SoundManagerProvider } from "@/components/shared/sound-system";
import { OrganizationProvider } from "@/components/shared/organization-provider";

const DashboardLayout = ({ children }: Readonly<{ children: ReactNode }>) => {
  return (
    <OrganizationProvider>
      <SoundManagerProvider>
        <MotionProvider>
          <div className="flex h-screen w-screen overflow-hidden bg-[var(--sp-bg)] text-[var(--foreground)]">
            <DashboardSidebar />
            <div className="flex-1">{children}</div>
          </div>
        </MotionProvider>
      </SoundManagerProvider>
    </OrganizationProvider>
  );
};

export default DashboardLayout;
