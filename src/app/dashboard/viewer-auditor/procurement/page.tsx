import {ViewerAuditorWorkspace} from "@/components/dashboards/viewer-auditor/ViewerAuditorWorkspace";
import {ViewerAuditorLiveSections} from "@/components/dashboards/viewer-auditor/ViewerAuditorLiveSections";

export default function Page() {
  return <div className="space-y-6"><p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">The legacy procurement table is demo data. Live purchase orders are listed below.</p><ViewerAuditorWorkspace page="procurement" /><ViewerAuditorLiveSections /></div>;
}
