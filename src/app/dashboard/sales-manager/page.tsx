"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Clock,
  DollarSign,
  PackageCheck,
  Plus,
  RotateCcw,
  ShoppingBag,
  Truck,
  Users,
} from "lucide-react";
import {
  MonthlySalesTrendChart,
  OrdersByStatusChart,
  SalesByWarehouseChart,
  TopSellingProductsChart,
} from "@/components/dashboards/sales-manager/SalesCharts";
import { useSales } from "@/components/dashboards/sales-manager/SalesContext";
import { KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { MONTHLY_SALES_TRENDS } from "@/data/sales-manager/workspace";
import {
  computeOrderDispatchedUnits,
  computeOrderTotalUnits,
  computeOrderTotalsCents,
  formatCents,
  formatCentsCompact,
} from "@/lib/sales-manager/calculations";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

interface LiveSalesAnalyticsResponse {
  organizationId: string;
  counts: {
    products: number;
    warehouses: number;
    suppliers: number;
    openPurchaseOrders: number;
    openSalesOrders: number;
  };
  financialSummary: unknown | null;
}

type DateRangePreset = "7d" | "30d" | "90d" | "custom";

export default function SalesManagerDashboardPage() {
  const organization = useOrganization();
  const liveSalesAnalytics = useLiveApiQuery<LiveSalesAnalyticsResponse>(
    organization.organizationId
      ? `/api/v1/analytics?organizationId=${encodeURIComponent(organization.organizationId)}`
      : null,
  );
  const {
    customers,
    orders,
    returns,
    warehouses,
    getCustomerName,
    getWarehouseName,
    getProductName,
  } = useSales();

  const [range, setRange] = useState<DateRangePreset>("30d");
  const [customStart, setCustomStart] = useState("2026-12-01");
  const [customEnd, setCustomEnd] = useState("2026-12-26");
  const [orderSearch, setOrderSearch] = useState("");

  const filteredOrders = useMemo(() => {
    const refEnd = range === "custom" ? customEnd : "2026-12-26";
    let refStart = "2026-11-26";
    if (range === "7d") refStart = "2026-12-19";
    else if (range === "90d") refStart = "2026-09-26";
    else if (range === "custom") refStart = customStart;

    return orders.filter(
      (o) => o.orderDate >= refStart && o.orderDate <= refEnd
    );
  }, [orders, range, customStart, customEnd]);

  const totalSalesCents = useMemo(
    () =>
      filteredOrders
        .filter((o) => o.status !== "Cancelled")
        .reduce((sum, o) => sum + computeOrderTotalsCents(o).grandTotalCents, 0),
    [filteredOrders]
  );

  const pendingOrdersCount = filteredOrders.filter(
    (o) => o.status === "Pending Confirmation" || o.status === "Draft"
  ).length;
  const awaitingFulfillmentCount = filteredOrders.filter(
    (o) =>
      o.status === "Confirmed" ||
      o.status === "Reserved" ||
      o.status === "Processing"
  ).length;
  const partialCount = filteredOrders.filter(
    (o) => o.status === "Partially Fulfilled"
  ).length;
  const dispatchedCount = filteredOrders.filter(
    (o) => o.status === "Dispatched" || o.status === "Fulfilled"
  ).length;
  const activeCustomersCount = customers.filter((c) => c.status === "Active").length;
  const pendingReturnsCount = returns.filter(
    (r) => r.status !== "Completed" && r.status !== "Rejected"
  ).length;

  const statusChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of filteredOrders) {
      map.set(o.status, (map.get(o.status) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([status, count]) => ({ status, count }));
  }, [filteredOrders]);

  const topProductsData = useMemo(() => {
    const map = new Map<string, { revenueCents: number; units: number }>();
    for (const o of filteredOrders) {
      if (o.status === "Cancelled") continue;
      for (const item of o.items) {
        const name = getProductName(item.productId);
        const cur = map.get(name) ?? { revenueCents: 0, units: 0 };
        cur.revenueCents += item.quantity * item.unitPriceCents - item.discountCents;
        cur.units += item.quantity;
        map.set(name, cur);
      }
    }
    return Array.from(map.entries())
      .map(([product, v]) => ({ product, ...v }))
      .sort((a, b) => b.revenueCents - a.revenueCents)
      .slice(0, 5);
  }, [filteredOrders, getProductName]);

  const warehouseSalesData = useMemo(() => {
    return warehouses.map((wh) => {
      const whOrders = filteredOrders.filter(
        (o) => o.warehouseId === wh.id && o.status !== "Cancelled"
      );
      return {
        warehouse: wh.code,
        salesCents: whOrders.reduce(
          (sum, o) => sum + computeOrderTotalsCents(o).grandTotalCents,
          0
        ),
      };
    });
  }, [warehouses, filteredOrders]);

  const trendData = useMemo(() => {
    if (range === "7d") return MONTHLY_SALES_TRENDS.slice(-2);
    if (range === "30d") return MONTHLY_SALES_TRENDS.slice(-4);
    return MONTHLY_SALES_TRENDS;
  }, [range]);

  const recentOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return filteredOrders
      .filter(
        (o) =>
          !q ||
          o.orderNumber.toLowerCase().includes(q) ||
          getCustomerName(o.customerId).toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [filteredOrders, orderSearch, getCustomerName]);

  const awaitingOrders = filteredOrders.filter(
    (o) =>
      o.fulfillmentStatus === "Awaiting Picking" ||
      o.fulfillmentStatus === "Picking" ||
      o.fulfillmentStatus === "Partially Fulfilled"
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Dashboard"
        description="Monitor customer orders, stock reservations, fulfillment progress, and sales returns."
        badge="Frontend Demo Data"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/sales-manager/customers"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5CEA3] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A120B] hover:bg-[#FAF8F2] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
            >
              <Users className="h-3.5 w-3.5 text-[#3C2A21] dark:text-[#D5CEA3]" />
              Customers
            </Link>
            <Link
              href="/dashboard/sales-manager/orders/create"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#3C2A21] px-3.5 py-2 text-xs font-semibold text-[#E5E5CB] hover:bg-[#1A120B] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Sales Order
            </Link>
          </div>
        }
      />

      <section className="rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            Live Sales Snapshot
          </h2>
          <span className="text-xs text-slate-500 dark:text-[#BDB5AA]">
            {organization.organization?.name ?? "Selected organization"}
          </span>
        </div>
        <LiveDataStatusStrip
          label="sales analytics"
          loading={organization.loading || liveSalesAnalytics.loading}
          error={
            organization.error ||
            (!organization.loading && !organization.organizationId
              ? "Select an organization to load live sales data."
              : liveSalesAnalytics.error)
          }
          empty={
            Boolean(
              !organization.loading &&
                !liveSalesAnalytics.loading &&
                !organization.error &&
                liveSalesAnalytics.data &&
                liveSalesAnalytics.data.counts.openSalesOrders === 0,
            )
          }
          organizationName={organization.organization?.name}
          onRefresh={() => {
            organization.refetch();
            liveSalesAnalytics.refetch();
          }}
          emptyMessage="No open sales orders found in the live database."
        />
        {!organization.loading &&
        !liveSalesAnalytics.loading &&
        !organization.error &&
        liveSalesAnalytics.data ? (
          <div className="mt-3 rounded-xl border border-[#D5CEA3]/70 bg-[#FAF8F2] p-3 dark:border-[#4A382C] dark:bg-[#2B2019]">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-[#BDB5AA]">
              Open sales orders · Live database count
            </p>
            <p className="mt-1 text-2xl font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              {liveSalesAnalytics.data.counts.openSalesOrders}
            </p>
          </div>
        ) : null}
      </section>

      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        The live snapshot above reads the organization’s current open sales-order count. Revenue, customer, fulfillment and chart metrics below still use browser-only demo records; no verified sales analytics endpoint supplies those aggregates.
      </div>

      {/* Date Range Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "7d", label: "Last 7 days" },
            { id: "30d", label: "Last 30 days" },
            { id: "90d", label: "Last 90 days" },
            { id: "custom", label: "Custom range" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setRange(item.id as DateRangePreset)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                range === item.id
                  ? "bg-[#3C2A21] text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
                  : "bg-[#FAF8F2] text-[#6E5D53] hover:bg-[#EFEBD6] dark:bg-[#2B2019] dark:text-[#BDB5AA]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {range === "custom" && (
          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2.5 py-1 text-[#1A120B] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
            />
            <span className="text-[#6E5D53]">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2.5 py-1 text-[#1A120B] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
            />
          </div>
        )}
      </div>

      {/* 8 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/dashboard/sales-manager/reports" className="block">
          <KpiCard
            title="Total Sales"
            value={formatCentsCompact(totalSalesCents)}
            icon={DollarSign}
            subtitle={`${filteredOrders.filter((o) => o.status !== "Cancelled").length} active orders`}
          />
        </Link>
        <Link href="/dashboard/sales-manager/orders" className="block">
          <KpiCard
            title="Total Orders"
            value={String(filteredOrders.length)}
            icon={ShoppingBag}
            subtitle="In selected period"
          />
        </Link>
        <Link href="/dashboard/sales-manager/orders" className="block">
          <KpiCard
            title="Pending Orders"
            value={String(pendingOrdersCount)}
            icon={Clock}
            subtitle="Awaiting confirmation"
          />
        </Link>
        <Link href="/dashboard/sales-manager/fulfillment" className="block">
          <KpiCard
            title="Awaiting Fulfillment"
            value={String(awaitingFulfillmentCount)}
            icon={PackageCheck}
            subtitle="Reserved for warehouse"
          />
        </Link>
        <Link href="/dashboard/sales-manager/fulfillment" className="block">
          <KpiCard
            title="Partially Fulfilled"
            value={String(partialCount)}
            icon={PackageCheck}
            subtitle="Split shipments active"
          />
        </Link>
        <Link href="/dashboard/sales-manager/fulfillment" className="block">
          <KpiCard
            title="Dispatched Orders"
            value={String(dispatchedCount)}
            icon={Truck}
            subtitle="Shipped to customers"
          />
        </Link>
        <Link href="/dashboard/sales-manager/customers" className="block">
          <KpiCard
            title="Active Customers"
            value={String(activeCustomersCount)}
            icon={Users}
            subtitle={`${customers.length} total accounts`}
          />
        </Link>
        <Link href="/dashboard/sales-manager/returns" className="block">
          <KpiCard
            title="Pending Sales Returns"
            value={String(pendingReturnsCount)}
            icon={RotateCcw}
            subtitle="Inspection / coordination"
          />
        </Link>
      </div>

      {/* 4 Recharts Visualizations */}
      <div className="grid gap-5 lg:grid-cols-2">
        <MonthlySalesTrendChart data={trendData} />
        <OrdersByStatusChart data={statusChartData} />
        <TopSellingProductsChart data={topProductsData} />
        <SalesByWarehouseChart data={warehouseSalesData} />
      </div>

      {/* Operational Tables */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Recent Sales Orders */}
        <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                Recent Sales Orders
              </h2>
              <p className="text-xs text-[#6E5D53] dark:text-[#BDB5AA]">
                Latest customer orders and reservation states
              </p>
            </div>
            <input
              type="text"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Filter orders..."
              className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2.5 py-1 text-xs text-[#1A120B] outline-none dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D5CEA3]/70 text-[#6E5D53] dark:border-[#4A382C] dark:text-[#BDB5AA]">
                  <th className="pb-2 font-semibold">Order</th>
                  <th className="pb-2 font-semibold">Customer</th>
                  <th className="pb-2 font-semibold text-right">Total</th>
                  <th className="pb-2 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40 dark:divide-[#4A382C]/60">
                {recentOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#FAF8F2] dark:hover:bg-[#2B2019]">
                    <td className="py-2.5 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                      <Link
                        href={`/dashboard/sales-manager/orders/${o.id}`}
                        className="hover:underline"
                      >
                        {o.orderNumber}
                      </Link>
                    </td>
                    <td className="py-2.5 text-[#5C4B42] dark:text-[#BDB5AA]">
                      {getCustomerName(o.customerId)}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                      {formatCents(computeOrderTotalsCents(o).grandTotalCents)}
                    </td>
                    <td className="py-2.5 text-right">
                      <StatusBadge status={o.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Orders Awaiting Fulfillment */}
        <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                Orders Awaiting Fulfillment
              </h2>
              <p className="text-xs text-[#6E5D53] dark:text-[#BDB5AA]">
                Warehouse execution progress (read-only)
              </p>
            </div>
            <Link
              href="/dashboard/sales-manager/fulfillment"
              className="text-xs font-semibold text-[#3C2A21] hover:underline dark:text-[#D5CEA3]"
            >
              Monitor all
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D5CEA3]/70 text-[#6E5D53] dark:border-[#4A382C] dark:text-[#BDB5AA]">
                  <th className="pb-2 font-semibold">Order</th>
                  <th className="pb-2 font-semibold">Warehouse</th>
                  <th className="pb-2 font-semibold text-right">Dispatched</th>
                  <th className="pb-2 font-semibold text-right">Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40 dark:divide-[#4A382C]/60">
                {awaitingOrders.slice(0, 5).map((o) => (
                  <tr key={o.id} className="hover:bg-[#FAF8F2] dark:hover:bg-[#2B2019]">
                    <td className="py-2.5 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                      {o.orderNumber}
                    </td>
                    <td className="py-2.5 text-[#5C4B42] dark:text-[#BDB5AA]">
                      {getWarehouseName(o.warehouseId)}
                    </td>
                    <td className="py-2.5 text-right font-medium text-[#1A120B] dark:text-[#F8F5ED]">
                      {computeOrderDispatchedUnits(o)} / {computeOrderTotalUnits(o)}
                    </td>
                    <td className="py-2.5 text-right">
                      <StatusBadge status={o.fulfillmentStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Customer Activity */}
        <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Recent Customer Activity
            </h2>
            <Link
              href="/dashboard/sales-manager/customers"
              className="text-xs font-semibold text-[#3C2A21] hover:underline dark:text-[#D5CEA3]"
            >
              View customers
            </Link>
          </div>
          <div className="space-y-2.5 text-xs">
            {customers.slice(0, 4).map((cust) => {
              const custOrders = orders.filter((o) => o.customerId === cust.id);
              const latest = custOrders[0];
              return (
                <div
                  key={cust.id}
                  className="flex items-center justify-between rounded-xl border border-[#D5CEA3]/60 bg-[#FAF8F2] px-3.5 py-2.5 dark:border-[#4A382C] dark:bg-[#2B2019]"
                >
                  <div>
                    <p className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                      {cust.name} · {cust.company}
                    </p>
                    <p className="text-[11px] text-[#6E5D53] dark:text-[#BDB5AA]">
                      {custOrders.length} orders · Last:{" "}
                      {latest ? latest.orderDate : "No orders yet"}
                    </p>
                  </div>
                  <StatusBadge status={cust.status} />
                </div>
              );
            })}
          </div>
        </div>

        {/* Sales Returns Requiring Attention */}
        <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Sales Returns Requiring Attention
            </h2>
            <Link
              href="/dashboard/sales-manager/returns"
              className="text-xs font-semibold text-[#3C2A21] hover:underline dark:text-[#D5CEA3]"
            >
              View returns
            </Link>
          </div>
          <div className="space-y-2.5 text-xs">
            {returns.map((ret) => (
              <div
                key={ret.id}
                className="flex items-center justify-between rounded-xl border border-[#D5CEA3]/60 bg-[#FAF8F2] px-3.5 py-2.5 dark:border-[#4A382C] dark:bg-[#2B2019]"
              >
                <div>
                  <p className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                    {ret.returnNumber} ({ret.orderNumber})
                  </p>
                  <p className="text-[11px] text-[#6E5D53] dark:text-[#BDB5AA]">
                    {getProductName(ret.productId)} · {ret.requestedQty} units ·{" "}
                    {ret.disposition}
                  </p>
                </div>
                <StatusBadge status={ret.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
