import { PlanDetailsView } from "@/components/dashboards/super-admin/PlanDetailsView";

export default async function PlanDetailsPage({
  params,
}: {
  params: Promise<{ planId: string }>;
}) {
  const { planId } = await params;
  return <PlanDetailsView planId={planId} />;
}
