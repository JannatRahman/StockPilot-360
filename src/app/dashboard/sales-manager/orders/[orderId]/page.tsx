"use client";

import React, { use, useEffect, useRef, useState } from "react";
import { LiveDataStatusStrip, useLiveApiQuery, invalidateLiveApiQueries } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";
import { apiRequest } from "@/lib/api-client";
import { AlertTriangle, BookmarkCheck, Edit3, XCircle } from "lucide-react";
import { useSales } from "@/components/dashboards/sales-manager/SalesContext";
import {
  ConfirmDialog,
  EmptyState,
  PageHeader,
  StatusBadge,
} from "@/components/dashboards/super-admin/ui";
import {
  computeOrderLineSubtotalCents,
  computeOrderTotalsCents,
  formatCents,
} from "@/lib/sales-manager/calculations";

export default function SalesOrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = use(params);
  const organization = useOrganization();
  const currentOrgRef = useRef(organization.organizationId);
  const generationRef = useRef(0);
  useEffect(() => { currentOrgRef.current = organization.organizationId; generationRef.current += 1; }, [organization.organizationId]);
  const liveOrder = useLiveApiQuery<{ id: string; organizationId: string; orderNumber: string; status: string; customerId: string; customer?: { name: string; email: string | null }; warehouseId: string; warehouse?: { name: string; code: string }; createdAt: string; note: string | null; items: Array<{ id: string; productId: string; quantity: string; unitPrice: string; reservationId: string | null; product?: { name: string; sku: string }; reservation?: { status: string; quantity: string } | null }> }>(organization.organizationId ? `/api/v1/sales-orders/${encodeURIComponent(orderId)}?organizationId=${encodeURIComponent(organization.organizationId)}` : null);
  const [liveActionBusy, setLiveActionBusy] = useState(false);
  const [liveActionError, setLiveActionError] = useState<string | null>(null);
  const [liveActionNotice, setLiveActionNotice] = useState<string | null>(null);
  const {
    orders,
    permissions,
    getCustomer,
    getWarehouseName,
    getProductName,
    getProductSku,
    getAvailableStock,
    confirmAndReserveOrder,
    cancelOrder,
    updateDraftOrder,
  } = useSales();

  const order = orders.find((o) => o.id === orderId);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [notesDraft, setNotesDraft] = useState(order?.notes ?? "");
  const [dispatchDraft, setDispatchDraft] = useState(
    order?.expectedDispatchDate ?? "2026-12-28"
  );
  const [actionError, setActionError] = useState<string | null>(null);

  const transitionLiveOrder = async (action: "confirm" | "cancel") => {
    const orgId = organization.organizationId;
    if (!orgId || liveActionBusy || !liveOrder.data) return;
    const generation = generationRef.current;
    setLiveActionBusy(true); setLiveActionError(null); setLiveActionNotice(null);
    try {
      const result = await apiRequest<{ id: string; orderNumber: string; status: string }>(`/api/v1/sales-orders/${encodeURIComponent(orderId)}/${action}`, { method: "POST", headers: { "x-organization-id": orgId } });
      if (currentOrgRef.current !== orgId || generationRef.current !== generation) return;
      setLiveActionNotice(`${result.orderNumber} is now ${result.status}.`); invalidateLiveApiQueries(orgId);
    } catch (error) {
      if (currentOrgRef.current === orgId && generationRef.current === generation) setLiveActionError(error instanceof Error ? error.message : `Unable to ${action} order.`);
    } finally {
      if (currentOrgRef.current === orgId && generationRef.current === generation) setLiveActionBusy(false);
    }
  };

  if (!order && liveOrder.data) {
    const live = liveOrder.data;
    return <div className="space-y-5"><PageHeader title={live.orderNumber} description={`Created ${new Date(live.createdAt).toLocaleDateString()} · ${live.warehouse?.name ?? live.warehouseId}`} badge={live.status} backHref="/dashboard/sales-manager/orders" backLabel="Back to Sales Orders" /><LiveDataStatusStrip label="sales order details" loading={false} error={null} organizationName={organization.organization?.name} onRefresh={liveOrder.refetch} />{liveActionError ? <p role="alert" className="rounded bg-rose-50 p-2 text-sm text-rose-800">{liveActionError}</p> : null}{liveActionNotice ? <p role="status" className="rounded bg-emerald-50 p-2 text-sm text-emerald-800">{liveActionNotice}</p> : null}<section className="rounded-2xl border border-[#D5CEA3] bg-white p-5"><p className="text-sm">Customer: {live.customer?.name ?? live.customerId} · {live.customer?.email ?? "No email"}</p><p className="mt-1 text-sm">Warehouse: {live.warehouse?.name ?? live.warehouseId} · Note: {live.note ?? "—"}</p><ul className="mt-4 divide-y">{live.items.map((item) => <li key={item.id} className="flex justify-between gap-3 py-2 text-sm"><span>{item.product?.sku ?? item.productId} · {item.product?.name ?? "Product"} · Qty {item.quantity}</span><span>{item.unitPrice} each{item.reservation ? ` · Reservation ${item.reservation.status}` : ""}</span></li>)}</ul><div className="mt-4 flex gap-2">{live.status === "DRAFT" ? <button type="button" disabled={liveActionBusy} onClick={() => void transitionLiveOrder("confirm")} className="rounded bg-[#174d3b] px-3 py-2 text-sm font-semibold text-white">Confirm & reserve</button> : null}{live.status !== "CANCELLED" && live.status !== "FULFILLED" ? <button type="button" disabled={liveActionBusy} onClick={() => void transitionLiveOrder("cancel")} className="rounded border border-rose-200 px-3 py-2 text-sm text-rose-700">Cancel order</button> : null}</div></section></div>;
  }

  if (!order && !organization.organizationId) {
    return <div className="p-8"><EmptyState title="No organization selected" description="Select an organization to view its sales order." /></div>;
  }

  if (!order && (organization.loading || liveOrder.loading || liveOrder.error)) {
    return <div className="p-6"><LiveDataStatusStrip label="sales order details" loading={organization.loading || liveOrder.loading} error={organization.error || liveOrder.error} organizationName={organization.organization?.name} onRefresh={() => liveOrder.refetch()} /></div>;
  }

  if (!order) {
    return (
      <div className="p-8">
        <EmptyState
          title="Sales order not found"
          description="The requested order ID could not be located in local demo state."
        />
      </div>
    );
  }

  const customer = getCustomer(order.customerId);
  const totals = computeOrderTotalsCents(order);
  const canEdit =
    order.status === "Draft" || order.status === "Pending Confirmation";
  const canCancel =
    permissions.canCancelOrders &&
    order.status !== "Fulfilled" &&
    order.status !== "Dispatched" &&
    order.status !== "Cancelled";

  return (
    <div className="space-y-6">
      <PageHeader
        title={order.orderNumber}
        description={`Ordered ${order.orderDate} · ${getWarehouseName(order.warehouseId)}`}
        badge={order.status}
        backHref="/dashboard/sales-manager/orders"
        backLabel="Back to Sales Orders"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setNotesDraft(order.notes);
                  setDispatchDraft(order.expectedDispatchDate);
                  setEditOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5CEA3] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A120B] hover:bg-[#FAF8F2]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Order
              </button>
            )}
            {canEdit && permissions.canReserveStock && (
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  const res = confirmAndReserveOrder(order.id);
                  if (!res.ok) setActionError(res.error ?? "Reservation failed.");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#3C2A21] px-3.5 py-2 text-xs font-semibold text-[#E5E5CB] hover:bg-[#1A120B]"
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                Confirm & Reserve Stock
              </button>
            )}
            {canCancel && (
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel Order
              </button>
            )}
          </div>
        }
      />

      {actionError && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          <AlertTriangle className="h-4 w-4 text-rose-600" />
          {actionError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Order Items */}
        <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 text-xs dark:border-[#4A382C] dark:bg-[#241A14] lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Order Items & Fulfillment Progress
            </h2>
            <div className="flex items-center gap-2">
              <StatusBadge status={order.reservationStatus} />
              <StatusBadge status={order.fulfillmentStatus} />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-[#D5CEA3]/70 text-[#6E5D53] dark:border-[#4A382C]">
                <tr>
                  <th className="py-2 font-semibold">Product</th>
                  <th className="py-2 font-semibold text-right">Ordered</th>
                  <th className="py-2 font-semibold text-right">Reserved</th>
                  <th className="py-2 font-semibold text-right">Dispatched</th>
                  <th className="py-2 font-semibold text-right">Avail Now</th>
                  <th className="py-2 font-semibold text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40 dark:divide-[#4A382C]/60">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5">
                      <div className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                        {getProductName(item.productId)}
                      </div>
                      <div className="text-[11px] text-[#6E5D53]">
                        {getProductSku(item.productId)} · {formatCents(item.unitPriceCents)}
                      </div>
                    </td>
                    <td className="py-2.5 text-right">{item.quantity}</td>
                    <td className="py-2.5 text-right">{item.reservedQty}</td>
                    <td className="py-2.5 text-right">{item.dispatchedQty}</td>
                    <td className="py-2.5 text-right text-emerald-700">
                      {getAvailableStock(item.productId, order.warehouseId)}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                      {formatCents(computeOrderLineSubtotalCents(item))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 rounded-xl border border-[#D5CEA3]/60 bg-[#FAF8F2] p-3.5 text-right dark:border-[#4A382C] dark:bg-[#2B2019]">
            <div>Subtotal: {formatCents(totals.subtotalCents)}</div>
            <div>Discount: -{formatCents(totals.discountCents)}</div>
            <div>Tax: +{formatCents(totals.taxCents)}</div>
            <div className="mt-1 text-sm font-bold text-[#1A120B] dark:text-[#F8F5ED]">
              Grand Total: {formatCents(totals.grandTotalCents)}
            </div>
          </div>
        </div>

        {/* Customer & Timeline */}
        <div className="space-y-5 text-xs">
          <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 dark:border-[#4A382C] dark:bg-[#241A14]">
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Customer & Logistics
            </h2>
            <dl className="mt-3 space-y-2">
              <div>
                <dt className="text-[#6E5D53]">Customer</dt>
                <dd className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                  {customer?.name} ({customer?.company})
                </dd>
              </div>
              <div>
                <dt className="text-[#6E5D53]">Warehouse</dt>
                <dd className="font-semibold">{getWarehouseName(order.warehouseId)}</dd>
              </div>
              <div>
                <dt className="text-[#6E5D53]">Expected Dispatch</dt>
                <dd className="font-semibold">{order.expectedDispatchDate}</dd>
              </div>
              <div>
                <dt className="text-[#6E5D53]">Notes</dt>
                <dd className="text-[#6E5D53]">{order.notes || "—"}</dd>
              </div>
            </dl>
          </div>

          <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 dark:border-[#4A382C] dark:bg-[#241A14]">
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Order Timeline
            </h2>
            <div className="mt-3 space-y-3">
              {order.timeline.map((ev) => (
                <div
                  key={ev.id}
                  className="border-l-2 border-[#3C2A21] pl-3 dark:border-[#D5CEA3]"
                >
                  <p className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                    {ev.action}
                  </p>
                  <p className="text-[11px] text-[#6E5D53]">{ev.detail}</p>
                  <p className="text-[10px] text-[#8A735D]">
                    {ev.timestamp} · {ev.actor}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Edit Draft/Pending Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120B]/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#D5CEA3] bg-[#FAF8F2] p-6 shadow-xl text-xs">
            <h2 className="text-base font-semibold text-[#1A120B]">
              Edit {order.orderNumber}
            </h2>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block font-semibold">Expected Dispatch Date</label>
                <input
                  type="date"
                  value={dispatchDraft}
                  onChange={(e) => setDispatchDraft(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Notes</label>
                <textarea
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="rounded-lg border border-[#D5CEA3] bg-white px-4 py-2 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateDraftOrder(order.id, {
                      expectedDispatchDate: dispatchDraft,
                      notes: notesDraft,
                    });
                    setEditOpen(false);
                  }}
                  className="rounded-lg bg-[#3C2A21] px-4 py-2 font-semibold text-[#E5E5CB]"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={cancelOpen}
        title="Cancel Sales Order"
        description={`Cancel ${order.orderNumber}? Only eligible unfulfilled stock reservations will be released; already dispatched quantities remain unaffected.`}
        confirmLabel="Cancel Order"
        confirmTone="danger"
        onConfirm={() => {
          const res = cancelOrder(order.id);
          if (!res.ok) setActionError(res.error ?? "Unable to cancel order.");
          setCancelOpen(false);
        }}
        onClose={() => setCancelOpen(false)}
      />
    </div>
  );
}
