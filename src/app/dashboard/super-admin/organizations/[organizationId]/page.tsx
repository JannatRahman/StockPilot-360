import { OrganizationDetailsView } from "@/components/dashboards/super-admin/OrganizationDetailsView";

export default async function OrganizationDetailsPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  return <OrganizationDetailsView organizationId={organizationId} />;
}
