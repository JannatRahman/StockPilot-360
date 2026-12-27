"use client";

import React from "react";
import { Boxes, Layers, MoveHorizontal, Warehouse } from "lucide-react";
import { KpiCard } from "@/components/dashboards/super-admin/ui";
import {
  LiveDataStatusStrip,
  useLiveApiQuery,
} from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

interface PaginatedCountResponse {
  total: number;
}

export function InventoryLivePanel() {
  const org = useOrganization();
  const q = org.organizationId
    ? `organizationId=${encodeURIComponent(org.organizationId)}&page=1&pageSize=1`
    : null;

  const inventory = useLiveApiQuery<PaginatedCountResponse>(
    q ? `/api/v1/inventory?${q}` : null,
  );
  const layers = useLiveApiQuery<PaginatedCountResponse>(
    q ? `/api/v1/inventory-costing/layers?${q}&openOnly=true` : null,
  );
  const movements = useLiveApiQuery<PaginatedCountResponse>(
    q ? `/api/v1/stock-movements?${q}` : null,
  );
  const warehouses = useLiveApiQuery<PaginatedCountResponse>(
    q ? `/api/v1/warehouses?${q}` : null,
  );

  const loading =
    org.loading ||
    inventory.loading ||
    layers.loading ||
    movements.loading ||
    warehouses.loading;
  const error =
    org.error ||
    inventory.error ||
    layers.error ||
    movements.error ||
    warehouses.error;
  const totalRecords =
    (inventory.data?.total ?? 0) +
    (layers.data?.total ?? 0) +
    (movements.data?.total ?? 0) +
    (warehouses.data?.total ?? 0);

  return (
    <section className="space-y-3">
      <LiveDataStatusStrip
        label="Inventory & FIFO Costing"
        loading={loading}
        error={error}
        empty={!loading && !error && totalRecords === 0}
        organizationName={org.organization?.name}
        onRefresh={() => {
          org.refetch();
          inventory.refetch();
          layers.refetch();
          movements.refetch();
          warehouses.refetch();
        }}
        emptyMessage="Live PostgreSQL connected — create a warehouse and opening cost layer to populate live inventory."
      />
      {!loading && !error && totalRecords > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            title="Live Warehouses"
            value={String(warehouses.data?.total ?? 0)}
            icon={Warehouse}
            subtitle="Active org pools"
          />
          <KpiCard
            title="Live Stock Pools"
            value={String(inventory.data?.total ?? 0)}
            icon={Boxes}
            subtitle="Warehouse × SKU balances"
          />
          <KpiCard
            title="Open FIFO Layers"
            value={String(layers.data?.total ?? 0)}
            icon={Layers}
            subtitle="Active cost layers"
          />
          <KpiCard
            title="Stock Movements"
            value={String(movements.data?.total ?? 0)}
            icon={MoveHorizontal}
            subtitle="Immutable movement ledger"
          />
        </div>
      )}
    </section>
  );
}
