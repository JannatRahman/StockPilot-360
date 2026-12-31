"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { PackageCheck, Search, Truck } from "lucide-react";
import { useSales } from "@/components/dashboards/sales-manager/SalesContext";
import { EmptyState, KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import {
  computeOrderDispatchedUnits,
  computeOrderTotalUnits,
} from "@/lib/sales-manager/calculations";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

interface LiveOrder { id: string; orderNumber: string; status: string; customerId: string; customer?: { name: string }; warehouseId: string; warehouse?: { name: string }; items: Array<{ id: string; quantity: string; pickedQty: string; productId: string; product?: { name: string; sku: string }; reservation?: { status: string; quantity: string } | null }> }
interface LiveOrdersResponse { items: LiveOrder[]; total: number }
interface LiveFulfillment { id: string; fulfillmentNo: string; salesOrderId: string; dispatchDate: string; salesOrder?: { orderNumber: string; customer?: { name: string } }; items: Array<{ salesOrderItemId: string; quantity: string }> }
interface LiveFulfillmentsResponse { organizationId: string; data: LiveFulfillment[] }

export default function OrderFulfillmentMonitoringPage() {
  const organization = useOrganization();
  const liveOrders = useLiveApiQuery<LiveOrdersResponse>(organization.organizationId ? `/api/v1/sales-orders?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=100` : null);
  const liveFulfillments = useLiveApiQuery<LiveFulfillmentsResponse>(organization.organizationId ? `/api/v1/fulfillments?organizationId=${encodeURIComponent(organization.organizationId)}` : null);
  const { orders, getCustomerName, getWarehouseName } = useSales();

  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("all");

  const activeOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (stageFilter !== "all" && o.fulfillmentStatus !== stageFilter) return false;
      if (
        q &&
        !o.orderNumber.toLowerCase().includes(q) &&
        !getCustomerName(o.customerId).toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [orders, search, stageFilter, getCustomerName]);
  const dispatchedByOrder = new Map<string, number>();
  for (const fulfillment of liveFulfillments.data?.data ?? []) {
    dispatchedByOrder.set(fulfillment.salesOrderId, (dispatchedByOrder.get(fulfillment.salesOrderId) ?? 0) + fulfillment.items.reduce((sum, item) => sum + Number(item.quantity), 0));
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Order Fulfillment Monitoring"
        description="Read-only visibility into warehouse picking, packing, partial fulfillment, and outbound dispatch."
        badge="Warehouse Read-Only"
      />

      <section className="rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs">
        <h2 className="mb-3 text-sm font-semibold text-[#1A120B]">Live Fulfillment Queue & Dispatch History</h2>
        <LiveDataStatusStrip label="sales orders" loading={organization.loading || liveOrders.loading || liveFulfillments.loading} error={organization.error || liveOrders.error || liveFulfillments.error} empty={!organization.loading && !liveOrders.loading && !liveFulfillments.loading && !organization.error && !liveOrders.error && !liveFulfillments.error && !(liveOrders.data?.total || liveFulfillments.data?.data.length)} organizationName={organization.organization?.name} onRefresh={() => { liveOrders.refetch(); liveFulfillments.refetch(); }} emptyMessage="No live sales orders or dispatch history found." />
        {liveOrders.data?.items.length ? <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-[#FAF8F2]"><tr><th className="p-2">Order</th><th className="p-2">Customer</th><th className="p-2">Warehouse</th><th className="p-2">Reserved lines</th><th className="p-2">Picked units</th><th className="p-2">Dispatched units</th><th className="p-2">Status</th></tr></thead><tbody className="divide-y">{liveOrders.data.items.map((order) => <tr key={order.id}><td className="p-2 font-semibold">{order.orderNumber}</td><td className="p-2">{order.customer?.name ?? order.customerId}</td><td className="p-2">{order.warehouse?.name ?? order.warehouseId}</td><td className="p-2">{order.items.filter((item) => item.reservation?.status === "ACTIVE").length} / {order.items.length}</td><td className="p-2">{order.items.reduce((sum, item) => sum + Number(item.pickedQty), 0)}</td><td className="p-2">{dispatchedByOrder.get(order.id) ?? 0}</td><td className="p-2"><StatusBadge status={order.status} /></td></tr>)}</tbody></table></div> : null}
        {liveFulfillments.data?.data.length ? <div className="mt-4 space-y-2">{liveFulfillments.data.data.map((item) => <article key={item.id} className="rounded-lg border p-3 text-xs"><strong>{item.fulfillmentNo}</strong> · {item.salesOrder?.orderNumber ?? "Sales order"} · {item.salesOrder?.customer?.name ?? "Customer"} · dispatched {item.dispatchDate} · {item.items.length} lines</article>)}</div> : null}
      </section>
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">The workflow table and metrics below use browser-only demo fixtures.</div>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="In Picking / Packing"
          value={String(
            orders.filter(
              (o) =>
                o.fulfillmentStatus === "Awaiting Picking" ||
                o.fulfillmentStatus === "Picking" ||
                o.fulfillmentStatus === "Packing"
            ).length
          )}
          icon={PackageCheck}
          subtitle="Active warehouse queue"
        />
        <KpiCard
          title="Partially Fulfilled"
          value={String(
            orders.filter((o) => o.fulfillmentStatus === "Partially Fulfilled").length
          )}
          icon={PackageCheck}
          subtitle="Remaining units awaiting dispatch"
        />
        <KpiCard
          title="Dispatched"
          value={String(
            orders.filter((o) => o.fulfillmentStatus === "Dispatched").length
          )}
          icon={Truck}
          subtitle="Completed outbound shipments"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A735D]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order # or customer..."
            className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pr-3 pl-9 text-xs text-[#1A120B] outline-none"
          />
        </div>
        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="all">All Stages</option>
          <option value="Awaiting Picking">Awaiting Picking</option>
          <option value="Picking">Picking</option>
          <option value="Packing">Packing</option>
          <option value="Partially Fulfilled">Partially Fulfilled</option>
          <option value="Dispatched">Dispatched</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      {/* Table */}
      <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
        {activeOrders.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No matching fulfillment records"
              description="Adjust your search or stage filter."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Order ID</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold text-right">Ordered</th>
                  <th className="px-4 py-3 font-semibold text-right">Reserved</th>
                  <th className="px-4 py-3 font-semibold text-right">Picked</th>
                  <th className="px-4 py-3 font-semibold text-right">Packed</th>
                  <th className="px-4 py-3 font-semibold text-right">Dispatched</th>
                  <th className="px-4 py-3 font-semibold text-right">Outstanding</th>
                  <th className="px-4 py-3 font-semibold">Expected</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40 dark:divide-[#4A382C]/60">
                {activeOrders.map((o) => {
                  const ordered = computeOrderTotalUnits(o);
                  const reserved = o.items.reduce((s, i) => s + i.reservedQty, 0);
                  const picked = o.items.reduce((s, i) => s + i.pickedQty, 0);
                  const packed = o.items.reduce((s, i) => s + i.packedQty, 0);
                  const dispatched = computeOrderDispatchedUnits(o);
                  const outstanding =
                    o.status === "Cancelled" ? 0 : Math.max(0, ordered - dispatched);
                  return (
                    <tr key={o.id} className="hover:bg-[#FAF8F2] dark:hover:bg-[#2B2019]">
                      <td className="px-4 py-3 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                        <Link
                          href={`/dashboard/sales-manager/orders/${o.id}`}
                          className="hover:underline"
                        >
                          {o.orderNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">{getCustomerName(o.customerId)}</td>
                      <td className="px-4 py-3 text-[#6E5D53]">
                        {getWarehouseName(o.warehouseId)}
                      </td>
                      <td className="px-4 py-3 text-right">{ordered}</td>
                      <td className="px-4 py-3 text-right">{reserved}</td>
                      <td className="px-4 py-3 text-right">{picked}</td>
                      <td className="px-4 py-3 text-right">{packed}</td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                        {dispatched}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-amber-700">
                        {outstanding}
                      </td>
                      <td className="px-4 py-3 text-[#6E5D53]">{o.expectedDispatchDate}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={o.fulfillmentStatus} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
