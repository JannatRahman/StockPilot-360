import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuditorShell } from "@/components/dashboards/viewer-auditor/auditor-shell";

export const metadata: Metadata = {
  title: {
    default: "Viewer / Auditor",
    template: "%s | Viewer / Auditor | StockPilot 360",
  },
  description:
    "Strictly read-only compliance workspace, audit trail, expiry/dead stock alerts, and FIFO/WAC valuation reports.",
};

export default function ViewerAuditorLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <AuditorShell>{children}</AuditorShell>;
}
