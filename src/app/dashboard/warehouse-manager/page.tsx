"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  ClipboardCheck,
  PackageCheck,
  RotateCcw,
  Truck,
  Warehouse,
} from "lucide-react";
import { useWarehouse } from "@/components/dashboards/warehouse-manager/WarehouseContext";
import {
  PageHeader,
  StatusBadge,
  formatDate,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import { ChartCard } from "@/components/dashboards/super-admin/PlatformCharts";
import { WarehouseDistributionChart } from "@/components/dashboards/inventory-manager/InventoryCharts";
import {
  IncomingOutgoingChart,
  ReceivingDispatchTrendChart,
  TransferActivityChart,
} from "@/components/dashboards/warehouse-manager/WarehouseCharts";
import { calculatePOQuantities } from "@/lib/warehouse-manager/calculations";

const MONTHLY_FLOW = [
  { period: "Jul", received: 210, dispatched: 175 },
  { period: "Aug", received: 245, dispatched: 198 },
  { period: "Sep", received: 260, dispatched: 220 },
  { period: "Oct", received: 290, dispatched: 248 },
  { period: "Nov", received: 315, dispatched: 274 },
  { period: "Dec", received: 342, dispatched: 298 },
];

export default function WarehouseDashboardPage() {
  const {
    warehouses,
    products,
    balances,
    pendingPOs,
    transfers,
    fulfillments,
    stockCounts,
    discrepancies,
    activities,
  } = useWarehouse();

  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [dateRange, setDateRange] = useState<"3m" | "6m">("6m");

  const scopedBalances = useMemo(
    () =>
      warehouseFilter === "all"
        ? balances
        : balances.filter((b) => b.warehouseId === warehouseFilter),
    [balances, warehouseFilter]
  );

  const totalOnHand = useMemo(
    () => scopedBalances.reduce((sum, b) => sum + b.onHandQty, 0),
    [scopedBalances]
  );

  const pendingReceivings = useMemo(
    () =>
      pendingPOs.filter(
        (p) =>
          p.status !== "Received" &&
          (warehouseFilter === "all" || p.warehouseId === warehouseFilter)
      ),
    [pendingPOs, warehouseFilter]
  );

  const pendingTransfers = useMemo(
    () =>
      transfers.filter(
        (t) =>
          (t.status === "Approved" || t.status === "In Transit" || t.status === "Partially Received") &&
          (warehouseFilter === "all" ||
            t.sourceWarehouseId === warehouseFilter ||
            t.destinationWarehouseId === warehouseFilter)
      ),
    [transfers, warehouseFilter]
  );

  const inTransitCount = useMemo(
    () =>
      transfers.filter(
        (t) =>
          t.status === "In Transit" &&
          (warehouseFilter === "all" ||
            t.sourceWarehouseId === warehouseFilter ||
            t.destinationWarehouseId === warehouseFilter)
      ).length,
    [transfers, warehouseFilter]
  );

  const pendingDispatches = useMemo(
    () =>
      fulfillments.filter(
        (f) =>
          f.status !== "Dispatched" &&
          (warehouseFilter === "all" || f.warehouseId === warehouseFilter)
      ),
    [fulfillments, warehouseFilter]
  );

  const pendingCounts = useMemo(
    () =>
      stockCounts.filter(
        (c) =>
          c.status !== "Completed" &&
          (warehouseFilter === "all" || c.warehouseId === warehouseFilter)
      ),
    [stockCounts, warehouseFilter]
  );

  const openDiscrepancies = useMemo(
    () =>
      discrepancies.filter(
        (d) =>
          d.status !== "Resolved" &&
          (warehouseFilter === "all" || d.warehouseId === warehouseFilter)
      ),
    [discrepancies, warehouseFilter]
  );

  const warehouseDistData = useMemo(
    () =>
      warehouses.map((w) => {
        const whBal = balances.filter((b) => b.warehouseId === w.id);
        return {
          name: w.code,
          units: whBal.reduce((s, b) => s + b.onHandQty, 0),
          valueDollars: 0,
        };
      }),
    [warehouses, balances]
  );

  const transferChartData = useMemo(
    () => [
      {
        label: "Approved",
        count: transfers.filter((t) => t.status === "Approved").length,
      },
      {
        label: "In Transit",
        count: transfers.filter((t) => t.status === "In Transit").length,
      },
      {
        label: "Discrepancy",
        count: transfers.filter((t) => t.status === "Discrepancy").length,
      },
      {
        label: "Completed",
        count: transfers.filter((t) => t.status === "Completed").length,
      },
    ],
    [transfers]
  );

  const flowSeries = useMemo(
    () => (dateRange === "3m" ? MONTHLY_FLOW.slice(-3) : MONTHLY_FLOW),
    [dateRange]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warehouse Dashboard"
        description="Monitor warehouse operations, receiving, transfers, fulfillment, and stock accuracy."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by date range"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as "3m" | "6m")}
              className="rounded-lg border border-[#DBE2EF] bg-white px-3 py-2 text-xs font-medium text-[#112D4E]"
            >
              <option value="6m">Last 6 Months</option>
              <option value="3m">Last 3 Months</option>
            </select>
            <select
              aria-label="Filter by warehouse"
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="rounded-lg border border-[#DBE2EF] bg-white px-3 py-2 text-xs font-medium text-[#112D4E]"
            >
              <option value="all">All Assigned Warehouses</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setWarehouseFilter("all");
                setDateRange("6m");
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DBE2EF] bg-white px-2.5 py-2 text-xs font-medium text-[#112D4E] hover:bg-[#F8FAFD]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        }
      />

      {/* Quick Actions */}
      <section className="rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#112D4E]">Quick Actions</h2>
            <p className="text-xs text-slate-500">
              Jump directly to active warehouse floor queues.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/warehouse-manager/receiving"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#112D4E] px-3 py-2 text-xs font-medium text-white hover:bg-[#3F72AF]"
            >
              <PackageCheck className="h-3.5 w-3.5" />
              Receive Goods
            </Link>
            <Link
              href="/dashboard/warehouse-manager/transfers"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2 text-xs font-medium text-[#112D4E] hover:bg-[#DBE2EF]/50"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-[#3F72AF]" />
              Incoming Transfers
            </Link>
            <Link
              href="/dashboard/warehouse-manager/stock-counts"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2 text-xs font-medium text-[#112D4E] hover:bg-[#DBE2EF]/50"
            >
              <ClipboardCheck className="h-3.5 w-3.5 text-[#3F72AF]" />
              Start Stock Count
            </Link>
            <Link
              href="/dashboard/warehouse-manager/dispatch"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2 text-xs font-medium text-[#112D4E] hover:bg-[#DBE2EF]/50"
            >
              <Truck className="h-3.5 w-3.5 text-[#3F72AF]" />
              Pending Dispatches
            </Link>
          </div>
        </div>
      </section>

      {/* 8 Clickable KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/dashboard/warehouse-manager/warehouses" className="block">
          <div className="rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Assigned Warehouses
                </p>
                <p className="mt-2 text-2xl font-bold text-[#112D4E]">
                  {warehouses.length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#DBE2EF]/60 text-[#3F72AF]">
                <Warehouse className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">Active hubs under management</p>
          </div>
        </Link>

        <Link href="/dashboard/warehouse-manager/inventory" className="block">
          <div className="rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Total Warehouse Stock
                </p>
                <p className="mt-2 text-2xl font-bold text-[#112D4E]">
                  {formatNumber(totalOnHand)}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#DBE2EF]/60 text-[#3F72AF]">
                <Boxes className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">On-hand units in assigned hubs</p>
          </div>
        </Link>

        <Link href="/dashboard/warehouse-manager/receiving" className="block">
          <div className="rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Pending Receivings
                </p>
                <p className="mt-2 text-2xl font-bold text-[#112D4E]">
                  {pendingReceivings.length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#DBE2EF]/60 text-[#3F72AF]">
                <PackageCheck className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">POs awaiting dock receipt</p>
          </div>
        </Link>

        <Link href="/dashboard/warehouse-manager/transfers" className="block">
          <div className="rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Pending Transfers
                </p>
                <p className="mt-2 text-2xl font-bold text-[#112D4E]">
                  {pendingTransfers.length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#DBE2EF]/60 text-[#3F72AF]">
                <ArrowLeftRight className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {inTransitCount} currently in transit
            </p>
          </div>
        </Link>

        <Link href="/dashboard/warehouse-manager/dispatch" className="block">
          <div className="rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Pending Dispatches
                </p>
                <p className="mt-2 text-2xl font-bold text-[#112D4E]">
                  {pendingDispatches.length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#DBE2EF]/60 text-[#3F72AF]">
                <Truck className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">Orders in picking/packing/dock</p>
          </div>
        </Link>

        <Link href="/dashboard/warehouse-manager/stock-counts" className="block">
          <div className="rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Pending Stock Counts
                </p>
                <p className="mt-2 text-2xl font-bold text-[#112D4E]">
                  {pendingCounts.length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#DBE2EF]/60 text-[#3F72AF]">
                <ClipboardCheck className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">Scheduled & active counts</p>
          </div>
        </Link>

        <Link href="/dashboard/warehouse-manager/discrepancies" className="block">
          <div className="rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Open Discrepancies
                </p>
                <p className="mt-2 text-2xl font-bold text-rose-600">
                  {openDiscrepancies.length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">Receiving, transfer & count</p>
          </div>
        </Link>

        <Link href="/dashboard/warehouse-manager/reports" className="block">
          <div className="rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs hover:shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  In-Transit Transfers
                </p>
                <p className="mt-2 text-2xl font-bold text-[#3F72AF]">
                  {inTransitCount}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#DBE2EF]/60 text-[#3F72AF]">
                <Activity className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">Awaiting destination receipt</p>
          </div>
        </Link>
      </section>

      {/* Charts */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Stock Distribution by Warehouse" subtitle="On-hand units across assigned hubs">
          <WarehouseDistributionChart data={warehouseDistData} />
        </ChartCard>
        <ChartCard title="Incoming vs Outgoing Stock" subtitle="Monthly received vs dispatched units">
          <IncomingOutgoingChart data={flowSeries} />
        </ChartCard>
        <ChartCard title="Warehouse Transfer Activity" subtitle="Transfers by operational status">
          <TransferActivityChart data={transferChartData} />
        </ChartCard>
        <ChartCard title="Receiving & Dispatch Volume" subtitle="Operational throughput trends">
          <ReceivingDispatchTrendChart data={flowSeries} />
        </ChartCard>
      </section>

      {/* Pending Receivings + Pending Dispatches */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#DBE2EF] px-5 py-4">
            <h2 className="text-sm font-semibold text-[#112D4E]">
              Pending Receivings
            </h2>
            <Link
              href="/dashboard/warehouse-manager/receiving"
              className="text-xs font-medium text-[#3F72AF] hover:underline"
            >
              Open Receiving
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">PO</th>
                  <th className="px-3 py-3 font-medium">Supplier</th>
                  <th className="px-3 py-3 font-medium">Warehouse</th>
                  <th className="px-3 py-3 font-medium">Outstanding</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE2EF]/70">
                {pendingReceivings.map((po) => {
                  const q = calculatePOQuantities(po);
                  const wh = warehouses.find((w) => w.id === po.warehouseId);
                  return (
                    <tr key={po.id} className="hover:bg-[#F8FAFD]">
                      <td className="px-4 py-3 font-mono font-semibold text-[#112D4E]">
                        {po.poNumber}
                      </td>
                      <td className="px-3 py-3 text-slate-700">{po.supplier}</td>
                      <td className="px-3 py-3 text-slate-600">{wh?.code}</td>
                      <td className="px-3 py-3 font-semibold text-[#112D4E]">
                        {q.outstanding} / {q.ordered}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={
                            po.status === "Overdue"
                              ? "suspended"
                              : po.status === "Partially Received"
                              ? "warning"
                              : "trial"
                          }
                          label={po.status}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#DBE2EF] px-5 py-4">
            <h2 className="text-sm font-semibold text-[#112D4E]">
              Pending Fulfillment & Dispatches
            </h2>
            <Link
              href="/dashboard/warehouse-manager/dispatch"
              className="text-xs font-medium text-[#3F72AF] hover:underline"
            >
              Open Dispatch
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Order</th>
                  <th className="px-3 py-3 font-medium">Customer</th>
                  <th className="px-3 py-3 font-medium">Warehouse</th>
                  <th className="px-3 py-3 font-medium">Progress</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE2EF]/70">
                {pendingDispatches.map((f) => {
                  const wh = warehouses.find((w) => w.id === f.warehouseId);
                  return (
                    <tr key={f.id} className="hover:bg-[#F8FAFD]">
                      <td className="px-4 py-3 font-mono font-semibold text-[#112D4E]">
                        {f.orderNumber}
                      </td>
                      <td className="px-3 py-3 text-slate-700">{f.customer}</td>
                      <td className="px-3 py-3 text-slate-600">{wh?.code}</td>
                      <td className="px-3 py-3 font-medium text-[#112D4E]">
                        {f.dispatchedQty} / {f.requiredQty}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status="trial" label={f.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Open Discrepancies + Recent Warehouse Activity */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#112D4E]">
              Open Discrepancies
            </h2>
            <Link
              href="/dashboard/warehouse-manager/discrepancies"
              className="text-xs font-medium text-[#3F72AF] hover:underline"
            >
              Investigate
            </Link>
          </div>
          <div className="space-y-2.5">
            {openDiscrepancies.slice(0, 4).map((d) => {
              const prod = products.find((p) => p.id === d.productId);
              return (
                <div
                  key={d.id}
                  className="rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-[#112D4E]">
                      {d.id} • {d.type}
                    </span>
                    <StatusBadge
                      status={d.severity === "Critical" ? "suspended" : "warning"}
                      label={d.status}
                    />
                  </div>
                  <p className="mt-1 font-medium text-slate-700">
                    {prod?.name} ({d.difference})
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {d.relatedRecord} • {formatDate(d.reportedDate)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-sm font-semibold text-[#112D4E]">
            Recent Warehouse Activity
          </h2>
          <div className="space-y-2.5">
            {activities.slice(0, 5).map((act) => {
              const wh = warehouses.find((w) => w.id === act.warehouseId);
              return (
                <div
                  key={act.id}
                  className="flex items-start gap-3 rounded-lg border border-[#DBE2EF]/70 bg-[#F8FAFD] p-3 text-xs"
                >
                  <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3F72AF]" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-[#112D4E]">{act.activity}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {wh?.code} • {act.performedBy} • {act.timestamp}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
