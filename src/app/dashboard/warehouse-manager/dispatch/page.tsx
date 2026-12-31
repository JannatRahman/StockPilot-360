"use client";

import React, { useState } from "react";
import { CheckCircle2, Truck, X } from "lucide-react";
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

interface LiveSalesOrder { id: string; orderNumber: string; customerId: string; customer?: { name: string }; warehouseId: string; status: string; items: Array<{ id: string; productId: string; quantity: string; pickedQty: string; product?: { name: string }; reservation?: { status: string; quantity: string } | null }> }
interface LiveSalesOrderResponse { items: LiveSalesOrder[]; total: number }
interface LiveFulfillment { salesOrderId: string; items: Array<{ salesOrderItemId: string; quantity: string }> }
interface LiveFulfillmentsResponse { organizationId: string; data: LiveFulfillment[] }
type LiveFulfillmentOrder = FulfillmentOrder & { salesOrderItemId: string };

export default function WarehouseDispatchPage() {
  const { warehouses, products } = useWarehouse();
  const organization = useOrganization();
  const canFulfill = organization.organization?.permissions.includes("SALES_FULFILLMENT_WRITE") ?? false;
  const ordersQuery = useLiveApiQuery<LiveSalesOrderResponse>(organization.organizationId ? `/api/v1/sales-orders?organizationId=${encodeURIComponent(organization.organizationId)}` : null);
  const fulfillmentQuery = useLiveApiQuery<LiveFulfillmentsResponse>(organization.organizationId ? `/api/v1/fulfillments?organizationId=${encodeURIComponent(organization.organizationId)}` : null);
  const dispatchedByItem = new Map<string, number>();
  for (const fulfillment of fulfillmentQuery.data?.data ?? []) {
    for (const item of fulfillment.items) dispatchedByItem.set(item.salesOrderItemId, (dispatchedByItem.get(item.salesOrderItemId) ?? 0) + Number(item.quantity));
  }
  const fulfillments: LiveFulfillmentOrder[] = (ordersQuery.data?.items ?? []).flatMap((order) => order.items
    .map((item) => {
      const dispatchedQty = dispatchedByItem.get(item.id) ?? 0;
      const pickedQty = Number(item.pickedQty);
      return { id: order.id, salesOrderItemId: item.id, orderNumber: order.orderNumber, customer: order.customer?.name ?? order.customerId, warehouseId: order.warehouseId, productId: item.productId, locationCode: "â€”", requiredQty: Number(item.quantity), reservedQty: Number(item.reservation?.quantity ?? 0), pickedQty, packedQty: 0, dispatchedQty, orderDate: "", priority: "Standard" as const, status: dispatchedQty >= Number(item.quantity) ? "Dispatched" as const : dispatchedQty > 0 ? "Partially Dispatched" as const : "Ready for Dispatch" as const, notes: item.product?.name ?? item.productId };
    })
    .filter((item) => order.status !== "CANCELLED" && (item.pickedQty > item.dispatchedQty || item.dispatchedQty > 0)));

  const [dispatchTarget, setDispatchTarget] = useState<LiveFulfillmentOrder | null>(
    null
  );
  const [dispatchQty, setDispatchQty] = useState("0");
  const [dispatchRequestId, setDispatchRequestId] = useState<{ organizationId: string; fulfillmentNo: string; idempotencyKey: string } | null>(null);

  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleDispatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchTarget) return;
    if (!canFulfill) {
      setError("Your organization membership does not include SALES_FULFILLMENT_WRITE.");
      return;
    }
    const remaining = dispatchTarget.pickedQty - dispatchTarget.dispatchedQty;
    const qty = Number(dispatchQty);
    if (Number.isNaN(qty) || qty <= 0 || qty > remaining) {
      setError(`Dispatch quantity must be between 1 and ${remaining}.`);
      return;
    }
    try {
      if (!organization.organizationId || !dispatchRequestId || dispatchRequestId.organizationId !== organization.organizationId) throw new Error("The organization changed. Reopen the order in the current organization before dispatching.");
      await apiRequest("/api/v1/fulfillments", { method: "POST", headers: { "Content-Type": "application/json", "x-organization-id": organization.organizationId }, body: JSON.stringify({ salesOrderId: dispatchTarget.id, fulfillmentNo: dispatchRequestId.fulfillmentNo, idempotencyKey: dispatchRequestId.idempotencyKey, dispatchDate: new Date().toISOString().slice(0, 10), items: [{ salesOrderItemId: dispatchTarget.salesOrderItemId, quantity: String(qty) }] }) });
      setFeedback(`Dispatched ${qty} units for ${dispatchTarget.orderNumber}.`);
      ordersQuery.refetch();
      fulfillmentQuery.refetch();
      setDispatchTarget(null);
      setDispatchRequestId(null);
      setError("");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to dispatch fulfillment."); }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Picking & Dispatch"
        description="Track picked quantities and record full or partial FIFO dispatches against active reservations."
      />
      <LiveDataStatusStrip label="picked sales order quantities" loading={organization.loading || ordersQuery.loading || fulfillmentQuery.loading} error={organization.error || ordersQuery.error || fulfillmentQuery.error} empty={!organization.loading && !ordersQuery.loading && !fulfillmentQuery.loading && !ordersQuery.error && !fulfillmentQuery.error && fulfillments.length === 0} onRefresh={() => { ordersQuery.refetch(); fulfillmentQuery.refetch(); }} emptyMessage="No picked quantities are ready for dispatch." />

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
          title="Picked / Pending Dispatch"
          value={
            fulfillments.filter((f) => f.pickedQty > f.dispatchedQty).length
          }
          icon={Truck}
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
                <th className="px-3 py-3.5 font-medium">Req / Picked / Disp</th>
                <th className="px-3 py-3.5 font-medium">Dispatch Record</th>
                <th className="px-3 py-3.5 font-medium">Status</th>
                <th className="px-4 py-3.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/70">
              {fulfillments.map((f) => {
                const prod = products.find((p) => p.id === f.productId);
                const wh = warehouses.find((w) => w.id === f.warehouseId);
                const canDispatch = canFulfill && f.pickedQty > f.dispatchedQty;

                return (
                  <tr key={`${f.id}-${f.salesOrderItemId}`} className="hover:bg-[#FAF8F2]">
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold text-[#1A120B]">
                        {f.orderNumber}
                      </p>
                      <p className="text-[11px] text-slate-500">{f.customer}</p>
                    </td>
                    <td className="px-3 py-3 font-medium text-[#1A120B]">
                      {prod?.name ?? f.notes}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{wh?.code ?? f.warehouseId}</td>
                    <td className="px-3 py-3 font-medium text-[#1A120B]">
                  {f.requiredQty} / {f.pickedQty} /{" "}
                      <strong className="text-[#3C2A21]">
                        {f.dispatchedQty}
                      </strong>
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {f.dispatchedQty > 0 ? "FIFO dispatch recorded" : "—"}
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
                      {canDispatch ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDispatchTarget(f);
                            setDispatchQty(String(f.pickedQty - f.dispatchedQty));
                            setDispatchRequestId({ organizationId: organization.organizationId ?? "", fulfillmentNo: `FUL-${crypto.randomUUID()}`, idempotencyKey: crypto.randomUUID() });
                            setError("");
                          }}
                          className="rounded-md bg-[#1A120B] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#3C2A21]"
                        >
                          Dispatch
                        </button>
                      ) : !canFulfill && f.pickedQty > f.dispatchedQty ? (
                        <span className="text-[11px] text-slate-500" title="Requires SALES_FULFILLMENT_WRITE">
                          Dispatch permission required
                        </span>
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
                Dispatch Order â€” {dispatchTarget.orderNumber}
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
                Remaining Picked to Ship:{" "}
                <strong>{dispatchTarget.pickedQty - dispatchTarget.dispatchedQty}</strong>
              </p>
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Actual Dispatched Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  max={dispatchTarget.pickedQty - dispatchTarget.dispatchedQty}
                  value={dispatchQty}
                  onChange={(e) => { setDispatchQty(e.target.value); setDispatchRequestId({ organizationId: organization.organizationId ?? "", fulfillmentNo: `FUL-${crypto.randomUUID()}`, idempotencyKey: crypto.randomUUID() }); }}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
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
                Confirm Partial Dispatch
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
