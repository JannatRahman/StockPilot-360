import type {ReactNode} from "react";
import {ViewerAuditorProvider} from "@/components/dashboards/viewer-auditor/ViewerAuditorContext";

export default function ViewerAuditorLayout({children}: Readonly<{children: ReactNode}>) {
  return <ViewerAuditorProvider>{children}</ViewerAuditorProvider>;
}
