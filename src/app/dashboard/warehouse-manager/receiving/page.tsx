"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PackageCheck,
  Search,
  X,
} from "lucide-react";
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
  PendingPurchaseOrder,
} from "@/types/warehouse-manager";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";
import { apiRequest } from "@/lib/api-client";

const LIVE_GRN_PAGE_SIZE = 100;

interface LiveGrn {
  id: string;
  grnNumber: string;
  receivedAt: string;
  warehouse: { id: string; name: string; code: string };
  purchaseOrder: { orderNumber: string; status: string } | null;
  items: Array<{
    id: string;
    receivedQuantity: string;
    product?: { name: string; sku: string };
  }>;
}

interface LiveGrnResponse {
  items: LiveGrn[];
  total: number;
  page: number;
  pageSize: number;
}

interface LivePurchaseOrder {
  id: string;
  orderNumber: string;
  status: string;
  expectedAt: string | null;
  warehouseId: string | null;
  supplier?: { name: string };
  items: Array<{ id: string; productId: string; orderedQuantity: string; receivedQuantity: string; product?: { name: string } }>;
}
interface LivePurchaseOrderResponse { items: LivePurchaseOrder[] }

export default function WarehouseReceivingPage() {
  const organization = useOrganization();
  const liveGrns = useLiveApiQuery<LiveGrnResponse>(
    organization.organizationId
      ? `/api/v1/goods-received-notes?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=${LIVE_GRN_PAGE_SIZE}`
      : null,
  );
  const livePurchaseOrders = useLiveApiQuery<LivePurchaseOrderResponse>(
    organization.organizationId
      ? `/api/v1/purchase-orders?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=100`
      : null,
  );
  const liveWarehouses = useLiveApiQuery<{ items: Array<{ id: string; name: string; code: string }> }>(organization.organizationId ? `/api/v1/warehouses?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=100` : null);

  const pendingPOs: PendingPurchaseOrder[] = (livePurchaseOrders.data?.items ?? [])
    .filter((po) => po.status !== "CANCELLED" && po.warehouseId)
    .map((po) => ({
      id: po.id,
      poNumber: po.orderNumber,
      supplier: po.supplier?.name ?? "Supplier",
      orderDate: "",
      expectedDate: po.expectedAt ?? "",
      warehouseId: po.warehouseId as string,
      status: po.status === "RECEIVED" ? "Received" : po.status === "PARTIALLY_RECEIVED" ? "Partially Received" : "Pending",
      items: po.items.map((item) => ({ id: item.id, productId: item.productId, orderedQty: Number(item.orderedQuantity), previouslyAcceptedQty: Number(item.receivedQuantity) })),
    }));

  const [tab, setTab] = useState<"pending" | "history">("pending");
  const [search, setSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("all");

  const [activePO, setActivePO] = useState<PendingPurchaseOrder | null>(null);
  const [activePOOrganizationId, setActivePOOrganizationId] = useState<string | null>(null);
  const [physicallyReceived, setPhysicallyReceived] = useState("0");
  const [accepted, setAccepted] = useState("0");
  const [damaged, setDamaged] = useState("0");
  const [rejected, setRejected] = useState("0");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState("");

  const [feedback, setFeedback] = useState<string | null>(null);

  const summary = useMemo(
    () => ({
      expected: pendingPOs.length,
      pending: pendingPOs.filter((p) => p.status === "Pending").length,
      partial: pendingPOs.filter((p) => p.status === "Partially Received")
        .length,
      received: pendingPOs.filter((p) => p.status === "Received").length,
      overdue: pendingPOs.filter((p) => p.status === "Overdue").length,
      discrepancies: 0,
    }),
    [pendingPOs]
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
    return (liveGrns.data?.items ?? []).filter((g) => {
      const matchesSearch =
        !q ||
        g.grnNumber.toLowerCase().includes(q) ||
        (g.purchaseOrder?.orderNumber.toLowerCase().includes(q) ?? false) ||
        g.items.some((item) => item.product?.name.toLowerCase().includes(q) ?? false);
      const matchesWh = warehouseFilter === "all" || g.warehouse.id === warehouseFilter;
      return matchesSearch && matchesWh;
    });
  }, [liveGrns.data, search, warehouseFilter]);

  const openReceiveModal = (po: PendingPurchaseOrder) => {
    setActivePOOrganizationId(organization.organizationId);
    const q = calculatePOQuantities(po);
    setActivePO(po);
    setPhysicallyReceived(String(q.outstanding));
    setAccepted(String(q.outstanding));
    setDamaged("0");
    setRejected("0");
    setBatchNumber("");
    setExpiryDate("");
    setNotes("");
    setFormError("");
  };

  const handleReceiveSubmit = async (e: React.FormEvent) => {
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
    if (dmg > 0 || rej > 0 || batchNumber.trim() || expiryDate) {
      setFormError("The current GRN API persists accepted quantities and a note only. Damaged/rejected quantities and batch/expiry tracking are not supported and cannot be saved here.");
      return;
    }
    const requestOrganizationId = activePOOrganizationId;
    if (!requestOrganizationId || requestOrganizationId !== organization.organizationId) { setFormError("The organization changed. Reopen the purchase order in the current organization before recording receipt."); return; }
    try {
      const response = await apiRequest<{ goodsReceivedNote: { grnNumber: string } }>("/api/v1/goods-received-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-organization-id": requestOrganizationId },
        body: JSON.stringify({
          purchaseOrderId: activePO.id,
          warehouseId: activePO.warehouseId,
          grnNumber: `GRN-${globalThis.crypto.randomUUID()}`,
          note: notes.trim() || null,
          idempotencyKey: globalThis.crypto.randomUUID(),
          items: [{ purchaseOrderItemId: item.id, receivedQuantity: String(acc) }],
        }),
      });
      if (organization.organizationId === requestOrganizationId) {
        setFeedback(`GRN ${response.goodsReceivedNote.grnNumber} was saved.`);
        setActivePO(null);
        liveGrns.refetch();
        livePurchaseOrders.refetch();
      }
    } catch (caught) {
      if (organization.organizationId === requestOrganizationId) setFormError(caught instanceof Error ? caught.message : "Could not save goods receipt.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Goods Receiving & GRNs"
        description="Review organization purchase orders and persist accepted receipt quantities as GRNs."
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
            livePurchaseOrders.refetch();
            liveWarehouses.refetch();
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
                    Received {grn.receivedAt}
                  </span>
                </div>
                <p className="mt-1 text-slate-600">
                  Warehouse: {grn.warehouse.name} ({grn.warehouse.code}) · PO: {grn.purchaseOrder?.orderNumber ?? "—"}
                </p>
                <p className="mt-2 font-medium text-slate-700">{grn.items.length} items</p>
                <ul className="mt-1 divide-y divide-[#D5CEA3]/50">
                  {grn.items.map((item) => (
                    <li key={item.id} className="py-1.5 text-slate-600">
                      {item.product?.name ?? "Product"} ({item.product?.sku ?? "SKU unavailable"}) · Received {item.receivedQuantity}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      <LiveDataStatusStrip label="purchase orders" loading={organization.loading || livePurchaseOrders.loading} error={organization.error || livePurchaseOrders.error} empty={!organization.loading && !livePurchaseOrders.loading && !organization.error && !livePurchaseOrders.error && pendingPOs.length === 0} organizationName={organization.organization?.name} onRefresh={() => { organization.refetch(); livePurchaseOrders.refetch(); liveWarehouses.refetch(); }} emptyMessage="No purchase orders are awaiting warehouse receipt." />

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
            {(liveWarehouses.data?.items ?? []).map((w) => (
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
                  <th className="px-3 py-3.5 font-medium">Products</th>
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
                  const wh = liveWarehouses.data?.items.find((w) => w.id === po.warehouseId);
                  const prod = livePurchaseOrders.data?.items.find((item) => item.id === po.id)?.items[0]?.product?.name;
                  return (
                    <tr key={po.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3 font-mono font-semibold text-[#1A120B]">
                        {po.poNumber}
                      </td>
                      <td className="px-3 py-3 text-slate-700">{po.supplier}</td>
                      <td className="px-3 py-3 font-medium text-[#1A120B]">
                        {prod ?? "Product name unavailable"}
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
                  <th className="px-3 py-3.5 font-medium">Accepted quantity</th>
                  <th className="px-3 py-3.5 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {filteredGrns.map((g) => {
                  const acceptedQuantity = g.items.reduce((sum, item) => sum + Number(item.receivedQuantity), 0);
                  return (
                    <tr key={g.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3 font-mono font-semibold text-[#1A120B]">
                        {g.grnNumber}
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-700">
                        {g.purchaseOrder?.orderNumber ?? "—"}
                      </td>
                      <td className="px-3 py-3 text-slate-700">{g.items.map((item) => item.product?.name ?? "Product").join(", ")}</td>
                      <td className="px-3 py-3 text-slate-600">{g.warehouse.code}</td>
                      <td className="px-3 py-3 font-medium text-[#1A120B]">{acceptedQuantity}</td>
                      <td className="px-3 py-3 text-slate-500">
                        {formatDate(g.receivedAt)}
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
      {activePO && activePOOrganizationId === organization.organizationId ? (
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
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">Only accepted quantities and notes are supported by the GRN API. Damage, rejection, batch, and expiry fields cannot be persisted.</p>
              {formError ? (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                  {formError}
                </p>
              ) : null}

              <div className="rounded-lg bg-[#FAF8F2] p-3">
                <p className="font-semibold text-[#1A120B]">
                  {
                    livePurchaseOrders.data?.items.find((item) => item.id === activePO.id)?.items[0]?.product?.name ?? "Product name unavailable"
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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              <button type="submit" className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]">Save GRN</button>
            </div>
          </form>
        </div>
      ) : null}

    </div>
  );
}
