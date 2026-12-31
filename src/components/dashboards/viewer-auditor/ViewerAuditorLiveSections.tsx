"use client";

import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";
import type { ReactNode } from "react";

type ListResponse<T> = { items: T[]; total: number; page?: number; totalPages?: number };
type AuditEvent = { id: string; action: string; entityType: string; entityId: string; createdAt: string; actor: { name: string | null; email: string } | null };
type InventoryBalance = { productId: string; productName: string; sku: string; warehouseName: string; quantity: string; reservedQuantity: string; availableQuantity: string };
type StockMovement = { id: string; type: string; direction: string; quantity: string; occurredAt: string; reference: string | null; product?: { name: string; sku: string }; warehouse?: { name: string; code: string } };
type OrderRow = { id: string; orderNumber?: string; purchaseOrderNumber?: string; poNumber?: string; status: string; createdAt?: string; supplier?: { name?: string }; customer?: { name?: string } };
type Valuation = { currencySummaries: Array<{ currencyCode: string; totalValuation: string; totalQuantity: string; poolCount: number }> };

function LivePanel({ title, label, loading, error, empty, organizationName, onRefresh, children }: {
  title: string; label: string; loading: boolean; error: string | null; empty: boolean;
  organizationName?: string | null; onRefresh: () => void; children?: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-default-200 bg-background p-4">
      <h2 className="mb-3 font-semibold">{title}</h2>
      <LiveDataStatusStrip label={label} loading={loading} error={error} empty={empty} organizationName={organizationName} onRefresh={onRefresh} />
      {!loading && !error && !empty ? <div className="mt-3">{children}</div> : null}
    </section>
  );
}

export function ViewerAuditorLiveSections() {
  const org = useOrganization();
  const base = org.organizationId ? `organizationId=${encodeURIComponent(org.organizationId)}` : null;
  const audit = useLiveApiQuery<ListResponse<AuditEvent>>(base ? `/api/v1/audit-logs?${base}&page=1&pageSize=6` : null);
  const inventory = useLiveApiQuery<ListResponse<InventoryBalance>>(base ? `/api/v1/reports/inventory/balances?${base}&page=1&pageSize=6` : null);
  const movements = useLiveApiQuery<ListResponse<StockMovement>>(base ? `/api/v1/stock-movements?${base}&page=1&pageSize=6` : null);
  const procurement = useLiveApiQuery<ListResponse<OrderRow>>(base ? `/api/v1/purchase-orders?${base}&page=1&pageSize=6` : null);
  const sales = useLiveApiQuery<ListResponse<OrderRow>>(base ? `/api/v1/sales-orders?${base}&page=1&pageSize=6` : null);
  const valuation = useLiveApiQuery<Valuation>(base ? `/api/v1/finance/reports/inventory-valuation?${base}&page=1&pageSize=1` : null);
  const refresh = () => { org.refetch(); audit.refetch(); inventory.refetch(); movements.refetch(); procurement.refetch(); sales.refetch(); valuation.refetch(); };
  const sharedLoading = org.loading;
  const sharedError = org.error;

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Live organization records</h2>
      <p className="text-xs text-default-500">Read-only data is scoped by the selected organization. Backend authorization remains authoritative.</p>
      <div className="grid gap-4 xl:grid-cols-2">
        <LivePanel title="Persistent audit activity" label="audit activity" loading={sharedLoading || audit.loading} error={sharedError || audit.error} empty={(audit.data?.total ?? 0) === 0} organizationName={org.organization?.name} onRefresh={refresh}>
          <ul className="space-y-2 text-sm">{audit.data?.items.map((item) => <li key={item.id} className="border-b border-default-200 pb-2">{item.action} · {item.entityType} · {item.actor?.name ?? item.actor?.email ?? "System"}</li>)}</ul>
        </LivePanel>
        <LivePanel title="Inventory balances" label="inventory balances" loading={sharedLoading || inventory.loading} error={sharedError || inventory.error} empty={(inventory.data?.total ?? 0) === 0} organizationName={org.organization?.name} onRefresh={refresh}>
          <ul className="space-y-2 text-sm">{inventory.data?.items.map((item) => <li key={`${item.productId}:${item.warehouseName}`} className="border-b border-default-200 pb-2">{item.productName} ({item.sku}) · {item.warehouseName} · available {item.availableQuantity}</li>)}</ul>
        </LivePanel>
        <LivePanel title="Stock movements" label="stock movements" loading={sharedLoading || movements.loading} error={sharedError || movements.error} empty={(movements.data?.total ?? 0) === 0} organizationName={org.organization?.name} onRefresh={refresh}>
          <ul className="space-y-2 text-sm">{movements.data?.items.map((item) => <li key={item.id} className="border-b border-default-200 pb-2">{item.type} · {item.direction} {item.quantity} · {item.product?.name ?? item.product?.sku ?? item.id} · {item.warehouse?.name ?? "Warehouse"} · {item.occurredAt}</li>)}</ul>
        </LivePanel>
        <LivePanel title="Purchase orders" label="purchase orders" loading={sharedLoading || procurement.loading} error={sharedError || procurement.error} empty={(procurement.data?.total ?? 0) === 0} organizationName={org.organization?.name} onRefresh={refresh}>
          <ul className="space-y-2 text-sm">{procurement.data?.items.map((item) => <li key={item.id} className="border-b border-default-200 pb-2">{item.orderNumber ?? item.purchaseOrderNumber ?? item.poNumber ?? item.id} · {item.supplier?.name ?? "Supplier"} · {item.status}</li>)}</ul>
        </LivePanel>
        <LivePanel title="Sales orders" label="sales orders" loading={sharedLoading || sales.loading} error={sharedError || sales.error} empty={(sales.data?.total ?? 0) === 0} organizationName={org.organization?.name} onRefresh={refresh}>
          <ul className="space-y-2 text-sm">{sales.data?.items.map((item) => <li key={item.id} className="border-b border-default-200 pb-2">{item.orderNumber ?? item.id} · {item.customer?.name ?? "Customer"} · {item.status}</li>)}</ul>
        </LivePanel>
        <LivePanel title="Inventory valuation" label="inventory valuation" loading={sharedLoading || valuation.loading} error={sharedError || valuation.error} empty={(valuation.data?.currencySummaries.length ?? 0) === 0} organizationName={org.organization?.name} onRefresh={refresh}>
          <ul className="space-y-2 text-sm">{valuation.data?.currencySummaries.map((item) => <li key={item.currencyCode} className="border-b border-default-200 pb-2">{item.currencyCode} · {item.totalValuation} · {item.totalQuantity} units · {item.poolCount} pools</li>)}</ul>
        </LivePanel>
      </div>
    </section>
  );
}
