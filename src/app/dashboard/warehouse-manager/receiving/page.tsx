"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  PackageCheck,
  Search,
  X,
} from "lucide-react";
import { useWarehouse } from "@/components/dashboards/warehouse-manager/WarehouseContext";
import {
  KpiCard,
  PageHeader,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/super-admin/ui";
import {
  calculatePOQuantities,
  validateReceivingBreakdown,
} from "@/lib/warehouse-manager/calculations";
import type {
  GoodsReceivedNote,
  PendingPurchaseOrder,
} from "@/types/warehouse-manager";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

const LIVE_GRN_PAGE_SIZE = 7;

interface LiveGrn {
  id: string;
  grnNumber: string;
  status: string;
  receivedDate: string;
  supplier: { name: string; code: string };
  warehouse: { name: string; code: string };
  purchaseOrder: { poNumber: string } | null;
  itemCount: number;
  items: Array<{
    id: string;
    productSku: string;
    productName: string;
    receivedQty: string;
    invoicedQty: string;
    estimatedUnitCost: string;
    currencyCode: string;
  }>;
}

interface LiveGrnResponse {
  items: LiveGrn[];
  total: number;
  page: number;
  pageSize: number;
}

export default function WarehouseReceivingPage() {
  const organization = useOrganization();
  const liveGrns = useLiveApiQuery<LiveGrnResponse>(
    organization.organizationId
      ? `/api/v1/goods-received-notes?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=${LIVE_GRN_PAGE_SIZE}`
      : null,
  );
  const {
    warehouses,
    locations,
    products,
    pendingPOs,
    grns,
    recordReceiving,
  } = useWarehouse();

  const [tab, setTab] = useState<"pending" | "history">("pending");
  const [search, setSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("all");

  const [activePO, setActivePO] = useState<PendingPurchaseOrder | null>(null);
  const [physicallyReceived, setPhysicallyReceived] = useState("0");
  const [accepted, setAccepted] = useState("0");
  const [damaged, setDamaged] = useState("0");
  const [rejected, setRejected] = useState("0");
  const [locationCode, setLocationCode] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState("");

  const [detailGrn, setDetailGrn] = useState<GoodsReceivedNote | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const summary = useMemo(
    () => ({
      expected: pendingPOs.length,
      pending: pendingPOs.filter((p) => p.status === "Pending").length,
      partial: pendingPOs.filter((p) => p.status === "Partially Received")
        .length,
      received: pendingPOs.filter((p) => p.status === "Received").length,
      overdue: pendingPOs.filter((p) => p.status === "Overdue").length,
      discrepancies: grns.filter((g) => g.damagedQty > 0 || g.rejectedQty > 0)
        .length,
    }),
    [pendingPOs, grns]
  );

  const filteredPOs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pendingPOs.filter((po) => {
      const matchesSearch =
        !q ||
        po.poNumber.toLowerCase().includes(q) ||
        po.supplier.toLowerCase().includes(q);
      const matchesWh =
        warehouseFilter === "all" || po.warehouseId === warehouseFilter;
      return matchesSearch && matchesWh;
    });
  }, [pendingPOs, search, warehouseFilter]);

  const filteredGrns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return grns.filter((g) => {
      const matchesSearch =
        !q ||
        g.grnNumber.toLowerCase().includes(q) ||
        g.poNumber.toLowerCase().includes(q) ||
        g.supplier.toLowerCase().includes(q);
      const matchesWh =
        warehouseFilter === "all" || g.warehouseId === warehouseFilter;
      return matchesSearch && matchesWh;
    });
  }, [grns, search, warehouseFilter]);

  const openReceiveModal = (po: PendingPurchaseOrder) => {
    const q = calculatePOQuantities(po);
    const whLoc = locations.find((l) => l.warehouseId === po.warehouseId);
    setActivePO(po);
    setPhysicallyReceived(String(q.outstanding));
    setAccepted(String(q.outstanding));
    setDamaged("0");
    setRejected("0");
    setLocationCode(whLoc?.code ?? "MAIN-BIN");
    setBatchNumber("");
    setExpiryDate("");
    setNotes("");
    setFormError("");
  };

  const handleReceiveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePO || activePO.items.length === 0) return;

    const item = activePO.items[0];
    const outstanding = item.orderedQty - item.previouslyAcceptedQty;
    const phys = Number(physicallyReceived);
    const acc = Number(accepted);
    const dmg = Number(damaged);
    const rej = Number(rejected);

    const err = validateReceivingBreakdown(phys, acc, dmg, rej, outstanding);
    if (err) {
      setFormError(err);
      return;
    }
    if ((dmg > 0 || rej > 0) && !notes.trim()) {
      setFormError(
        "Notes are required when recording damaged or rejected goods."
      );
      return;
    }

    const created = recordReceiving({
      poId: activePO.id,
      itemId: item.id,
      physicallyReceived: phys,
      accepted: acc,
      damaged: dmg,
      rejected: rej,
      locationCode,
      batchNumber,
      expiryDate,
      notes,
    });

    setActivePO(null);
    if (created) {
      setFeedback(
        `Mock GRN ${created.grnNumber} created for ${created.poNumber} (${created.acceptedQty} accepted entered eligible stock).`
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Goods Receiving & GRNs"
        description="Verify incoming purchase order deliveries, record accepted/damaged/rejected quantities, and issue mock GRNs."
      />

      <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#1A120B]">Live Goods Received Notes</h2>
          <span className="text-xs text-slate-500">
            {liveGrns.data?.total ?? 0} total GRNs
          </span>
        </div>
        <LiveDataStatusStrip
          label="goods received notes"
          loading={organization.loading || liveGrns.loading}
          error={organization.error || liveGrns.error}
          empty={
            !organization.loading &&
            !liveGrns.loading &&
            !organization.error &&
            !liveGrns.error &&
            (liveGrns.data?.total ?? 0) === 0
          }
          organizationName={organization.organization?.name}
          onRefresh={() => {
            organization.refetch();
            liveGrns.refetch();
          }}
          emptyMessage="No live goods received notes found for this organization."
        />
        {!organization.loading &&
        !liveGrns.loading &&
        !organization.error &&
        !liveGrns.error &&
        liveGrns.data?.items.length ? (
          <div className="mt-3 space-y-3">
            {liveGrns.data.items.map((grn) => (
              <article key={grn.id} className="rounded-lg border border-[#D5CEA3]/70 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-[#1A120B]">{grn.grnNumber}</h3>
                  <span className="text-slate-600">
                    {grn.status} · Received {grn.receivedDate}
                  </span>
                </div>
                <p className="mt-1 text-slate-600">
                  Supplier: {grn.supplier.name} ({grn.supplier.code}) · Warehouse: {grn.warehouse.name} ({grn.warehouse.code}) · PO: {grn.purchaseOrder?.poNumber ?? "—"}
                </p>
                <p className="mt-2 font-medium text-slate-700">{grn.itemCount} items</p>
                <ul className="mt-1 divide-y divide-[#D5CEA3]/50">
                  {grn.items.map((item) => (
                    <li key={item.id} className="py-1.5 text-slate-600">
                      {item.productName} ({item.productSku}) · Received {item.receivedQty} · Invoiced {item.invoicedQty} · Estimated cost {item.estimatedUnitCost} {item.currencyCode}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        ) : null}
      </section>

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

      {/* 6 Summary Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard title="Expected POs" value={summary.expected} icon={PackageCheck} />
        <KpiCard title="Pending" value={summary.pending} icon={Clock} />
        <KpiCard title="Partial" value={summary.partial} icon={PackageCheck} />
        <KpiCard title="Received" value={summary.received} icon={CheckCircle2} />
        <KpiCard title="Overdue" value={summary.overdue} icon={AlertTriangle} />
        <KpiCard
          title="With Variance"
          value={summary.discrepancies}
          icon={AlertTriangle}
        />
      </section>

      <div className="flex flex-wrap gap-2 border-b border-[#D5CEA3] pb-3">
        <button
          type="button"
          onClick={() => setTab("pending")}
          className={`rounded-lg px-3.5 py-2 text-xs font-medium ${
            tab === "pending"
              ? "bg-[#1A120B] text-white"
              : "border border-[#D5CEA3] bg-white text-[#1A120B]"
          }`}
        >
          Purchase Orders Queue ({filteredPOs.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("history")}
          className={`rounded-lg px-3.5 py-2 text-xs font-medium ${
            tab === "history"
              ? "bg-[#1A120B] text-white"
              : "border border-[#D5CEA3] bg-white text-[#1A120B]"
          }`}
        >
          Receiving History & GRNs ({filteredGrns.length})
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by PO number, GRN number, or supplier..."
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pl-9 pr-3 text-xs text-[#1A120B]"
            />
          </div>
          <select
            aria-label="Filter by warehouse"
            value={warehouseFilter}
            onChange={(e) => setWarehouseFilter(e.target.value)}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B]"
          >
            <option value="all">All Warehouses</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {tab === "pending" ? (
        <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3.5 font-medium">PO Number</th>
                  <th className="px-3 py-3.5 font-medium">Supplier</th>
                  <th className="px-3 py-3.5 font-medium">Product</th>
                  <th className="px-3 py-3.5 font-medium">Warehouse</th>
                  <th className="px-3 py-3.5 font-medium">Ordered / Prev / Outst.</th>
                  <th className="px-3 py-3.5 font-medium">Expected</th>
                  <th className="px-3 py-3.5 font-medium">Status</th>
                  <th className="px-4 py-3.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {filteredPOs.map((po) => {
                  const q = calculatePOQuantities(po);
                  const wh = warehouses.find((w) => w.id === po.warehouseId);
                  const prod = products.find(
                    (p) => p.id === po.items[0]?.productId
                  );
                  return (
                    <tr key={po.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3 font-mono font-semibold text-[#1A120B]">
                        {po.poNumber}
                      </td>
                      <td className="px-3 py-3 text-slate-700">{po.supplier}</td>
                      <td className="px-3 py-3 font-medium text-[#1A120B]">
                        {prod?.name}
                      </td>
                      <td className="px-3 py-3 text-slate-600">{wh?.code}</td>
                      <td className="px-3 py-3 font-medium text-[#1A120B]">
                        {q.ordered} / {q.accepted} /{" "}
                        <strong className="text-[#3C2A21]">
                          {q.outstanding}
                        </strong>
                      </td>
                      <td className="px-3 py-3 text-slate-500">
                        {formatDate(po.expectedDate)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge
                          status={
                            po.status === "Received"
                              ? "active"
                              : po.status === "Overdue"
                              ? "suspended"
                              : po.status === "Partially Received"
                              ? "warning"
                              : "trial"
                          }
                          label={po.status}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {q.outstanding > 0 ? (
                          <button
                            type="button"
                            onClick={() => openReceiveModal(po)}
                            className="inline-flex items-center gap-1 rounded-md bg-[#1A120B] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#3C2A21]"
                          >
                            <PackageCheck className="h-3 w-3" />
                            Receive Goods
                          </button>
                        ) : (
                          <span className="text-[11px] text-emerald-600 font-medium">
                            Completed
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3.5 font-medium">GRN Number</th>
                  <th className="px-3 py-3.5 font-medium">PO</th>
                  <th className="px-3 py-3.5 font-medium">Supplier</th>
                  <th className="px-3 py-3.5 font-medium">Warehouse</th>
                  <th className="px-3 py-3.5 font-medium">Phys / Acc / Dmg / Rej</th>
                  <th className="px-3 py-3.5 font-medium">Date</th>
                  <th className="px-3 py-3.5 font-medium">Status</th>
                  <th className="px-4 py-3.5 text-right font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {filteredGrns.map((g) => {
                  const wh = warehouses.find((w) => w.id === g.warehouseId);
                  return (
                    <tr key={g.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3 font-mono font-semibold text-[#1A120B]">
                        {g.grnNumber}
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-700">
                        {g.poNumber}
                      </td>
                      <td className="px-3 py-3 text-slate-700">{g.supplier}</td>
                      <td className="px-3 py-3 text-slate-600">{wh?.code}</td>
                      <td className="px-3 py-3 font-medium text-[#1A120B]">
                        {g.physicallyReceivedQty} /{" "}
                        <span className="text-emerald-700">{g.acceptedQty}</span>{" "}
                        / <span className="text-amber-700">{g.damagedQty}</span>{" "}
                        / <span className="text-rose-700">{g.rejectedQty}</span>
                      </td>
                      <td className="px-3 py-3 text-slate-500">
                        {formatDate(g.receivedDate)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge
                          status={g.status === "Completed" ? "active" : "warning"}
                          label={g.status}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDetailGrn(g)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D5CEA3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1A120B]"
                        >
                          <Eye className="h-3 w-3" />
                          View GRN
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Receive Goods Modal */}
      {activePO ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleReceiveSubmit}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
              <h2 className="text-base font-semibold text-[#1A120B]">
                Receive Goods — {activePO.poNumber}
              </h2>
              <button
                type="button"
                onClick={() => setActivePO(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              {formError ? (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                  {formError}
                </p>
              ) : null}

              <div className="rounded-lg bg-[#FAF8F2] p-3">
                <p className="font-semibold text-[#1A120B]">
                  {
                    products.find((p) => p.id === activePO.items[0]?.productId)
                      ?.name
                  }
                </p>
                <p className="mt-0.5 text-slate-600">
                  Ordered: {calculatePOQuantities(activePO).ordered} •
                  Previously Accepted: {calculatePOQuantities(activePO).accepted}{" "}
                  • Outstanding:{" "}
                  <strong>{calculatePOQuantities(activePO).outstanding}</strong>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block font-medium text-[#1A120B]">
                    Phys. Recv.
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={physicallyReceived}
                    onChange={(e) => setPhysicallyReceived(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-2.5 py-2 text-sm text-[#1A120B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#1A120B]">
                    Accepted
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={accepted}
                    onChange={(e) => setAccepted(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-2.5 py-2 text-sm text-[#1A120B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#1A120B]">
                    Damaged
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={damaged}
                    onChange={(e) => setDamaged(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-2.5 py-2 text-sm text-[#1A120B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#1A120B]">
                    Rejected
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={rejected}
                    onChange={(e) => setRejected(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-2.5 py-2 text-sm text-[#1A120B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-medium text-[#1A120B]">
                    Storage Location
                  </label>
                  <select
                    value={locationCode}
                    onChange={(e) => setLocationCode(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-2.5 py-2 text-xs text-[#1A120B]"
                  >
                    {locations
                      .filter((l) => l.warehouseId === activePO.warehouseId)
                      .map((l) => (
                        <option key={l.id} value={l.code}>
                          {l.code}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#1A120B]">
                    Batch # (Optional)
                  </label>
                  <input
                    type="text"
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-2.5 py-2 text-xs text-[#1A120B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#1A120B]">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-2.5 py-2 text-xs text-[#1A120B]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Receiving Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Condition notes (required if damaged or rejected > 0)..."
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-xs text-[#1A120B]"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5 border-t border-[#D5CEA3] pt-4">
              <button
                type="button"
                onClick={() => setActivePO(null)}
                className="rounded-lg border border-[#D5CEA3] bg-white px-4 py-2 text-xs font-medium text-[#1A120B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
              >
                Create Mock GRN
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* GRN Details Modal */}
      {detailGrn ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
              <h2 className="text-base font-semibold text-[#1A120B]">
                {detailGrn.grnNumber}
              </h2>
              <button
                type="button"
                onClick={() => setDetailGrn(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Purchase Order</dt>
                <dd className="font-mono font-semibold text-[#1A120B]">
                  {detailGrn.poNumber}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Supplier</dt>
                <dd className="text-[#1A120B]">{detailGrn.supplier}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Location</dt>
                <dd className="font-mono text-[#1A120B]">
                  {detailGrn.locationCode}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Physically Received</dt>
                <dd className="font-semibold text-[#1A120B]">
                  {detailGrn.physicallyReceivedQty}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Accepted / Damaged / Rejected</dt>
                <dd className="font-semibold text-[#1A120B]">
                  {detailGrn.acceptedQty} / {detailGrn.damagedQty} /{" "}
                  {detailGrn.rejectedQty}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Recorded By</dt>
                <dd className="text-[#1A120B]">{detailGrn.recordedBy}</dd>
              </div>
              <div className="pt-2">
                <dt className="text-slate-500">Notes</dt>
                <dd className="mt-0.5 text-slate-700">
                  {detailGrn.notes || "—"}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      ) : null}
    </div>
  );
}
