"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  IconAlertTriangle,
  IconArrowRight,
  IconLayers,
} from "@/components/modules/finance/icons";
import {
  KpiCard,
  PageHeader,
  PanelCard,
  StatusBadge,
} from "@/components/modules/finance/ui";
import {
  getBatchExpiryStatus,
  getOrderStatusBadgeVariant,
  getOrderStatusLabel,
  ORDER_WORKFLOW,
  SALES_REFERENCE_DATE,
} from "@/components/modules/sales/helpers";
import {
  IconShoppingCart,
  IconTruck,
} from "@/components/modules/sales/icons";
import { useSales } from "@/components/modules/sales/sales-context";
import { formatBDT, formatDateShort, formatNumber } from "@/lib/formatters";

export function SalesOverviewView() {
  const { orders, stock, batches } = useSales();

  const stats = useMemo(() => {
    const activeOrders = orders.filter(
      (o) => o.status !== "CANCELLED" && o.status !== "DELIVERED",
    ).length;
    const reservedUnits = stock.reduce((s, i) => s + i.reservedQty, 0);
    const backorderUnits = orders.reduce((s, o) => s + o.backorderQty, 0);
    const dispatchedValue = orders.reduce(
      (s, o) => s + o.dispatchedQty * o.unitPrice,
      0,
    );
    const expiredBatches = batches.filter(
      (b) => getBatchExpiryStatus(b.expiryDate, SALES_REFERENCE_DATE).status === "EXPIRED",
    );
    const stageCounts = ORDER_WORKFLOW.map((stage) => ({
      stage,
      count: orders.filter((o) => o.status === stage).length,
    }));
    return {
      activeOrders,
      reservedUnits,
      backorderUnits,
      dispatchedValue,
      expiredBatches,
      stageCounts,
    };
  }, [orders, stock, batches]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sales Operations"
        title="Sales Manager Overview"
        description="Manage customer orders, protect available stock with live reservations, track backorders, and block expired batch dispatches."
        actions={
          <Link
            href="/dashboard/sales-manager/orders"
            className="inline-flex items-center gap-2 rounded-xl bg-[#174d3b] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#103d2e] dark:bg-[#2f8c6a] dark:hover:bg-[#3ca37c]"
          >
            <IconShoppingCart className="size-4" />
            Manage Sales Orders
          </Link>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Active Orders"
          value={String(stats.activeOrders)}
          sublabel={`${orders.length} total orders recorded`}
          tone="primary"
          icon={<IconShoppingCart className="size-4" />}
        />
        <KpiCard
          label="Reserved Units"
          value={formatNumber(stats.reservedUnits)}
          sublabel="Locked against overselling"
          tone="neutral"
          icon={<IconLayers className="size-4" />}
        />
        <KpiCard
          label="Backorder Units"
          value={formatNumber(stats.backorderUnits)}
          sublabel="Awaiting partial fulfillment"
          tone={stats.backorderUnits > 0 ? "warning" : "positive"}
          icon={<IconTruck className="size-4" />}
        />
        <KpiCard
          label="Dispatched Revenue"
          value={formatBDT(stats.dispatchedValue)}
          sublabel={`${stats.expiredBatches.length} expired batch${stats.expiredBatches.length === 1 ? "" : "es"} blocked`}
          tone="positive"
          icon={<IconAlertTriangle className="size-4" />}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <PanelCard
          title="Order Fulfillment Pipeline"
          subtitle="Live distribution across Pending → Reserved → Packed → Dispatched → Delivered"
          actions={
            <Link
              href="/dashboard/sales-manager/fulfillment"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#174d3b] hover:underline dark:text-[#5cb88a]"
            >
              Open Fulfillment
              <IconArrowRight className="size-3.5" />
            </Link>
          }
        >
          <div className="space-y-4 p-5">
            {stats.stageCounts.map(({ stage, count }) => {
              const pct = orders.length > 0 ? (count / orders.length) * 100 : 0;
              return (
                <div key={stage} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                      {getOrderStatusLabel(stage)}
                    </span>
                    <span className="tabular-nums text-[#5a6962] dark:text-[#9db0a7]">
                      {count} order{count === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-[#edf1ec] dark:bg-[#1d2c26]">
                    <div
                      className="h-full rounded-full bg-[#174d3b] transition-all dark:bg-[#4ca478]"
                      style={{ width: `${Math.max(count > 0 ? 6 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </PanelCard>

        <PanelCard
          title="Expired Batch Dispatch Guards"
          subtitle="Batches automatically blocked from outbound fulfillment"
        >
          <div className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
            {stats.expiredBatches.length === 0 ? (
              <p className="p-5 text-xs text-[#697870] dark:text-[#91a59b]">
                No expired batches currently in stock.
              </p>
            ) : (
              stats.expiredBatches.map((batch) => (
                <div key={batch.id} className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                      {batch.batchCode}
                    </p>
                    <p className="truncate text-xs text-[#697870] dark:text-[#91a59b]">
                      {batch.productName} · {batch.warehouseName}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-[#a6261c] dark:text-[#f5978f]">
                      Expired {formatDateShort(batch.expiryDate)} · {batch.quantity} units locked
                    </p>
                  </div>
                  <StatusBadge variant="danger">Blocked</StatusBadge>
                </div>
              ))
            )}
          </div>
        </PanelCard>
      </section>

      <PanelCard
        title="Recent Sales Orders"
        subtitle="Latest customer order activity and fulfillment status"
        actions={
          <Link
            href="/dashboard/sales-manager/orders"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#174d3b] hover:underline dark:text-[#5cb88a]"
          >
            View all orders
            <IconArrowRight className="size-3.5" />
          </Link>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                <th className="px-5 py-3">Order / Customer</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3 text-right">Backorder</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
              {orders.slice(0, 5).map((order) => (
                <tr key={order.id} className="hover:bg-[#f7f8f5]/80 dark:hover:bg-[#192621]/60">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                      {order.orderNo}
                    </p>
                    <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                      {order.customerName}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#42554a] dark:text-[#b2c2ba]">
                    {order.productName}
                    <span className="block text-[11px] text-[#78867f]">{order.warehouseName}</span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{order.quantity}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {order.backorderQty > 0 ? (
                      <StatusBadge variant="warning">{order.backorderQty}</StatusBadge>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">
                    {formatBDT(order.quantity * order.unitPrice)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge variant={getOrderStatusBadgeVariant(order.status)}>
                      {getOrderStatusLabel(order.status)}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>
    </div>
  );
}
