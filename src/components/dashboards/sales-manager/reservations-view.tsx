"use client";

import { useMemo, useState } from "react";
import { IconLayers } from "@/components/modules/finance/icons";
import {
  ComparisonBar,
  EmptyState,
  KpiCard,
  PageHeader,
  PanelCard,
  SearchInput,
  StatusBadge,
} from "@/components/modules/finance/ui";
import {
  getOrderStatusBadgeVariant,
  getOrderStatusLabel,
} from "@/components/modules/sales/helpers";
import { ConfirmActionModal } from "@/components/modules/sales/modals";
import { useSales } from "@/components/modules/sales/sales-context";
import { formatNumber } from "@/lib/formatters";
import type { SalesOrder } from "@/types/sales";

export function ReservationsView() {
  const { stock, orders, cancelOrder } = useSales();
  const [search, setSearch] = useState("");
  const [releaseTarget, setReleaseTarget] = useState<SalesOrder | null>(null);

  const filteredStock = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stock.filter(
      (item) =>
        q.length === 0 ||
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.warehouseName.toLowerCase().includes(q),
    );
  }, [stock, search]);

  const activeReservations = useMemo(
    () =>
      orders.filter(
        (order) =>
          (order.reservedQty > 0 || order.backorderQty > 0) &&
          order.status !== "CANCELLED",
      ),
    [orders],
  );

  const totalAvailable = stock.reduce((s, i) => s + i.availableQty, 0);
  const totalReserved = stock.reduce((s, i) => s + i.reservedQty, 0);
  const totalBackorder = orders.reduce((s, o) => s + o.backorderQty, 0);
  const maxStock = Math.max(
    ...filteredStock.map((i) => Math.max(i.availableQty, i.reservedQty)),
    1,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overselling Protection"
        title="Stock Reservations"
        description="Real-time view of Available vs Reserved inventory across warehouses. Reserved quantities are locked against competing orders."
      />

      <section className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total Available"
          value={formatNumber(totalAvailable)}
          sublabel="Free to reserve or allocate"
          tone="positive"
          icon={<IconLayers className="size-4" />}
        />
        <KpiCard
          label="Total Reserved"
          value={formatNumber(totalReserved)}
          sublabel={`${activeReservations.length} active allocations`}
          tone="primary"
        />
        <KpiCard
          label="Backorder Queue"
          value={formatNumber(totalBackorder)}
          sublabel="Excess requested qty awaiting stock"
          tone={totalBackorder > 0 ? "warning" : "positive"}
        />
      </section>

      <PanelCard
        title="Available vs Reserved by Product"
        subtitle="Quantities move automatically when orders are created, packed, dispatched, or cancelled."
        actions={
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search SKU or warehouse..."
            ariaLabel="Search stock reservations"
            className="w-full sm:w-64"
          />
        }
      >
        {filteredStock.length === 0 ? (
          <EmptyState
            title="No matching stock records"
            description="Clear the search filter to inspect Available vs Reserved allocations."
          />
        ) : (
          <div className="grid gap-5 p-5 md:grid-cols-2">
            {filteredStock.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#edf0ed] bg-[#fbfcfa] p-4 dark:border-[#1d2c26] dark:bg-[#192621]"
              >
                <ComparisonBar
                  label={item.name}
                  sublabel={`${item.sku} · ${item.warehouseName} (${item.warehouseCode})`}
                  primaryLabel="Available"
                  primaryValue={item.availableQty}
                  primaryText={`${formatNumber(item.availableQty)} ${item.unit}`}
                  secondaryLabel="Reserved"
                  secondaryValue={item.reservedQty}
                  secondaryText={`${formatNumber(item.reservedQty)} ${item.unit}`}
                  maxValue={maxStock}
                />
              </div>
            ))}
          </div>
        )}
      </PanelCard>

      <PanelCard
        title="Active Order Reservations & Backorders"
        subtitle="Release a reservation only by confirming cancellation."
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                <th className="px-5 py-3">Order</th>
                <th className="px-4 py-3">Product / Hub</th>
                <th className="px-4 py-3 text-right">Reserved</th>
                <th className="px-4 py-3 text-right">Backorder</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
              {activeReservations.map((order) => (
                <tr key={order.id} className="hover:bg-[#f7f8f5]/80 dark:hover:bg-[#192621]/60">
                  <td className="px-5 py-3">
                    <p className="font-semibold">{order.orderNo}</p>
                    <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                      {order.customerName}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium text-[#17231f] dark:text-[#e8f0ec]">
                      {order.productName}
                    </p>
                    <p className="text-[#697870] dark:text-[#91a59b]">{order.warehouseName}</p>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#174d3b] dark:text-[#5cb88a]">
                    {formatNumber(order.reservedQty)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {order.backorderQty > 0 ? (
                      <StatusBadge variant="warning">
                        {formatNumber(order.backorderQty)} BO
                      </StatusBadge>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge variant={getOrderStatusBadgeVariant(order.status)}>
                      {getOrderStatusLabel(order.status)}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {order.dispatchedQty === 0 ? (
                      <button
                        type="button"
                        onClick={() => setReleaseTarget(order)}
                        className="rounded-lg border border-[#f3cdc9] px-2.5 py-1 text-xs font-semibold text-[#a6261c] hover:bg-[#fef1f0] dark:border-[#572622] dark:text-[#f5978f]"
                      >
                        Release &amp; Cancel
                      </button>
                    ) : (
                      <span className="text-xs text-[#78867f]">Partially shipped</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>

      <ConfirmActionModal
        open={Boolean(releaseTarget)}
        title={
          releaseTarget
            ? `Release reservation for ${releaseTarget.orderNo}?`
            : "Release reservation?"
        }
        description={
          releaseTarget
            ? `This will cancel ${releaseTarget.orderNo} and return ${releaseTarget.reservedQty} reserved ${releaseTarget.unit} back to Available stock.`
            : ""
        }
        confirmLabel="Release & Cancel Order"
        tone="danger"
        onCancel={() => setReleaseTarget(null)}
        onConfirm={() => {
          if (releaseTarget) cancelOrder(releaseTarget.id);
          setReleaseTarget(null);
        }}
      />
    </div>
  );
}
