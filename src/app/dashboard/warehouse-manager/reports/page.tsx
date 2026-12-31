"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Download,
  PackageCheck,
  Truck,
  Warehouse,
  X,
} from "lucide-react";
import { useWarehouse } from "@/components/dashboards/warehouse-manager/WarehouseContext";
import {
  KpiCard,
  PageHeader,
  StatusBadge,
  formatDate,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import { exportToCsv } from "@/lib/inventory-manager/calculations";
import { calculateCountDiscrepancies } from "@/lib/warehouse-manager/calculations";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

interface LiveWarehouseReport { id: string; code: string; name: string; quantity: string; reservedQuantity: string; availableQuantity: string }
interface LiveReportPage { items: LiveWarehouseReport[]; total: number }
interface LiveMovementReport { id: string; type: string; direction: string; quantity: string; productName: string; warehouseName: string; occurredAt: string }
interface LiveMovementPage { items: LiveMovementReport[]; total: number }

type WarehouseReportTab =
  | "summary"
  | "receiving"
  | "transfers"
  | "dispatch"
  | "counts";

export default function WarehouseReportsPage() {
  const organization = useOrganization();
  const liveWarehouses = useLiveApiQuery<LiveReportPage>(organization.organizationId ? `/api/v1/reports/inventory/warehouses?organizationId=${encodeURIComponent(organization.organizationId)}&includeZero=true&page=1&pageSize=100` : null);
  const liveBalances = useLiveApiQuery<LiveReportPage>(organization.organizationId ? `/api/v1/reports/inventory/balances?organizationId=${encodeURIComponent(organization.organizationId)}&includeZero=true&page=1&pageSize=100` : null);
  const liveMovements = useLiveApiQuery<LiveMovementPage>(organization.organizationId ? `/api/v1/reports/inventory/movements?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=100` : null);
  const {
    warehouses,
    products,
    balances,
    grns,
    transfers,
    fulfillments,
    stockCounts,
    discrepancies,
  } = useWarehouse();

  const [tab, setTab] = useState<WarehouseReportTab>("summary");
  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [feedback, setFeedback] = useState<string | null>(null);

  const summary = useMemo(() => {
    const scBal =
      warehouseFilter === "all"
        ? balances
        : balances.filter((b) => b.warehouseId === warehouseFilter);
    const scGrn =
      warehouseFilter === "all"
        ? grns
        : grns.filter((g) => g.warehouseId === warehouseFilter);
    const scFul =
      warehouseFilter === "all"
        ? fulfillments
        : fulfillments.filter((f) => f.warehouseId === warehouseFilter);

    return {
      warehouses: warehouses.length,
      onHand: scBal.reduce((s, b) => s + b.onHandQty, 0),
      received: scGrn.reduce((s, g) => s + g.acceptedQty, 0),
      dispatched: scFul.reduce((s, f) => s + f.dispatchedQty, 0),
      completedTransfers: transfers.filter((t) => t.status === "Completed")
        .length,
      openDiscrepancies: discrepancies.filter((d) => d.status !== "Resolved")
        .length,
      completedCounts: stockCounts.filter((c) => c.status === "Completed")
        .length,
    };
  }, [
    warehouses,
    balances,
    grns,
    fulfillments,
    transfers,
    discrepancies,
    stockCounts,
    warehouseFilter,
  ]);

  const handleExport = () => {
    if (tab === "receiving") {
      exportToCsv(
        "warehouse-receiving-report.csv",
        ["GRN", "PO", "Supplier", "Accepted", "Damaged", "Rejected", "Date"],
        grns.map((g) => [
          g.grnNumber,
          g.poNumber,
          g.supplier,
          g.acceptedQty,
          g.damagedQty,
          g.rejectedQty,
          g.receivedDate,
        ])
      );
    } else if (tab === "transfers") {
      exportToCsv(
        "warehouse-transfer-report.csv",
        ["Transfer ID", "Source", "Destination", "Dispatched", "Accepted", "Status"],
        transfers.map((t) => [
          t.id,
          t.sourceWarehouseId,
          t.destinationWarehouseId,
          t.dispatchedQty,
          t.receivedAcceptedQty,
          t.status,
        ])
      );
    } else {
      exportToCsv(
        "warehouse-summary-report.csv",
        ["Warehouse", "Code", "On-Hand Units"],
        warehouses.map((w) => [
          w.name,
          w.code,
          balances
            .filter((b) => b.warehouseId === w.id)
            .reduce((s, b) => s + b.onHandQty, 0),
        ])
      );
    }
    setFeedback(`Exported "${tab}" warehouse report to CSV.`);
  };

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-xl border border-emerald-200 bg-white p-4 shadow-xs">
        <div><h2 className="text-sm font-semibold text-[#1A120B]">Live inventory report data</h2><p className="text-xs text-slate-600">Values below come from organization-scoped inventory report endpoints.</p></div>
        <LiveDataStatusStrip label="warehouse report" loading={organization.loading || liveWarehouses.loading} error={organization.error || liveWarehouses.error} empty={!organization.loading && !liveWarehouses.loading && !organization.error && !liveWarehouses.error && (liveWarehouses.data?.total ?? 0) === 0} organizationName={organization.organization?.name} onRefresh={() => { organization.refetch(); liveWarehouses.refetch(); liveBalances.refetch(); liveMovements.refetch(); }} emptyMessage="No warehouse report records are available." />
        {!liveWarehouses.loading && !liveWarehouses.error && liveWarehouses.data ? <div className="grid gap-3 sm:grid-cols-3"><KpiCard title="Reported Warehouses" value={liveWarehouses.data.total} icon={Warehouse} /><KpiCard title="Balance Rows" value={liveBalances.data?.total ?? "—"} icon={Boxes} /><KpiCard title="Movement Rows" value={liveMovements.data?.total ?? "—"} icon={ArrowLeftRight} /></div> : null}
        {!liveWarehouses.loading && !liveWarehouses.error && liveWarehouses.data?.items.length ? <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="border-b bg-[#FAF8F2] text-slate-500"><tr><th className="p-2">Warehouse</th><th className="p-2">Quantity</th><th className="p-2">Reserved</th><th className="p-2">Available</th></tr></thead><tbody>{liveWarehouses.data.items.map((item) => <tr key={item.id} className="border-b"><td className="p-2">{item.name} ({item.code})</td><td className="p-2">{item.quantity}</td><td className="p-2">{item.reservedQuantity}</td><td className="p-2">{item.availableQuantity}</td></tr>)}</tbody></table></div> : null}
        {liveMovements.data?.items.length ? <p className="text-xs text-slate-600">Recent movement records: {liveMovements.data.items.slice(0, 3).map((item) => `${item.productName} ${item.direction.toLowerCase()} ${item.quantity} at ${item.warehouseName}`).join("; ")}</p> : null}
      </section>
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">The legacy operational panels below use dashboard demo fixtures. They are shown separately and are not live organization reports.</p>
      <PageHeader
        title="Warehouse Operational Reports"
        description="Operational reporting for receiving, transfers, order dispatch, and physical stock counts."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by warehouse"
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs font-medium text-[#1A120B]"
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
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        }
      />

      {feedback ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <KpiCard title="Assigned Hubs" value={summary.warehouses} icon={Warehouse} />
        <KpiCard title="On-Hand Stock" value={formatNumber(summary.onHand)} icon={Boxes} />
        <KpiCard title="Accepted Received" value={formatNumber(summary.received)} icon={PackageCheck} />
        <KpiCard title="Dispatched Units" value={formatNumber(summary.dispatched)} icon={Truck} />
        <KpiCard title="Completed Transfers" value={summary.completedTransfers} icon={ArrowLeftRight} />
        <KpiCard title="Completed Counts" value={summary.completedCounts} icon={ClipboardCheck} />
        <KpiCard title="Open Discrepancies" value={summary.openDiscrepancies} icon={AlertTriangle} />
      </section>

      <div className="flex flex-wrap gap-2 border-b border-[#D5CEA3] pb-3">
        {(
          [
            { id: "summary", label: "Warehouse Summary" },
            { id: "receiving", label: "Receiving Report" },
            { id: "transfers", label: "Transfer Report" },
            { id: "dispatch", label: "Dispatch Report" },
            { id: "counts", label: "Stock Count Report" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium ${
              tab === t.id
                ? "bg-[#1A120B] text-white"
                : "border border-[#D5CEA3] bg-white text-[#1A120B]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
        <div className="overflow-x-auto">
          {tab === "summary" ? (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Warehouse</th>
                  <th className="px-3 py-3 font-medium">Code</th>
                  <th className="px-3 py-3 font-medium">SKU Records</th>
                  <th className="px-4 py-3 font-medium">On-Hand Units</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {warehouses.map((w) => {
                  const whBal = balances.filter((b) => b.warehouseId === w.id);
                  return (
                    <tr key={w.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3 font-semibold text-[#1A120B]">
                        {w.name}
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-600">
                        {w.code}
                      </td>
                      <td className="px-3 py-3">{whBal.length}</td>
                      <td className="px-4 py-3 font-bold text-[#1A120B]">
                        {formatNumber(
                          whBal.reduce((s, b) => s + b.onHandQty, 0)
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : tab === "receiving" ? (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">GRN</th>
                  <th className="px-3 py-3 font-medium">PO</th>
                  <th className="px-3 py-3 font-medium">Supplier</th>
                  <th className="px-3 py-3 font-medium">Accepted / Dmg / Rej</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {grns.map((g) => (
                  <tr key={g.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#1A120B]">
                      {g.grnNumber}
                    </td>
                    <td className="px-3 py-3 font-mono">{g.poNumber}</td>
                    <td className="px-3 py-3">{g.supplier}</td>
                    <td className="px-3 py-3 font-medium">
                      {g.acceptedQty} / {g.damagedQty} / {g.rejectedQty}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatDate(g.receivedDate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : tab === "transfers" ? (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Transfer</th>
                  <th className="px-3 py-3 font-medium">Route</th>
                  <th className="px-3 py-3 font-medium">Dispatched / Accepted</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {transfers.map((t) => (
                  <tr key={t.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#1A120B]">
                      {t.id}
                    </td>
                    <td className="px-3 py-3">
                      {warehouses.find((w) => w.id === t.sourceWarehouseId)?.code} →{" "}
                      {warehouses.find((w) => w.id === t.destinationWarehouseId)?.code}
                    </td>
                    <td className="px-3 py-3">
                      {t.dispatchedQty} / {t.receivedAcceptedQty}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status="info" label={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : tab === "dispatch" ? (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Order</th>
                  <th className="px-3 py-3 font-medium">Customer</th>
                  <th className="px-3 py-3 font-medium">Product</th>
                  <th className="px-3 py-3 font-medium">Packed / Dispatched</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {fulfillments.map((f) => (
                  <tr key={f.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#1A120B]">
                      {f.orderNumber}
                    </td>
                    <td className="px-3 py-3">{f.customer}</td>
                    <td className="px-3 py-3">
                      {products.find((p) => p.id === f.productId)?.name}
                    </td>
                    <td className="px-3 py-3">
                      {f.packedQty} / {f.dispatchedQty}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status="info" label={f.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Count ID</th>
                  <th className="px-3 py-3 font-medium">Warehouse</th>
                  <th className="px-3 py-3 font-medium">Matched / Variances</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {stockCounts.map((c) => {
                  const st = calculateCountDiscrepancies(c);
                  return (
                    <tr key={c.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3 font-mono font-semibold text-[#1A120B]">
                        {c.id}
                      </td>
                      <td className="px-3 py-3">
                        {warehouses.find((w) => w.id === c.warehouseId)?.name}
                      </td>
                      <td className="px-3 py-3">
                        {st.matched} matched / {st.discrepancies} variance(s)
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status="info" label={c.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
