"use client";

import { useMemo, useState } from "react";
import { daysDifference } from "@/components/modules/finance/calculations";
import { IconAlertTriangle, IconLayers } from "@/components/modules/finance/icons";
import {
  EmptyState,
  FilterSelect,
  KpiCard,
  PageHeader,
  PanelCard,
  SearchInput,
  StatusBadge,
} from "@/components/modules/finance/ui";
import {
  getBatchExpiryStatus,
  SALES_REFERENCE_DATE,
} from "@/components/modules/sales/helpers";
import {
  INITIAL_PRODUCT_STOCK,
  INITIAL_STOCK_BATCHES,
} from "@/components/modules/sales/mock-data";
import { formatDateShort, formatNumber } from "@/lib/formatters";
import {
  LiveDataStatusStrip,
  useLiveApiQuery,
} from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

const LIVE_INVENTORY_PAGE_SIZE = 7;

interface LiveInventoryBalance {
  productName: string;
  productSku: string;
  productStatus: string;
  warehouseName: string;
  warehouseCode: string;
  quantity: string;
  updatedAt: string;
}

interface LiveInventoryResponse {
  items: LiveInventoryBalance[];
  total: number;
  page: number;
  pageSize: number;
}

export function AuditorInventoryView() {
  const organization = useOrganization();
  const liveInventory = useLiveApiQuery<LiveInventoryResponse>(
    organization.organizationId
      ? `/api/v1/inventory?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=${LIVE_INVENTORY_PAGE_SIZE}`
      : null,
  );
  const [search, setSearch] = useState("");
  const [alertFilter, setAlertFilter] = useState("ALL");

  const enrichedBatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return INITIAL_STOCK_BATCHES.map((batch) => {
      const expiry = getBatchExpiryStatus(batch.expiryDate, SALES_REFERENCE_DATE);
      return { ...batch, expiry };
    }).filter((b) => {
      const matchAlert = alertFilter === "ALL" || b.expiry.status === alertFilter;
      const matchQ =
        q.length === 0 ||
        b.batchCode.toLowerCase().includes(q) ||
        b.productName.toLowerCase().includes(q) ||
        b.warehouseName.toLowerCase().includes(q);
      return matchAlert && matchQ;
    });
  }, [search, alertFilter]);

  const deadStock = useMemo(
    () =>
      INITIAL_PRODUCT_STOCK.map((item) => ({
        ...item,
        daysIdle: daysDifference(item.lastMovedDate, SALES_REFERENCE_DATE),
      })).filter((item) => item.daysIdle > 90),
    [],
  );

  const expiredCount = INITIAL_STOCK_BATCHES.filter(
    (b) => getBatchExpiryStatus(b.expiryDate, SALES_REFERENCE_DATE).status === "EXPIRED",
  ).length;
  const expiringSoonCount = INITIAL_STOCK_BATCHES.filter(
    (b) => getBatchExpiryStatus(b.expiryDate, SALES_REFERENCE_DATE).status === "EXPIRING_SOON",
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Read-Only Inventory Oversight"
        title="Inventory Summary & Alerts"
        description="Inspect stock batches, expired inventory, near-expiry lots, and dead stock idle over 90 days. Adjustments are disabled for your role."
      />

      <PanelCard
        title="Live Inventory Balances"
        subtitle={`${liveInventory.data?.total ?? 0} persistent inventory balance records`}
      >
        <div className="p-4">
          <LiveDataStatusStrip
            label="inventory balances"
            loading={organization.loading || liveInventory.loading}
            error={organization.error || liveInventory.error}
            empty={
              !organization.loading &&
              !liveInventory.loading &&
              !organization.error &&
              !liveInventory.error &&
              (liveInventory.data?.total ?? 0) === 0
            }
            organizationName={organization.organization?.name}
            onRefresh={() => {
              organization.refetch();
              liveInventory.refetch();
            }}
            emptyMessage="No persistent inventory balances were returned for this organization."
          />
          {!organization.loading &&
          !liveInventory.loading &&
          !organization.error &&
          !liveInventory.error &&
          (liveInventory.data?.items.length ?? 0) > 0 ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                    <th className="px-4 py-3">Product / SKU</th>
                    <th className="px-4 py-3">Product Status</th>
                    <th className="px-4 py-3">Warehouse</th>
                    <th className="px-4 py-3 text-right">Quantity</th>
                    <th className="px-4 py-3">Last Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                  {liveInventory.data?.items.map((balance) => (
                    <tr key={`${balance.warehouseCode}-${balance.productSku}`}>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                          {balance.productName}
                        </p>
                        <p className="text-[#697870] dark:text-[#91a59b]">
                          {balance.productSku}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">{balance.productStatus}</td>
                      <td className="px-4 py-3 text-xs">
                        {balance.warehouseName} ({balance.warehouseCode})
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs">
                        {balance.quantity}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#5a6962] dark:text-[#9db0a7]">
                        {formatDateShort(balance.updatedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </PanelCard>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Tracked Batches"
          value={String(INITIAL_STOCK_BATCHES.length)}
          sublabel="Read-only inspection"
          tone="primary"
          icon={<IconLayers className="size-4" />}
        />
        <KpiCard
          label="Expired Batches"
          value={String(expiredCount)}
          sublabel="Dispatch blocked automatically"
          tone="danger"
          icon={<IconAlertTriangle className="size-4" />}
        />
        <KpiCard
          label="Expiring Within 30d"
          value={String(expiringSoonCount)}
          sublabel="Prioritize FEFO clearance"
          tone="warning"
        />
        <KpiCard
          label="Dead Stock (>90d Idle)"
          value={String(deadStock.length)}
          sublabel="No movement since Sep 2026"
          tone="warning"
        />
      </section>

      <PanelCard
        title="Dead Stock Alerts (Idle > 90 Days)"
        subtitle="Products with no outbound or inbound movement in over 90 days"
      >
        <div className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
          {deadStock.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                  {item.name}
                </p>
                <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                  {item.sku} · {item.warehouseName} · Last moved {formatDateShort(item.lastMovedDate)}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-medium tabular-nums text-[#5a6962] dark:text-[#9db0a7]">
                  {formatNumber(item.availableQty + item.reservedQty)} {item.unit}
                </span>
                <StatusBadge variant="warning">{item.daysIdle}d idle</StatusBadge>
              </div>
            </div>
          ))}
        </div>
      </PanelCard>

      <PanelCard
        title="Batch Expiry Monitor (Read-Only)"
        subtitle="All adjustment and delete controls are hidden for VIEWER/AUDITOR"
        actions={
          <>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search batch, SKU, hub..."
              ariaLabel="Search inventory batches"
              className="w-full sm:w-56"
            />
            <FilterSelect
              ariaLabel="Filter by expiry status"
              value={alertFilter}
              onChange={setAlertFilter}
              options={[
                { value: "ALL", label: "All Batches" },
                { value: "EXPIRED", label: "Expired" },
                { value: "EXPIRING_SOON", label: "Expiring Soon (≤30d)" },
                { value: "VALID", label: "Valid" },
              ]}
            />
          </>
        }
      >
        {enrichedBatches.length === 0 ? (
          <EmptyState
            title="No batches match your filter"
            description="Clear the search query or expiry status filter."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                  <th className="px-5 py-3">Batch / SKU</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Warehouse</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3">Expiry Date</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                {enrichedBatches.map((batch) => (
                  <tr key={batch.id} className="hover:bg-[#f7f8f5]/80 dark:hover:bg-[#192621]/60">
                    <td className="px-5 py-3">
                      <p className="font-mono text-xs font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                        {batch.batchCode}
                      </p>
                      <p className="text-[11px] text-[#697870] dark:text-[#91a59b]">{batch.sku}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium">{batch.productName}</td>
                    <td className="px-4 py-3 text-xs text-[#5a6962] dark:text-[#9db0a7]">
                      {batch.warehouseName}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{batch.quantity}</td>
                    <td className="px-4 py-3 text-xs">
                      {formatDateShort(batch.expiryDate)}
                      <span className="block text-[11px] text-[#78867f]">{batch.expiry.label}</span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        variant={
                          batch.expiry.status === "EXPIRED"
                            ? "danger"
                            : batch.expiry.status === "EXPIRING_SOON"
                              ? "warning"
                              : "success"
                        }
                      >
                        {batch.expiry.status === "EXPIRED"
                          ? "Expired"
                          : batch.expiry.status === "EXPIRING_SOON"
                            ? "Expiring Soon"
                            : "Valid"}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PanelCard>
    </div>
  );
}
