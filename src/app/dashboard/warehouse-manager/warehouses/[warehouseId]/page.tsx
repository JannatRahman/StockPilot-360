import { WarehouseDetailsView } from "@/components/dashboards/warehouse-manager/WarehouseDetailsView";

export default async function WarehouseDetailsPage({
  params,
}: {
  params: Promise<{ warehouseId: string }>;
}) {
  const { warehouseId } = await params;
  return <WarehouseDetailsView warehouseId={warehouseId} />;
}
