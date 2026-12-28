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

interface LiveProduct {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  status: string;
  weightKg: string | null;
  volumeM3: string | null;
  createdAt: string;
}

interface LiveProductsResponse extends PaginatedCountResponse {
  items: LiveProduct[];
}

interface LiveInventoryBalance {
  organizationId: string;
  productId: string;
  productSku: string;
  productName: string;
  productStatus: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  quantity: string;
  updatedAt: string;
}

interface LiveInventoryResponse extends PaginatedCountResponse {
  items: LiveInventoryBalance[];
  page: number;
  pageSize: number;
}

export function InventoryBalanceLiveSummary() {
  const org = useOrganization();
  const balances = useLiveApiQuery<LiveInventoryResponse>(
    org.organizationId
      ? `/api/v1/inventory?organizationId=${encodeURIComponent(org.organizationId)}&page=1&pageSize=8`
      : null,
  );
  const loading = org.loading || balances.loading;
  const error = org.error || balances.error;

  return (
    <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-[#1A120B]">Live Inventory Balances</h2>
        <span className="text-xs text-slate-500">{balances.data?.total ?? 0} total balances</span>
      </div>
      <LiveDataStatusStrip
        label="Inventory balances"
        loading={loading}
        error={error}
        empty={!loading && !error && (balances.data?.total ?? 0) === 0}
        organizationName={org.organization?.name}
        onRefresh={() => { org.refetch(); balances.refetch(); }}
        emptyMessage="No live inventory balances found for this organization."
      />
      {!loading && !error && balances.data?.items.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
              <tr><th className="px-3 py-2">Product</th><th className="px-3 py-2">Warehouse</th><th className="px-3 py-2">Quantity</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Updated</th></tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/70">
              {balances.data.items.map((balance) => (
                <tr key={`${balance.productId}:${balance.warehouseId}`}>
                  <td className="px-3 py-2"><span className="font-medium">{balance.productName}</span><span className="ml-2 font-mono text-slate-500">{balance.productSku}</span></td>
                  <td className="px-3 py-2">{balance.warehouseName} ({balance.warehouseCode})</td>
                  <td className="px-3 py-2">{balance.quantity}</td>
                  <td className="px-3 py-2">{balance.productStatus}</td>
                  <td className="px-3 py-2">{new Date(balance.updatedAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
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
  const products = useLiveApiQuery<LiveProductsResponse>(
    org.organizationId
      ? `/api/v1/products?organizationId=${encodeURIComponent(org.organizationId)}&page=1&pageSize=5`
      : null,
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
      <div className="rounded-xl border border-[#D5CEA3] bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#1A120B]">Live Product Summary</h2>
          <span className="text-xs text-slate-500">{products.data?.total ?? 0} total products</span>
        </div>
        <LiveDataStatusStrip
          label="Products"
          loading={org.loading || products.loading}
          error={org.error || products.error}
          empty={!org.loading && !products.loading && !org.error && !products.error && (products.data?.total ?? 0) === 0}
          organizationName={org.organization?.name}
          onRefresh={() => { org.refetch(); products.refetch(); }}
          emptyMessage="No live products found for this organization."
        />
        {!org.loading && !products.loading && !org.error && !products.error && products.data?.items.length ? (
          <ul className="mt-3 divide-y divide-[#D5CEA3]/70">
            {products.data.items.map((product) => (
              <li key={product.id} className="py-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#1A120B]">{product.name}</span>
                  <span className="font-mono text-slate-600">{product.sku}</span>
                </div>
                <p className="mt-1 text-slate-600">{product.description || "No description"}</p>
                <p className="mt-1 text-slate-500">
                  {product.status} · Weight: {product.weightKg ?? "—"} · Volume: {product.volumeM3 ?? "—"} · Created: {new Date(product.createdAt).toLocaleDateString()}
                </p>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
