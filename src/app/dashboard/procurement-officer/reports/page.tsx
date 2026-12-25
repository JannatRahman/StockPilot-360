"use client";

import React, { useMemo, useState } from "react";
import { BarChart3, Download } from "lucide-react";
import {
  MonthlySpendTrendChart,
  OnTimeDeliveryChart,
  SupplierSpendBarChart,
} from "@/components/dashboards/procurement-officer/ProcurementCharts";
import { useProcurement } from "@/components/dashboards/procurement-officer/ProcurementContext";
import { KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { PROCUREMENT_MONTHLY_TRENDS } from "@/data/procurement-officer/workspace";
import {
  computePoTotalCents,
  computeReturnTotalCents,
  computeSupplierPerformance,
  exportToCsv,
  formatCents,
} from "@/lib/procurement-officer/calculations";

export default function ProcurementReportsPage() {
  const {
    suppliers,
    purchaseOrders,
    grns,
    returns,
    getSupplierName,
    getWarehouseName,
    notify,
  } = useProcurement();

  const [tab, setTab] = useState<"summary" | "suppliers" | "history" | "returns">("summary");

  const supplierMetrics = useMemo(
    () =>
      suppliers.map((s) => ({
        supplier: s,
        metrics: computeSupplierPerformance(s, purchaseOrders, grns, returns),
      })),
    [suppliers, purchaseOrders, grns, returns]
  );

  const supplierSpendData = useMemo(
    () =>
      supplierMetrics
        .filter((m) => m.metrics.totalSpendCents > 0)
        .map((m) => ({
          supplier: m.supplier.name,
          spendCents: m.metrics.totalSpendCents,
        }))
        .sort((a, b) => b.spendCents - a.spendCents),
    [supplierMetrics]
  );

  const totalSpendCents = purchaseOrders
    .filter((p) => p.status !== "Cancelled")
    .reduce((s, p) => s + computePoTotalCents(p), 0);

  const handleExportCsv = () => {
    if (tab === "suppliers") {
      exportToCsv(
        "procurement-supplier-performance.csv",
        ["Code", "Supplier", "Status", "PO Count", "Total Spend ($)", "On-Time %", "Quality %", "Returns"],
        supplierMetrics.map(({ supplier, metrics }) => [
          supplier.code,
          supplier.name,
          supplier.status,
          metrics.totalPos,
          (metrics.totalSpendCents / 100).toFixed(2),
          metrics.onTimeRatePercent !== null ? `${metrics.onTimeRatePercent}%` : "N/A",
          metrics.qualityAcceptancePercent !== null ? `${metrics.qualityAcceptancePercent}%` : "N/A",
          metrics.returnCount,
        ])
      );
    } else if (tab === "returns") {
      exportToCsv(
        "procurement-returns-report.csv",
        ["Return #", "PO #", "Supplier", "Warehouse", "Date", "Status", "Value ($)"],
        returns.map((r) => [
          r.returnNumber,
          r.poNumber,
          getSupplierName(r.supplierId),
          getWarehouseName(r.warehouseId),
          r.requestedDate,
          r.status,
          (computeReturnTotalCents(r) / 100).toFixed(2),
        ])
      );
    } else {
      exportToCsv(
        "procurement-purchase-orders.csv",
        ["PO #", "Supplier", "Warehouse", "Order Date", "Expected Date", "Status", "Total ($)"],
        purchaseOrders.map((po) => [
          po.poNumber,
          getSupplierName(po.supplierId),
          getWarehouseName(po.warehouseId),
          po.orderDate,
          po.expectedDeliveryDate,
          po.status,
          (computePoTotalCents(po) / 100).toFixed(2),
        ])
      );
    }
    notify("CSV report exported from current local dataset.");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Procurement Reports"
        description="Analyze purchase spend, supplier on-time delivery, order history, and purchase returns."
        badge="Analytics & CSV"
        actions={
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#112D4E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1a3d66]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="Committed Spend"
          value={formatCents(totalSpendCents)}
          icon={BarChart3}
          subtitle="Non-cancelled purchase orders"
        />
        <KpiCard
          title="Completed GRNs"
          value={String(grns.length)}
          icon={BarChart3}
          subtitle="Verified warehouse receipts"
        />
        <KpiCard
          title="Return Claims Value"
          value={formatCents(returns.reduce((s, r) => s + computeReturnTotalCents(r), 0))}
          icon={BarChart3}
          subtitle={`${returns.length} RMA records`}
        />
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#DBE2EF] bg-white p-3 shadow-xs">
        {[
          { id: "summary", label: "Purchase Summary" },
          { id: "suppliers", label: "Supplier Performance" },
          { id: "history", label: "Purchase History" },
          { id: "returns", label: "Purchase Returns" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === item.id
                ? "bg-[#112D4E] text-white"
                : "bg-[#F8FAFD] text-slate-600 hover:bg-[#DBE2EF]/50"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "summary" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <MonthlySpendTrendChart data={PROCUREMENT_MONTHLY_TRENDS} />
          <OnTimeDeliveryChart data={PROCUREMENT_MONTHLY_TRENDS} />
          <div className="lg:col-span-2">
            <SupplierSpendBarChart data={supplierSpendData} />
          </div>
        </div>
      )}

      {tab === "suppliers" && (
        <div className="overflow-hidden rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">POs</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Spend</th>
                  <th className="px-4 py-3 font-semibold text-right">On-Time Rate</th>
                  <th className="px-4 py-3 font-semibold text-right">Quality Acceptance</th>
                  <th className="px-4 py-3 font-semibold text-right">Returns</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {supplierMetrics.map(({ supplier, metrics }) => (
                  <tr key={supplier.id} className="hover:bg-[#F8FAFD]">
                    <td className="px-4 py-3 font-semibold text-[#112D4E]">{supplier.name}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={supplier.status} />
                    </td>
                    <td className="px-4 py-3 text-right">{metrics.totalPos}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#112D4E]">
                      {formatCents(metrics.totalSpendCents)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {metrics.onTimeRatePercent !== null ? `${metrics.onTimeRatePercent}%` : "N/A"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {metrics.qualityAcceptancePercent !== null
                        ? `${metrics.qualityAcceptancePercent}%`
                        : "N/A"}
                    </td>
                    <td className="px-4 py-3 text-right">{metrics.returnCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "history" && (
        <div className="overflow-hidden rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">PO #</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold">Order Date</th>
                  <th className="px-4 py-3 font-semibold text-right">Total</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchaseOrders.map((po) => (
                  <tr key={po.id} className="hover:bg-[#F8FAFD]">
                    <td className="px-4 py-3 font-semibold text-[#112D4E]">{po.poNumber}</td>
                    <td className="px-4 py-3 text-slate-700">{getSupplierName(po.supplierId)}</td>
                    <td className="px-4 py-3 text-slate-600">{getWarehouseName(po.warehouseId)}</td>
                    <td className="px-4 py-3 text-slate-600">{po.orderDate}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#112D4E]">
                      {formatCents(computePoTotalCents(po))}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={po.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "returns" && (
        <div className="overflow-hidden rounded-xl border border-[#DBE2EF] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE2EF] bg-[#F8FAFD] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Return #</th>
                  <th className="px-4 py-3 font-semibold">PO #</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold text-right">Value</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {returns.map((ret) => (
                  <tr key={ret.id} className="hover:bg-[#F8FAFD]">
                    <td className="px-4 py-3 font-semibold text-[#112D4E]">{ret.returnNumber}</td>
                    <td className="px-4 py-3 text-[#3F72AF]">{ret.poNumber}</td>
                    <td className="px-4 py-3 text-slate-700">{getSupplierName(ret.supplierId)}</td>
                    <td className="px-4 py-3 text-slate-600">{ret.requestedDate}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#112D4E]">
                      {formatCents(computeReturnTotalCents(ret))}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={ret.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
