import { UserDetailsView } from "@/components/dashboards/super-admin/UserDetailsView";

export default async function UserDetailsPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  return <UserDetailsView userId={userId} />;
}
