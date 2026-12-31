"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  ClipboardList,
  Clock,
  DollarSign,
  FileText,
  PackageCheck,
  Plus,
  RotateCcw,
} from "lucide-react";
import {
  MonthlySpendTrendChart,
  OnTimeDeliveryChart,
  PoStatusDistributionChart,
  ReturnsTrendBarChart,
  SupplierSpendBarChart,
  WarehouseProcurementBarChart,
} from "@/components/dashboards/procurement-officer/ProcurementCharts";
import { ProcurementLivePanel } from "@/components/dashboards/procurement-officer/ProcurementLivePanel";
import { useProcurement } from "@/components/dashboards/procurement-officer/ProcurementContext";
import { KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { PROCUREMENT_MONTHLY_TRENDS } from "@/data/procurement-officer/workspace";
import {
  computePoAcceptedQty,
  computePoOrderedQty,
  computePoOutstandingQty,
  computePoTotalCents,
  formatCents,
  formatCentsCompact,
  isPoOverdue,
} from "@/lib/procurement-officer/calculations";

export default function ProcurementDashboardPage() {
  const {
    suppliers,
    requisitions,
    purchaseOrders,
    returns,
    warehouses,
    getSupplierName,
    getWarehouseName,
  } = useProcurement();

  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");

  const filteredPos = useMemo(() => {
    return purchaseOrders.filter((po) => {
      if (warehouseFilter !== "all" && po.warehouseId !== warehouseFilter) return false;
      if (supplierFilter !== "all" && po.supplierId !== supplierFilter) return false;
      return true;
    });
  }, [purchaseOrders, warehouseFilter, supplierFilter]);

  const activeSuppliersCount = useMemo(
    () => suppliers.filter((s) => s.status === "Active").length,
    [suppliers]
  );

  const openPos = useMemo(
    () =>
      filteredPos.filter(
        (po) =>
          po.status === "Approved" ||
          po.status === "Sent to Supplier" ||
          po.status === "Partially Received"
      ),
    [filteredPos]
  );

  const pendingRequisitions = useMemo(
    () =>
      requisitions.filter(
        (r) =>
          (r.status === "Pending Approval" || r.status === "Submitted" || r.status === "Approved") &&
          (warehouseFilter === "all" || r.warehouseId === warehouseFilter)
      ),
    [requisitions, warehouseFilter]
  );

  const partiallyReceivedPos = useMemo(
    () => filteredPos.filter((po) => po.status === "Partially Received"),
    [filteredPos]
  );

  const overduePos = useMemo(
    () => filteredPos.filter((po) => isPoOverdue(po)),
    [filteredPos]
  );

  const totalSpendCents = useMemo(
    () =>
      filteredPos
        .filter((po) => po.status !== "Cancelled")
        .reduce((sum, po) => sum + computePoTotalCents(po), 0),
    [filteredPos]
  );

  const openReturnsCount = useMemo(
    () =>
      returns.filter(
        (r) =>
          r.status !== "Completed" &&
          r.status !== "Rejected" &&
          (warehouseFilter === "all" || r.warehouseId === warehouseFilter) &&
          (supplierFilter === "all" || r.supplierId === supplierFilter)
      ).length,
    [returns, warehouseFilter, supplierFilter]
  );

  const awaitingDeliveryUnits = useMemo(
    () => openPos.reduce((sum, po) => sum + computePoOutstandingQty(po), 0),
    [openPos]
  );

  const poStatusData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const po of filteredPos) {
      counts.set(po.status, (counts.get(po.status) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([status, count]) => ({ status, count }));
  }, [filteredPos]);

  const supplierSpendData = useMemo(() => {
    const totals = new Map<string, number>();
    for (const po of filteredPos) {
      if (po.status === "Cancelled") continue;
      const name = getSupplierName(po.supplierId);
      totals.set(name, (totals.get(name) ?? 0) + computePoTotalCents(po));
    }
    return Array.from(totals.entries())
      .map(([supplier, spendCents]) => ({ supplier, spendCents }))
      .sort((a, b) => b.spendCents - a.spendCents)
      .slice(0, 6);
  }, [filteredPos, getSupplierName]);

  const warehouseSpendData = useMemo(() => {
    return warehouses.map((wh) => {
      const whPos = filteredPos.filter((po) => po.warehouseId === wh.id && po.status !== "Cancelled");
      return {
        warehouse: wh.code,
        spendCents: whPos.reduce((sum, po) => sum + computePoTotalCents(po), 0),
        poCount: whPos.length,
      };
    });
  }, [warehouses, filteredPos]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Procurement Dashboard"
        description="Monitor suppliers, purchase requisitions, purchase orders, incoming deliveries, and returns."
        badge="Live API Connected"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/procurement-officer/requisitions"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs font-semibold text-[#1A120B] hover:bg-[#FAF8F2]"
            >
              <Plus className="h-3.5 w-3.5 text-[#3C2A21]" />
              New Requisition
            </Link>
            <Link
              href="/dashboard/procurement-officer/purchase-orders"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#3C2A21]"
            >
              <FileText className="h-3.5 w-3.5" />
              Create Purchase Order
            </Link>
          </div>
        }
      />

      <ProcurementLivePanel />

      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        The live supplier, purchase-order and goods-received counts above come from the selected organization. The detailed KPIs and charts below use browser-only demo procurement records; requisition and supplier-payables metrics are not available from working backend services.
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Destination Warehouse
            </label>
            <select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-1.5 text-xs font-medium text-[#1A120B] outline-none focus:border-[#3C2A21]"
            >
              <option value="all">All Warehouses</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Supplier
            </label>
            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-1.5 text-xs font-medium text-[#1A120B] outline-none focus:border-[#3C2A21]"
            >
              <option value="all">All Suppliers</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        {(warehouseFilter !== "all" || supplierFilter !== "all") && (
          <button
            type="button"
            onClick={() => {
              setWarehouseFilter("all");
              setSupplierFilter("all");
            }}
            className="rounded-lg border border-[#D5CEA3] px-3 py-1.5 text-xs font-medium text-[#3C2A21] hover:bg-[#FAF8F2]"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* 8 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/dashboard/procurement-officer/suppliers" className="block">
          <KpiCard
            title="Active Suppliers"
            value={String(activeSuppliersCount)}
            icon={Building2}
            subtitle={`${suppliers.length} total registered`}
          />
        </Link>
        <Link href="/dashboard/procurement-officer/requisitions" className="block">
          <KpiCard
            title="Pending Requisitions"
            value={String(pendingRequisitions.length)}
            icon={ClipboardList}
            subtitle="Submitted or awaiting PO"
          />
        </Link>
        <Link href="/dashboard/procurement-officer/purchase-orders" className="block">
          <KpiCard
            title="Open Purchase Orders"
            value={String(openPos.length)}
            icon={FileText}
            subtitle={`${awaitingDeliveryUnits} units awaiting receipt`}
          />
        </Link>
        <Link href="/dashboard/procurement-officer/purchase-orders" className="block">
          <KpiCard
            title="Partially Received POs"
            value={String(partiallyReceivedPos.length)}
            icon={PackageCheck}
            subtitle="Active split deliveries"
          />
        </Link>
        <Link href="/dashboard/procurement-officer/goods-received" className="block">
          <KpiCard
            title="Overdue Deliveries"
            value={String(overduePos.length)}
            icon={AlertTriangle}
            subtitle="Past expected delivery date"
            trend={overduePos.length > 0 ? "down" : "neutral"}
            delta={overduePos.length > 0 ? "Action needed" : "On schedule"}
          />
        </Link>
        <Link href="/dashboard/procurement-officer/purchase-orders" className="block">
          <KpiCard
            title="Committed PO Spend"
            value={formatCentsCompact(totalSpendCents)}
            icon={DollarSign}
            subtitle={`${filteredPos.length} purchase orders in scope`}
          />
        </Link>
        <Link href="/dashboard/procurement-officer/returns" className="block">
          <KpiCard
            title="Active Purchase Returns"
            value={String(openReturnsCount)}
            icon={RotateCcw}
            subtitle="Pending or approved RMAs"
          />
        </Link>
        <Link href="/dashboard/procurement-officer/goods-received" className="block">
          <KpiCard
            title="Avg Supplier Lead Time"
            value="6.1 days"
            icon={Clock}
            subtitle="Across active vendor agreements"
          />
        </Link>
      </div>

      {/* Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <MonthlySpendTrendChart data={PROCUREMENT_MONTHLY_TRENDS} />
        <PoStatusDistributionChart data={poStatusData} />
        <SupplierSpendBarChart data={supplierSpendData} />
        <OnTimeDeliveryChart data={PROCUREMENT_MONTHLY_TRENDS} />
        <WarehouseProcurementBarChart data={warehouseSpendData} />
        <ReturnsTrendBarChart data={PROCUREMENT_MONTHLY_TRENDS} />
      </div>

      {/* Operational Tables */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Recent Purchase Orders */}
        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1A120B]">Recent Purchase Orders</h2>
              <p className="text-xs text-slate-500">Latest vendor orders and receiving progress</p>
            </div>
            <Link
              href="/dashboard/procurement-officer/purchase-orders"
              className="text-xs font-semibold text-[#3C2A21] hover:underline"
            >
              View all
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D5CEA3] text-slate-500">
                  <th className="pb-2 font-semibold">PO #</th>
                  <th className="pb-2 font-semibold">Supplier</th>
                  <th className="pb-2 font-semibold">Progress</th>
                  <th className="pb-2 font-semibold text-right">Total</th>
                  <th className="pb-2 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPos.slice(0, 6).map((po) => (
                  <tr key={po.id} className="hover:bg-[#FAF8F2]">
                    <td className="py-2.5 font-semibold text-[#1A120B]">{po.poNumber}</td>
                    <td className="py-2.5 text-slate-700">{getSupplierName(po.supplierId)}</td>
                    <td className="py-2.5 text-slate-600">
                      {computePoAcceptedQty(po)} / {computePoOrderedQty(po)} units
                    </td>
                    <td className="py-2.5 text-right font-medium text-[#1A120B]">
                      {formatCents(computePoTotalCents(po))}
                    </td>
                    <td className="py-2.5 text-right">
                      <StatusBadge status={po.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Expected & Overdue Deliveries */}
        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1A120B]">Expected & Overdue Deliveries</h2>
              <p className="text-xs text-slate-500">Incoming shipments coordinated with warehouses</p>
            </div>
            <Link
              href="/dashboard/procurement-officer/goods-received"
              className="text-xs font-semibold text-[#3C2A21] hover:underline"
            >
              Monitor receiving
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D5CEA3] text-slate-500">
                  <th className="pb-2 font-semibold">PO #</th>
                  <th className="pb-2 font-semibold">Warehouse</th>
                  <th className="pb-2 font-semibold">Expected</th>
                  <th className="pb-2 font-semibold text-right">Outstanding</th>
                  <th className="pb-2 font-semibold text-right">Schedule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {openPos.slice(0, 6).map((po) => {
                  const overdue = isPoOverdue(po);
                  return (
                    <tr key={po.id} className="hover:bg-[#FAF8F2]">
                      <td className="py-2.5 font-semibold text-[#1A120B]">{po.poNumber}</td>
                      <td className="py-2.5 text-slate-700">{getWarehouseName(po.warehouseId)}</td>
                      <td className="py-2.5 text-slate-600">{po.expectedDeliveryDate}</td>
                      <td className="py-2.5 text-right font-medium text-[#1A120B]">
                        {computePoOutstandingQty(po)} units
                      </td>
                      <td className="py-2.5 text-right">
                        <StatusBadge status={overdue ? "Overdue" : "Scheduled"} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
