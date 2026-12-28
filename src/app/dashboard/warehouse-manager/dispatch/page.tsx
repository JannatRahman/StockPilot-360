"use client";

import React, { useState } from "react";
import { CheckCircle2, Package, Truck, X } from "lucide-react";
import { useWarehouse } from "@/components/dashboards/warehouse-manager/WarehouseContext";
import {
  KpiCard,
  PageHeader,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/super-admin/ui";
import type { FulfillmentOrder } from "@/types/warehouse-manager";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { apiRequest } from "@/lib/api-client";
import { useOrganization } from "@/hooks/use-organization";

interface LiveSalesOrder { id: string; orderNumber: string; customerName: string; warehouseId: string; status: string; items: Array<{ id: string; productId: string; orderedQty: string; reservedQty: string; pickedQty: string; dispatchedQty: string; product: { name: string } }> }
interface LiveSalesOrderResponse { data: LiveSalesOrder[] }

export default function WarehouseDispatchPage() {
  const { warehouses, products, recordPacking } = useWarehouse();
  const organization = useOrganization();
  const ordersQuery = useLiveApiQuery<LiveSalesOrderResponse>(organization.organizationId ? `/api/v1/sales-orders?organizationId=${encodeURIComponent(organization.organizationId)}` : null);
  const fulfillments: Array<FulfillmentOrder & { salesOrderItemId: string }> = (ordersQuery.data?.data ?? []).flatMap((order) => order.items
    .filter((item) => order.status !== "CANCELLED" && (Number(item.pickedQty) > 0 || Number(item.dispatchedQty) > 0))
    .map((item) => ({ id: order.id, salesOrderItemId: item.id, orderNumber: order.orderNumber, customer: order.customerName, warehouseId: order.warehouseId, productId: item.productId, locationCode: "—", requiredQty: Number(item.orderedQty), reservedQty: Number(item.reservedQty), pickedQty: Number(item.pickedQty), packedQty: Number(item.pickedQty) + Number(item.dispatchedQty), dispatchedQty: Number(item.dispatchedQty), orderDate: "", priority: "Standard" as const, status: Number(item.dispatchedQty) > 0 ? "Partially Dispatched" as const : "Ready for Dispatch" as const, notes: item.product.name })));

  const [packTarget, setPackTarget] = useState<FulfillmentOrder | null>(null);
  const [packQty, setPackQty] = useState("0");
  const [packNotes, setPackNotes] = useState("");

  const [dispatchTarget, setDispatchTarget] = useState<FulfillmentOrder | null>(
    null
  );
  const [dispatchQty, setDispatchQty] = useState("0");
  const [carrier, setCarrier] = useState("FedEx Freight");
  const [trackingRef, setTrackingRef] = useState("");
  const [dispatchNotes, setDispatchNotes] = useState("");

  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const handlePackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!packTarget) return;
    const qty = Number(packQty);
    if (Number.isNaN(qty) || qty <= 0 || qty > packTarget.pickedQty) {
      setError(`Packed quantity cannot exceed picked quantity (${packTarget.pickedQty}).`);
      return;
    }
    recordPacking(packTarget.id, qty, packNotes);
    setFeedback(`Packed ${qty} units for ${packTarget.orderNumber} locally.`);
    setPackTarget(null);
    setError("");
  };

  const handleDispatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchTarget) return;
    const remaining = dispatchTarget.packedQty - dispatchTarget.dispatchedQty;
    const qty = Number(dispatchQty);
    if (Number.isNaN(qty) || qty <= 0 || qty > remaining) {
      setError(`Dispatch quantity must be between 1 and ${remaining}.`);
      return;
    }
    try {
      await apiRequest("/api/v1/fulfillments", { method: "POST", headers: { "Content-Type": "application/json", "x-organization-id": organization.organizationId ?? "" }, body: JSON.stringify({ orderId: dispatchTarget.id, salesOrderId: dispatchTarget.id, salesOrderItemId: (dispatchTarget as FulfillmentOrder & { salesOrderItemId: string }).salesOrderItemId, fulfillmentNo: `FUL-${crypto.randomUUID()}`, idempotencyKey: crypto.randomUUID(), dispatchDate: new Date().toISOString().slice(0, 10), items: [{ salesOrderItemId: (dispatchTarget as FulfillmentOrder & { salesOrderItemId: string }).salesOrderItemId, quantity: String(qty) }] }) });
      setFeedback(`Dispatched ${qty} units for ${dispatchTarget.orderNumber}.`);
      ordersQuery.refetch();
      setDispatchTarget(null);
      setError("");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to dispatch fulfillment."); }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Packing & Dispatch"
        description="Pack picked orders, record carrier/tracking details, and execute full or partial dispatches."
      />
      <LiveDataStatusStrip label="picked sales order quantities" loading={ordersQuery.loading} error={ordersQuery.error} empty={!ordersQuery.loading && !ordersQuery.error && fulfillments.length === 0} onRefresh={ordersQuery.refetch} emptyMessage="No picked quantities are ready for dispatch." />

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

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <KpiCard
          title="Pending Packing"
          value={
            fulfillments.filter(
              (f) => f.pickedQty > 0 && f.dispatchedQty === 0
            ).length
          }
          icon={Package}
        />
        <KpiCard
          title="Ready for Dispatch"
          value={
            fulfillments.filter((f) => f.status === "Ready for Dispatch").length
          }
          icon={Truck}
        />
        <KpiCard
          title="Partially Dispatched"
          value={
            fulfillments.filter((f) => f.status === "Partially Dispatched")
              .length
          }
          icon={Truck}
        />
        <KpiCard
          title="Dispatched"
          value={fulfillments.filter((f) => f.status === "Dispatched").length}
          icon={CheckCircle2}
        />
      </section>

      <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
              <tr>
                <th className="px-4 py-3.5 font-medium">Order</th>
                <th className="px-3 py-3.5 font-medium">Product</th>
                <th className="px-3 py-3.5 font-medium">Warehouse</th>
                <th className="px-3 py-3.5 font-medium">Req / Picked / Packed / Disp</th>
                <th className="px-3 py-3.5 font-medium">Carrier / Tracking</th>
                <th className="px-3 py-3.5 font-medium">Status</th>
                <th className="px-4 py-3.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/70">
              {fulfillments.map((f) => {
                const prod = products.find((p) => p.id === f.productId);
                const wh = warehouses.find((w) => w.id === f.warehouseId);
                const canPack = false;
                const canDispatch =
                  f.status === "Ready for Dispatch" ||
                  f.status === "Partially Dispatched";

                return (
                  <tr key={f.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold text-[#1A120B]">
                        {f.orderNumber}
                      </p>
                      <p className="text-[11px] text-slate-500">{f.customer}</p>
                    </td>
                    <td className="px-3 py-3 font-medium text-[#1A120B]">
                      {prod?.name}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{wh?.code}</td>
                    <td className="px-3 py-3 font-medium text-[#1A120B]">
                      {f.requiredQty} / {f.pickedQty} / {f.packedQty} /{" "}
                      <strong className="text-[#3C2A21]">
                        {f.dispatchedQty}
                      </strong>
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {f.carrier ? `${f.carrier} (${f.trackingRef})` : "—"}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge
                        status={
                          f.status === "Dispatched"
                            ? "active"
                            : f.status === "Partially Dispatched"
                            ? "warning"
                            : "trial"
                        }
                        label={f.status}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canPack ? (
                        <button
                          type="button"
                          onClick={() => {
                            setPackTarget(f);
                            setPackQty(String(f.pickedQty));
                            setPackNotes("");
                            setError("");
                          }}
                          className="rounded-md bg-[#3C2A21] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#1A120B]"
                        >
                          Pack Order
                        </button>
                      ) : canDispatch ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDispatchTarget(f);
                            setDispatchQty(String(f.packedQty - f.dispatchedQty));
                            setCarrier(f.carrier ?? "FedEx Freight");
                            setTrackingRef(f.trackingRef ?? "");
                            setDispatchNotes("");
                            setError("");
                          }}
                          className="rounded-md bg-[#1A120B] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#3C2A21]"
                        >
                          Dispatch
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {f.dispatchDate ? formatDate(f.dispatchDate) : f.status}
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

      {/* Pack Modal */}
      {packTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handlePackSubmit}
            className="w-full max-w-md rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
              <h2 className="text-base font-semibold text-[#1A120B]">
                Pack Order — {packTarget.orderNumber}
              </h2>
              <button
                type="button"
                onClick={() => setPackTarget(null)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              {error ? <p className="text-rose-600">{error}</p> : null}
              <p className="text-slate-600">
                Picked Quantity: <strong>{packTarget.pickedQty}</strong>
              </p>
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Packed Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  max={packTarget.pickedQty}
                  value={packQty}
                  onChange={(e) => setPackQty(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Packaging Notes
                </label>
                <textarea
                  rows={2}
                  value={packNotes}
                  onChange={(e) => setPackNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-xs text-[#1A120B]"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPackTarget(null)}
                className="rounded-lg border border-[#D5CEA3] px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white"
              >
                Complete Packing
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Dispatch Modal */}
      {dispatchTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleDispatchSubmit}
            className="w-full max-w-md rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
              <h2 className="text-base font-semibold text-[#1A120B]">
                Dispatch Order — {dispatchTarget.orderNumber}
              </h2>
              <button
                type="button"
                onClick={() => setDispatchTarget(null)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              {error ? <p className="text-rose-600">{error}</p> : null}
              <p className="text-slate-600">
                Remaining Packed to Ship:{" "}
                <strong>{dispatchTarget.packedQty - dispatchTarget.dispatchedQty}</strong>
              </p>
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Actual Dispatched Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  max={dispatchTarget.packedQty - dispatchTarget.dispatchedQty}
                  value={dispatchQty}
                  onChange={(e) => setDispatchQty(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-medium text-[#1A120B]">
                    Carrier
                  </label>
                  <input
                    type="text"
                    value={carrier}
                    onChange={(e) => setCarrier(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-xs text-[#1A120B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#1A120B]">
                    Tracking Ref
                  </label>
                  <input
                    type="text"
                    value={trackingRef}
                    onChange={(e) => setTrackingRef(e.target.value)}
                    placeholder="TRK-000123"
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-xs text-[#1A120B]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={dispatchNotes}
                  onChange={(e) => setDispatchNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-xs text-[#1A120B]"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDispatchTarget(null)}
                className="rounded-lg border border-[#D5CEA3] px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white"
              >
                Confirm Dispatch
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
