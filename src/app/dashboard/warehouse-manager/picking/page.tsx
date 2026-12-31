"use client";

import React, { useState } from "react";
import { CheckCircle2, PackageOpen, Search, X } from "lucide-react";
import { useWarehouse } from "@/components/dashboards/warehouse-manager/WarehouseContext";
import {
  KpiCard,
  PageHeader,
  StatusBadge,
} from "@/components/dashboards/super-admin/ui";
import type { FulfillmentOrder } from "@/types/warehouse-manager";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { apiRequest } from "@/lib/api-client";
import { useOrganization } from "@/hooks/use-organization";

interface LiveSalesOrder {
  id: string; orderNumber: string; customerId: string; customer?: { name: string }; warehouseId: string; status: string;
  items: Array<{ id: string; productId: string; quantity: string; pickedQty: string; reservation?: { status: string; quantity: string } | null; product?: { name: string } }>;
}
interface LiveSalesOrderResponse { items: LiveSalesOrder[]; total: number }

export default function WarehousePickingPage() {
  const { warehouses, products } = useWarehouse();
  const organization = useOrganization();
  const ordersQuery = useLiveApiQuery<LiveSalesOrderResponse>(organization.organizationId ? `/api/v1/sales-orders?organizationId=${encodeURIComponent(organization.organizationId)}` : null);
  const fulfillments = (ordersQuery.data?.items ?? []).flatMap((order) => order.items
    .filter((item) => order.status === "CONFIRMED" && item.reservation?.status === "ACTIVE" && Number(item.pickedQty) < Math.min(Number(item.quantity), Number(item.reservation.quantity)))
    .map((item) => ({ id: order.id, salesOrderItemId: item.id, orderNumber: order.orderNumber, customer: order.customer?.name ?? order.customerId, warehouseId: order.warehouseId, productId: item.productId, locationCode: "—", requiredQty: Number(item.quantity), reservedQty: Number(item.reservation?.quantity ?? 0), pickedQty: Number(item.pickedQty), packedQty: 0, dispatchedQty: 0, orderDate: "", priority: "Standard" as const, status: Number(item.pickedQty) > 0 ? "Picking" as const : "Pending Picking" as const, notes: item.product?.name ?? item.productId })));

  const [search, setSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [activeOrder, setActiveOrder] = useState<FulfillmentOrder | null>(null);
  const [activeOrderOrganizationId, setActiveOrderOrganizationId] = useState<string | null>(null);
  const [pickedQty, setPickedQty] = useState("0");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const filtered = fulfillments.filter((f) => {
    const q = search.trim().toLowerCase();
    const prod = products.find((p) => p.id === f.productId);
    const matchesSearch =
      !q ||
      f.orderNumber.toLowerCase().includes(q) ||
      f.customer.toLowerCase().includes(q) ||
      (prod?.name.toLowerCase().includes(q) ?? false);
    const matchesWh =
      warehouseFilter === "all" || f.warehouseId === warehouseFilter;
    return matchesSearch && matchesWh;
  });

  const handlePickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;
    const qty = Number(pickedQty);
    const maxAllowed = Math.min(activeOrder.requiredQty, activeOrder.reservedQty) - activeOrder.pickedQty;
    if (Number.isNaN(qty) || qty <= 0 || qty > maxAllowed) {
      setError(`Picked quantity must be between 1 and ${maxAllowed}.`);
      return;
    }
    const requestOrganizationId = activeOrderOrganizationId;
    if (!requestOrganizationId || requestOrganizationId !== organization.organizationId) { setError("The organization changed. Reopen the order in the current organization before saving picking."); return; }
    try {
      await apiRequest("/api/v1/fulfillments", { method: "POST", headers: { "Content-Type": "application/json", "x-organization-id": requestOrganizationId }, body: JSON.stringify({ action: "PICK", orderId: activeOrder.id, salesOrderItemId: (activeOrder as FulfillmentOrder & { salesOrderItemId: string }).salesOrderItemId, quantity: qty }) });
      if (organization.organizationId === requestOrganizationId) {
        setFeedback(`Picking saved for ${activeOrder.orderNumber} (${qty} units).`);
        ordersQuery.refetch();
        setActiveOrder(null);
        setError("");
      }
    } catch (err) { if (organization.organizationId === requestOrganizationId) setError(err instanceof Error ? err.message : "Unable to save picking."); }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Order Picking"
        description="Execute warehouse picking tasks and record short-pick exceptions without exceeding reserved quantities."
      />
      <LiveDataStatusStrip label="reserved sales order lines" loading={ordersQuery.loading} error={ordersQuery.error} empty={!ordersQuery.loading && !ordersQuery.error && fulfillments.length === 0} onRefresh={ordersQuery.refetch} emptyMessage="No reserved quantities are waiting for picking." />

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

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          title="Pending Picking"
          value={
            fulfillments.filter(
              (f) => f.status === "Pending Picking" || f.status === "Picking"
            ).length
          }
          icon={PackageOpen}
        />
        <KpiCard
          title="Picked"
          value={fulfillments.filter((f) => f.pickedQty > 0).length}
          icon={CheckCircle2}
        />
        <KpiCard
          title="Total Fulfillment Orders"
          value={fulfillments.length}
          icon={PackageOpen}
        />
      </section>

      <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by order number, customer, or product..."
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

      <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
              <tr>
                <th className="px-4 py-3.5 font-medium">Order</th>
                <th className="px-3 py-3.5 font-medium">Product / Location</th>
                <th className="px-3 py-3.5 font-medium">Warehouse</th>
                <th className="px-3 py-3.5 font-medium">Req / Res / Picked</th>
                <th className="px-3 py-3.5 font-medium">Status</th>
                <th className="px-4 py-3.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/70">
              {filtered.map((f) => {
                const prod = products.find((p) => p.id === f.productId);
                const wh = warehouses.find((w) => w.id === f.warehouseId);
                const canPick =
                  f.status === "Pending Picking" || f.status === "Picking";

                return (
                  <tr key={f.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold text-[#1A120B]">
                        {f.orderNumber}
                      </p>
                      <p className="text-[11px] text-slate-500">{f.customer}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-[#1A120B]">{prod?.name}</p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {f.locationCode}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-slate-600">{wh?.code}</td>
                    <td className="px-3 py-3 font-medium text-[#1A120B]">
                      {f.requiredQty} / {f.reservedQty} /{" "}
                      <strong className="text-[#3C2A21]">{f.pickedQty}</strong>
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status="trial" label={f.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canPick ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveOrder(f);
                            setActiveOrderOrganizationId(organization.organizationId);
                  setPickedQty(String(Math.min(f.requiredQty, f.reservedQty) - f.pickedQty));
                            setNotes(f.notes);
                            setError("");
                          }}
                          className="rounded-md bg-[#1A120B] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#3C2A21]"
                        >
                          Record Pick
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {f.status}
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

      {activeOrder && activeOrderOrganizationId === organization.organizationId ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handlePickSubmit}
            className="w-full max-w-md rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
              <h2 className="text-base font-semibold text-[#1A120B]">
                Record Picking — {activeOrder.orderNumber}
              </h2>
              <button
                type="button"
                onClick={() => setActiveOrder(null)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              {error ? <p className="text-rose-600">{error}</p> : null}
              <p className="text-slate-600">
                Location: <strong className="font-mono">{activeOrder.locationCode}</strong> •
                Max Allowed: <strong>{Math.min(activeOrder.requiredQty, activeOrder.reservedQty) - activeOrder.pickedQty}</strong>
              </p>
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Picked Quantity
                </label>
                <input
                  type="number"
                  min={0}
                  max={Math.min(activeOrder.requiredQty, activeOrder.reservedQty) - activeOrder.pickedQty}
                  value={pickedQty}
                  onChange={(e) => setPickedQty(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Picking / Short-Pick Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-xs text-[#1A120B]"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveOrder(null)}
                className="rounded-lg border border-[#D5CEA3] px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white"
              >
                Save Pick
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
