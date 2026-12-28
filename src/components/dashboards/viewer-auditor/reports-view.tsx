"use client";

import { useMemo, useState } from "react";
import {
  aggregateValuationByWarehouse,
  daysDifference,
} from "@/components/modules/finance/calculations";
import { IconDownload } from "@/components/modules/finance/icons";
import {
  INVENTORY_VALUATION_ITEMS,
  WAREHOUSE_CITIES,
} from "@/components/modules/finance/mock-data";
import {
  ComparisonBar,
  KpiCard,
  PageHeader,
  PanelCard,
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
import {
  downloadCsvFile,
  formatBDT,
  formatBDTAuto,
  formatDateShort,
  formatNumber,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";
import {
  LiveDataStatusStrip,
  useLiveApiQuery,
} from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

type ReportTab = "inventory" | "alerts" | "valuation";
const LIVE_VALUATION_PAGE_SIZE = 7;

interface LiveInventoryValuation {
  warehouseName: string;
  warehouseCode: string;
  productName: string;
  productSku: string;
  currencyCode: string;
  quantityOnHand: string;
  totalValuation: string;
  weightedAvgUnitCost: string;
  openLayerCount: number;
}

interface LiveInventoryValuationResponse {
  asOfDate: string;
  mode: string;
  items: LiveInventoryValuation[];
  total: number;
  page: number;
  pageSize: number;
}

export function AuditorReportsView() {
  const organization = useOrganization();
  const liveValuation = useLiveApiQuery<LiveInventoryValuationResponse>(
    organization.organizationId
      ? `/api/v1/finance/reports/inventory-valuation?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=${LIVE_VALUATION_PAGE_SIZE}`
      : null,
  );
  const [activeTab, setActiveTab] = useState<ReportTab>("valuation");

  const valuationSummary = useMemo(() => {
    const fifoTotal = INVENTORY_VALUATION_ITEMS.reduce((s, i) => s + i.fifoValue, 0);
    const wacTotal = INVENTORY_VALUATION_ITEMS.reduce((s, i) => s + i.wacValue, 0);
    const warehouses = aggregateValuationByWarehouse(
      INVENTORY_VALUATION_ITEMS,
      WAREHOUSE_CITIES,
    );
    return { fifoTotal, wacTotal, variance: fifoTotal - wacTotal, warehouses };
  }, []);

  const alerts = useMemo(() => {
    const expired = INITIAL_STOCK_BATCHES.filter(
      (b) => getBatchExpiryStatus(b.expiryDate, SALES_REFERENCE_DATE).status !== "VALID",
    );
    const dead = INITIAL_PRODUCT_STOCK.filter(
      (s) => daysDifference(s.lastMovedDate, SALES_REFERENCE_DATE) > 90,
    );
    return { expired, dead };
  }, []);

  const maxWhVal = Math.max(
    ...valuationSummary.warehouses.map((w) => Math.max(w.fifoValue, w.wacValue)),
    1,
  );

  const exportCurrentReport = () => {
    if (activeTab === "valuation") {
      downloadCsvFile(
        "auditor-financial-valuation-fifo-wac.csv",
        ["SKU", "Product", "Warehouse", "Qty", "FIFO Value (BDT)", "WAC Value (BDT)", "Variance"],
        INVENTORY_VALUATION_ITEMS.map((i) => [
          i.sku,
          i.productName,
          i.warehouseName,
          i.quantityOnHand,
          i.fifoValue,
          i.wacValue,
          i.fifoValue - i.wacValue,
        ]),
      );
      return;
    }
    if (activeTab === "alerts") {
      downloadCsvFile(
        "auditor-expiry-alerts.csv",
        ["Batch Code", "Product", "Warehouse", "Qty", "Expiry Date", "Status"],
        alerts.expired.map((b) => [
          b.batchCode,
          b.productName,
          b.warehouseName,
          b.quantity,
          b.expiryDate,
          getBatchExpiryStatus(b.expiryDate, SALES_REFERENCE_DATE).label,
        ]),
      );
      return;
    }
    downloadCsvFile(
      "auditor-inventory-summary.csv",
      ["SKU", "Product", "Warehouse", "Available", "Reserved", "Last Moved"],
      INITIAL_PRODUCT_STOCK.map((s) => [
        s.sku,
        s.name,
        s.warehouseName,
        s.availableQty,
        s.reservedQty,
        s.lastMovedDate,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Read-Only Executive Pack"
        title="Reports Overview"
        description="Read-only access to Inventory Summary, Expiry / Dead Stock alerts, and Financial Valuation (FIFO / WAC) reconciliations."
        actions={
          <button
            type="button"
            onClick={exportCurrentReport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#174d3b] bg-white px-4 py-2 text-xs font-semibold text-[#174d3b] hover:bg-[#edf5ef] dark:border-[#5cb88a] dark:bg-[#141f1b] dark:text-[#5cb88a]"
          >
            <IconDownload className="size-4" />
            Export Read-Only CSV
          </button>
        }
      />

      <PanelCard
        title="Live Inventory Valuation"
        subtitle={`${liveValuation.data?.total ?? 0} persistent valuation rows${liveValuation.data ? ` · ${liveValuation.data.mode} · As of ${liveValuation.data.asOfDate}` : ""}`}
      >
        <div className="p-4">
          <LiveDataStatusStrip
            label="inventory valuation"
            loading={organization.loading || liveValuation.loading}
            error={organization.error || liveValuation.error}
            empty={
              !organization.loading &&
              !liveValuation.loading &&
              !organization.error &&
              !liveValuation.error &&
              (liveValuation.data?.total ?? 0) === 0
            }
            organizationName={organization.organization?.name}
            onRefresh={() => {
              organization.refetch();
              liveValuation.refetch();
            }}
            emptyMessage="No persistent inventory valuation rows were returned for this organization."
          />
          {!organization.loading &&
          !liveValuation.loading &&
          !organization.error &&
          !liveValuation.error &&
          (liveValuation.data?.items.length ?? 0) > 0 ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e5eae5] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#91a59b]">
                    <th className="px-4 py-3">Warehouse</th>
                    <th className="px-4 py-3">Product / SKU</th>
                    <th className="px-4 py-3">Currency</th>
                    <th className="px-4 py-3 text-right">Quantity</th>
                    <th className="px-4 py-3 text-right">Valuation</th>
                    <th className="px-4 py-3 text-right">Weighted Avg Unit Cost</th>
                    <th className="px-4 py-3 text-right">Open Layers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                  {liveValuation.data?.items.map((row) => (
                    <tr key={`${row.warehouseCode}-${row.productSku}-${row.currencyCode}`}>
                      <td className="px-4 py-3 text-xs">{row.warehouseName} ({row.warehouseCode})</td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">{row.productName}</p>
                        <p className="text-[#697870] dark:text-[#91a59b]">{row.productSku}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">{row.currencyCode}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{row.quantityOnHand}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{row.totalValuation}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{row.weightedAvgUnitCost}</td>
                      <td className="px-4 py-3 text-right text-xs">{row.openLayerCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </PanelCard>

      <div
        role="tablist"
        aria-label="Auditor report sections"
        className="inline-flex flex-wrap rounded-xl border border-[#e5eae5] bg-white p-1 dark:border-[#24352e] dark:bg-[#141f1b]"
      >
        {(
          [
            ["valuation", "Financial Valuation (FIFO / WAC)"],
            ["inventory", "Inventory Summary"],
            ["alerts", "Expiry & Dead Stock Alerts"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            onClick={() => setActiveTab(key)}
            className={cn(
              "rounded-lg px-3.5 py-2 text-xs font-semibold transition",
              activeTab === key
                ? "bg-[#174d3b] text-white dark:bg-[#2f8c6a]"
                : "text-[#5a6962] hover:text-[#17231f] dark:text-[#9db0a7] dark:hover:text-[#e8f0ec]",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="FIFO Valuation"
          value={formatBDT(valuationSummary.fifoTotal)}
          sublabel="Chronological receipt cost"
          tone="primary"
        />
        <KpiCard
          label="WAC Valuation"
          value={formatBDT(valuationSummary.wacTotal)}
          sublabel={`Variance: ${valuationSummary.variance >= 0 ? "+" : ""}${formatBDT(valuationSummary.variance)}`}
          tone="neutral"
        />
        <KpiCard
          label="Open Risk Items"
          value={String(alerts.expired.length + alerts.dead.length)}
          sublabel={`${alerts.expired.length} expiry · ${alerts.dead.length} dead stock`}
          tone="warning"
        />
      </section>

      {activeTab === "valuation" ? (
        <PanelCard
          title="Warehouse FIFO vs WAC Summary (Read-Only)"
          subtitle="Verified figures mirrored from the Finance Officer valuation ledger"
        >
          <div className="grid gap-5 p-5 md:grid-cols-2">
            {valuationSummary.warehouses.map((wh) => (
              <ComparisonBar
                key={wh.warehouseId}
                label={`${wh.warehouseName} (${wh.warehouseCode})`}
                sublabel={`${wh.skuCount} SKUs · ${formatNumber(wh.totalUnits)} units`}
                primaryLabel="FIFO"
                primaryValue={wh.fifoValue}
                primaryText={formatBDT(wh.fifoValue)}
                secondaryLabel="WAC"
                secondaryValue={wh.wacValue}
                secondaryText={formatBDT(wh.wacValue)}
                maxValue={maxWhVal}
              />
            ))}
          </div>
          <div className="overflow-x-auto border-t border-[#edf0ed] dark:border-[#1d2c26]">
            <table className="w-full min-w-[740px] border-collapse text-left text-sm">
              <thead>
                <tr className="bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:bg-[#192621] dark:text-[#91a59b]">
                  <th className="px-5 py-3">SKU / Product</th>
                  <th className="px-4 py-3">Warehouse</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">FIFO Value</th>
                  <th className="px-4 py-3 text-right">WAC Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                {INVENTORY_VALUATION_ITEMS.map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-3 text-xs">
                      <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                        {item.productName}
                      </p>
                      <p className="text-[#697870] dark:text-[#91a59b]">{item.sku}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5a6962] dark:text-[#9db0a7]">
                      {item.warehouseName}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatNumber(item.quantityOnHand)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#174d3b] dark:text-[#5cb88a]">
                      {formatBDT(item.fifoValue)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatBDT(item.wacValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PanelCard>
      ) : null}

      {activeTab === "inventory" ? (
        <PanelCard
          title="Inventory Summary Snapshot (Read-Only)"
          subtitle="Available vs Reserved quantities across all warehouses"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                  <th className="px-5 py-3">Product / SKU</th>
                  <th className="px-4 py-3">Warehouse</th>
                  <th className="px-4 py-3 text-right">Available</th>
                  <th className="px-4 py-3 text-right">Reserved</th>
                  <th className="px-4 py-3 text-right">Unit Cost (FIFO / WAC)</th>
                  <th className="px-4 py-3">Last Moved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                {INITIAL_PRODUCT_STOCK.map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-3 text-xs">
                      <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                        {item.name}
                      </p>
                      <p className="text-[#697870] dark:text-[#91a59b]">{item.sku}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5a6962] dark:text-[#9db0a7]">
                      {item.warehouseName}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#174d3b] dark:text-[#5cb88a]">
                      {formatNumber(item.availableQty)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatNumber(item.reservedQty)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs tabular-nums">
                      {formatBDTAuto(item.unitCostFifo)} / {formatBDTAuto(item.unitCostWac)}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5a6962] dark:text-[#9db0a7]">
                      {formatDateShort(item.lastMovedDate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PanelCard>
      ) : null}

      {activeTab === "alerts" ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <PanelCard
            title="Expired & Expiring Batches"
            subtitle="Batches expired or expiring within 30 days"
          >
            <div className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
              {alerts.expired.map((b) => {
                const info = getBatchExpiryStatus(b.expiryDate, SALES_REFERENCE_DATE);
                return (
                  <div key={b.id} className="flex items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-mono text-xs font-semibold">{b.batchCode}</p>
                      <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                        {b.productName} · {b.warehouseName}
                      </p>
                    </div>
                    <StatusBadge variant={info.status === "EXPIRED" ? "danger" : "warning"}>
                      {info.label}
                    </StatusBadge>
                  </div>
                );
              })}
            </div>
          </PanelCard>

          <PanelCard
            title="Dead Stock (>90 Days Idle)"
            subtitle="No movement detected in the last 90 days"
          >
            <div className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
              {alerts.dead.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-sm font-semibold">{item.name}</p>
                    <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                      {item.warehouseName} · Last moved {formatDateShort(item.lastMovedDate)}
                    </p>
                  </div>
                  <StatusBadge variant="warning">
                    {daysDifference(item.lastMovedDate, SALES_REFERENCE_DATE)}d idle
                  </StatusBadge>
                </div>
              ))}
            </div>
          </PanelCard>
        </div>
      ) : null}
    </div>
  );
}
