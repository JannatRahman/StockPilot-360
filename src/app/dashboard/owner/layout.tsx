import type { ReactNode } from "react";
import { OwnerProvider } from "@/components/dashboards/organization-owner/OwnerContext";
import { OwnerShell } from "@/components/dashboards/organization-owner/OwnerShell";

export default function OwnerLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <OwnerProvider>
      <OwnerShell>{children}</OwnerShell>
    </OwnerProvider>
  );
}
