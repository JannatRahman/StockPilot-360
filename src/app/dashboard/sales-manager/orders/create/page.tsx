"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { useSales } from "@/components/dashboards/sales-manager/SalesContext";
import { PageHeader } from "@/components/dashboards/super-admin/ui";
import {
  computeOrderLineSubtotalCents,
  computeOrderTotalsCents,
  formatCents,
} from "@/lib/sales-manager/calculations";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";
import { apiRequest } from "@/lib/api-client";

const LIVE_CATALOG_PAGE_SIZE = 100;

interface LiveProduct {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  status: string;
}

interface LiveProductsResponse {
  items: LiveProduct[];
  total: number;
  page: number;
  pageSize: number;
}

interface LiveInventoryRecord {
  productId: string;
  productSku: string;
  productName: string;
  productStatus: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  quantity: string;
  availableQuantity: string;
  updatedAt: string;
}

interface LiveInventoryResponse {
  items: LiveInventoryRecord[];
  total: number;
  page: number;
  pageSize: number;
}
interface LiveWarehousesResponse { items: Array<{ id: string; code: string; name: string; isActive: boolean }>; total: number }
interface LiveCustomer { id: string; name: string; email: string | null; phone: string | null; address: string | null; isActive: boolean }
interface LiveCustomersResponse { items: LiveCustomer[]; total: number }
interface LiveSalesOrder { id: string; organizationId: string; orderNumber: string; status: string }

interface OrderLineDraft {
  id: string;
  productId: string;
  quantity: number;
  unitPriceCents: number;
  discountCents: number;
}

export default function CreateSalesOrderPage() {
  const router = useRouter();
  const organization = useOrganization();
  const currentOrgRef = useRef(organization.organizationId);
  const generationRef = useRef(0);
  useEffect(() => { currentOrgRef.current = organization.organizationId; generationRef.current += 1; }, [organization.organizationId]);
  const liveCustomers = useLiveApiQuery<LiveCustomersResponse>(organization.organizationId ? `/api/v1/customers?organizationId=${encodeURIComponent(organization.organizationId)}&isActive=true&page=1&pageSize=100` : null);
  const liveProducts = useLiveApiQuery<LiveProductsResponse>(
    organization.organizationId
      ? `/api/v1/products?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=${LIVE_CATALOG_PAGE_SIZE}`
      : null,
  );
  const liveInventory = useLiveApiQuery<LiveInventoryResponse>(
    organization.organizationId
      ? `/api/v1/inventory?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=${LIVE_CATALOG_PAGE_SIZE}`
      : null,
  );
  const liveWarehouses = useLiveApiQuery<LiveWarehousesResponse>(
    organization.organizationId
      ? `/api/v1/warehouses?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=100`
      : null,
  );
  const {
    permissions,
  } = useSales();

  const activeCustomers = liveCustomers.data?.items ?? [];
  const activeProducts = (liveProducts.data?.items ?? []).filter((p) => p.status === "ACTIVE").map((p) => ({ ...p, sellingPriceCents: 0 }));
  const warehouses = (liveWarehouses.data?.items ?? []).filter((w) => w.isActive);
  const [customerId, setCustomerId] = useState(activeCustomers[0]?.id ?? "");
  const activeCustomerId = activeCustomers.some((customer) => customer.id === customerId) ? customerId : activeCustomers[0]?.id ?? "";
  const [orderNumber, setOrderNumber] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const activeWarehouseId = warehouseId || warehouses[0]?.id || "";
  const [expectedDispatchDate, setExpectedDispatchDate] = useState("2026-12-29");
  const [orderDiscountDollars, setOrderDiscountDollars] = useState("0");
  const [notes, setNotes] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [lines, setLines] = useState<OrderLineDraft[]>([
    {
      id: "sol-1",
      productId: activeProducts[0]?.id ?? "prod-1",
      quantity: 2,
      unitPriceCents: activeProducts[0]?.sellingPriceCents ?? 46500,
      discountCents: 0,
    },
  ]);

  const selectedCustomer = activeCustomers.find((c) => c.id === activeCustomerId);

  const lineAvailability = lines.map((line) => {
        const productId = activeProducts.some((product) => product.id === line.productId) ? line.productId : activeProducts[0]?.id ?? "";
        const available = Number(liveInventory.data?.items.find((record) => record.productId === productId && record.warehouseId === activeWarehouseId)?.availableQuantity ?? 0);
        return {
          lineId: line.id,
          available,
          insufficient: line.quantity > available,
        };
      });

  const hasInsufficientStock = lineAvailability.some((a) => a.insufficient);

  const totals = useMemo(() => {
    const extraDisc = permissions.canApplyDiscounts
      ? Math.max(0, Math.round((Number(orderDiscountDollars) || 0) * 100))
      : 0;
    return computeOrderTotalsCents({
      items: lines,
      orderDiscountCents: extraDisc,
      taxRateBps: 0,
    });
  }, [lines, orderDiscountDollars, permissions.canApplyDiscounts]);

  const handleAddLine = () => {
    const p = activeProducts[0];
    setLines((prev) => [
      ...prev,
      {
        id: `sol-${Date.now()}`,
        productId: p?.id ?? "prod-1",
        quantity: 1,
        unitPriceCents: p?.sellingPriceCents ?? 1000,
        discountCents: 0,
      },
    ]);
  };

  const handleSubmit = async (confirmAndReserve: boolean) => {
    setErrorMsg(null);
    if (!selectedCustomer || !activeWarehouseId || !organization.organizationId || !orderNumber.trim() || submitting) {
      setErrorMsg("Select a live customer and warehouse, and enter an order number before saving.");
      return;
    }
    if (Number(orderDiscountDollars) > 0 || lines.some((line) => line.discountCents > 0)) {
      setErrorMsg("The persistent sales order API does not accept line or order discounts. Set discounts to zero before saving.");
      return;
    }
    const orgId = organization.organizationId;
    const generation = generationRef.current;
    setSubmitting(true);
    try {
      const created = await apiRequest<LiveSalesOrder>("/api/v1/sales-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-organization-id": orgId, "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({
          customerId: selectedCustomer.id,
          warehouseId: activeWarehouseId,
          orderNumber: orderNumber.trim(),
          note: `${notes}${expectedDispatchDate ? `\nExpected dispatch: ${expectedDispatchDate}` : ""}`.trim() || null,
          items: lines.map((line) => ({ productId: activeProducts.some((product) => product.id === line.productId) ? line.productId : activeProducts[0]?.id ?? "", quantity: Number(line.quantity).toFixed(4), unitPrice: (line.unitPriceCents / 100).toFixed(4) })),
        }),
      });
      if (currentOrgRef.current !== orgId || generationRef.current !== generation) return;
      if (created.organizationId !== orgId) throw new Error("The backend returned an order outside the selected organization.");
      if (confirmAndReserve) {
        try {
          const confirmed = await apiRequest<LiveSalesOrder>(`/api/v1/sales-orders/${encodeURIComponent(created.id)}/confirm`, { method: "POST", headers: { "x-organization-id": orgId } });
          if (currentOrgRef.current !== orgId || generationRef.current !== generation) return;
          if (confirmed.status !== "CONFIRMED") throw new Error("The backend did not confirm the order reservation.");
        } catch (error) {
          if (currentOrgRef.current === orgId && generationRef.current === generation) setErrorMsg(`Order ${created.orderNumber} was saved as a draft, but confirmation/reservation failed: ${error instanceof Error ? error.message : "request failed"}`);
          return;
        }
      }
      router.push(`/dashboard/sales-manager/orders/${created.id}`);
    } catch (error) {
      if (currentOrgRef.current === orgId && generationRef.current === generation) setErrorMsg(error instanceof Error ? error.message : "Unable to save sales order.");
    } finally {
      if (currentOrgRef.current === orgId && generationRef.current === generation) setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Create Sales Order"
        description="Select a customer, origin warehouse, and product lines. Stock availability is validated before reservation."
        backHref="/dashboard/sales-manager/orders"
        backLabel="Back to Sales Orders"
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Live Product Catalog
            </h2>
            <span className="text-xs text-slate-500 dark:text-[#BDB5AA]">
              {liveProducts.data?.total ?? 0} total products
            </span>
          </div>
          <LiveDataStatusStrip
            label="product catalog"
            loading={organization.loading || liveProducts.loading}
            error={organization.error || liveProducts.error}
            empty={
              !organization.loading &&
              !liveProducts.loading &&
              !organization.error &&
              !liveProducts.error &&
              (liveProducts.data?.total ?? 0) === 0
            }
            organizationName={organization.organization?.name}
            onRefresh={() => {
                organization.refetch();
              liveProducts.refetch();
                liveWarehouses.refetch();
            }}
            emptyMessage="No live products found for this organization."
          />
          {!organization.loading &&
          !liveProducts.loading &&
          !organization.error &&
          !liveProducts.error &&
          liveProducts.data?.items.length ? (
            <ul className="mt-2 divide-y divide-[#D5CEA3]/50">
              {liveProducts.data.items.map((product) => (
                <li key={product.id} className="py-2 text-xs">
                  <p className="font-medium text-[#1A120B] dark:text-[#F8F5ED]">
                    {product.name} ({product.sku}) · {product.status}
                  </p>
                  <p className="mt-0.5 text-slate-600 dark:text-[#BDB5AA]">
                    {product.description ?? "No description provided."}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className="rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Live Inventory Availability
            </h2>
            <span className="text-xs text-slate-500 dark:text-[#BDB5AA]">
              {liveInventory.data?.total ?? 0} total balance records
            </span>
          </div>
          <LiveDataStatusStrip
            label="inventory records"
            loading={organization.loading || liveInventory.loading}
            error={organization.error || liveInventory.error}
            empty={
              !organization.loading &&
              !liveInventory.loading &&
              !organization.error &&
              !liveInventory.error &&
              (liveInventory.data?.total ?? 0) === 0
            }
            organizationName={organization.organization?.name}
            onRefresh={() => {
              organization.refetch();
              liveInventory.refetch();
            }}
            emptyMessage="No live inventory balance records found for this organization."
          />
          {!organization.loading &&
          !liveInventory.loading &&
          !organization.error &&
          !liveInventory.error &&
          liveInventory.data?.items.length ? (
            <ul className="mt-2 divide-y divide-[#D5CEA3]/50">
              {liveInventory.data.items.map((record) => (
                <li key={`${record.warehouseId}:${record.productId}`} className="py-2 text-xs">
                  <p className="font-medium text-[#1A120B] dark:text-[#F8F5ED]">
                    {record.productName} ({record.productSku}) · {record.productStatus}
                  </p>
                  <p className="mt-0.5 text-slate-600 dark:text-[#BDB5AA]">
                    {record.warehouseName} ({record.warehouseCode}) · Quantity {record.quantity}
                  </p>
                  <p className="mt-0.5 text-slate-500 dark:text-[#BDB5AA]">
                    Updated: {record.updatedAt}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
          {errorMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Customer & Warehouse */}
          <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 text-xs dark:border-[#4A382C] dark:bg-[#241A14]">
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Customer & Fulfillment Warehouse
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold">Sales Order Number</label>
                <input value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} maxLength={64} placeholder="SO-1001" className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-[#1A120B]" />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Customer</label>
                <LiveDataStatusStrip label="customers" loading={organization.loading || liveCustomers.loading} error={organization.error || liveCustomers.error} empty={!organization.loading && !liveCustomers.loading && !organization.error && !liveCustomers.error && activeCustomers.length === 0} organizationName={organization.organization?.name} onRefresh={() => liveCustomers.refetch()} emptyMessage="No active live customers are available for this organization." />
                <select
                  value={activeCustomerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-[#1A120B]"
                >
                  {activeCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Origin Warehouse</label>
                <select
                  value={activeWarehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-[#1A120B]"
                >
              {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Expected Dispatch</label>
                <input
                  type="date"
                  value={expectedDispatchDate}
                  onChange={(e) => setExpectedDispatchDate(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-[#1A120B]"
                />
              </div>
            </div>

            {selectedCustomer && (
              <div className="mt-3 rounded-xl border border-[#D5CEA3]/60 bg-[#FAF8F2] px-3.5 py-2.5 text-[11px] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#BDB5AA]">
                <strong>{selectedCustomer.name}</strong> · {selectedCustomer.email ?? "No email"} · {selectedCustomer.address ?? "No address"}
              </div>
            )}
          </div>

          {/* Line Items */}
          <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 text-xs dark:border-[#4A382C] dark:bg-[#241A14]">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                  Order Line Items
                </h2>
                <p className="text-[11px] text-[#6E5D53]">
                  Price override:{" "}
                  {permissions.canOverridePrices ? "Enabled" : "Locked to catalog price"} ·
                  Discounts: {permissions.canApplyDiscounts ? "Enabled" : "Disabled"}
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddLine}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-1.5 font-semibold text-[#3C2A21] hover:bg-[#EFEBD6]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Line
              </button>
            </div>

            <div className="space-y-3">
              {lines.map((line, idx) => {
                const avail = lineAvailability[idx];
                return (
                  <div
                    key={line.id}
                    className={`rounded-xl border p-3 ${
                      avail?.insufficient
                        ? "border-rose-300 bg-rose-50/70"
                        : "border-[#D5CEA3]/70 bg-[#FAF8F2]"
                    }`}
                  >
                    <div className="grid grid-cols-12 items-center gap-2">
                      <div className="col-span-12 sm:col-span-5">
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-[#6E5D53]">
                          Product (Catalog)
                        </label>
                        <select
                          value={activeProducts.some((product) => product.id === line.productId) ? line.productId : activeProducts[0]?.id ?? ""}
                          onChange={(e) => {
                            const p = activeProducts.find((prod) => prod.id === e.target.value);
                            setLines((prev) =>
                              prev.map((l) =>
                                l.id === line.id
                                  ? {
                                      ...l,
                                      productId: e.target.value,
                                      unitPriceCents: p?.sellingPriceCents ?? l.unitPriceCents,
                                    }
                                  : l
                              )
                            );
                          }}
                          className="w-full rounded-lg border border-[#D5CEA3] bg-white px-2.5 py-1.5 text-[#1A120B]"
                        >
                          {activeProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.sku} — {p.name} ({formatCents(p.sellingPriceCents)})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-4 sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-[#6E5D53]">
                          Qty
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={line.quantity}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l) =>
                                l.id === line.id
                                  ? { ...l, quantity: Number(e.target.value) }
                                  : l
                              )
                            )
                          }
                          className="w-full rounded-lg border border-[#D5CEA3] bg-white px-2.5 py-1.5 text-right text-[#1A120B]"
                        />
                      </div>

                      <div className="col-span-4 sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-[#6E5D53]">
                          Unit Price
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          disabled={!permissions.canOverridePrices}
                          value={(line.unitPriceCents / 100).toFixed(2)}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l) =>
                                l.id === line.id
                                  ? {
                                      ...l,
                                      unitPriceCents: Math.max(
                                        0,
                                        Math.round((Number(e.target.value) || 0) * 100)
                                      ),
                                    }
                                  : l
                              )
                            )
                          }
                          className="w-full rounded-lg border border-[#D5CEA3] bg-white px-2.5 py-1.5 text-right text-[#1A120B] disabled:bg-[#EFEBD6]/60 disabled:text-[#6E5D53]"
                        />
                      </div>

                      <div className="col-span-3 sm:col-span-2 text-right">
                        <span className="mb-1 block text-[10px] font-semibold uppercase text-[#6E5D53]">
                          Line Total
                        </span>
                        <span className="font-bold text-[#1A120B]">
                          {formatCents(computeOrderLineSubtotalCents(line))}
                        </span>
                      </div>

                      <div className="col-span-1 flex justify-end pt-4">
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) =>
                              prev.length > 1 ? prev.filter((l) => l.id !== line.id) : prev
                            )
                          }
                          className="text-[#6E5D53] hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      {avail?.insufficient ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Insufficient stock: requested {line.quantity}, available{" "}
                          {avail.available}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          On-hand quantity: {avail?.available ?? 0} units
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4">
              <label className="mb-1 block font-semibold">Order Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Delivery instructions or customer reference..."
                className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-[#1A120B]"
              />
            </div>
          </div>
        </div>

        {/* Summary Card */}
        <div className="sp-card-surface h-fit rounded-2xl border border-[#D5CEA3]/75 bg-white p-5 text-xs dark:border-[#4A382C] dark:bg-[#241A14]">
          <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            Order Summary
          </h2>

          {permissions.canApplyDiscounts && (
            <div className="mt-4">
              <label className="mb-1 block font-semibold">Order Discount ($)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={orderDiscountDollars}
                onChange={(e) => setOrderDiscountDollars(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-[#1A120B]"
              />
            </div>
          )}

          <dl className="mt-4 space-y-2 border-t border-[#D5CEA3]/60 pt-4">
            <div className="flex justify-between">
              <dt className="text-[#6E5D53]">Subtotal</dt>
              <dd className="font-medium text-[#1A120B] dark:text-[#F8F5ED]">
                {formatCents(totals.subtotalCents)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#6E5D53]">Discount</dt>
              <dd className="font-medium text-emerald-700">
                -{formatCents(totals.discountCents)}
              </dd>
            </div>
            <div className="flex justify-between"><dt className="text-[#6E5D53]">Tax (not provided by sales order API)</dt><dd className="font-medium text-[#1A120B] dark:text-[#F8F5ED]">N/A</dd></div>
            <div className="flex justify-between border-t border-[#D5CEA3]/60 pt-2 text-sm font-bold text-[#1A120B] dark:text-[#F8F5ED]">
              <dt>Grand Total</dt>
              <dd>{formatCents(totals.grandTotalCents)}</dd>
            </div>
          </dl>

          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              disabled={submitting || !permissions.canReserveStock || !activeProducts.length || !activeWarehouseId}
              onClick={() => handleSubmit(true)}
              className="w-full rounded-xl bg-[#3C2A21] px-4 py-2.5 font-semibold text-[#E5E5CB] hover:bg-[#1A120B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Saving…" : "Confirm & Reserve Stock"}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmit(false)}
              className="w-full rounded-xl border border-[#D5CEA3] bg-[#FAF8F2] px-4 py-2.5 font-semibold text-[#1A120B] hover:bg-[#EFEBD6]"
            >
              Save as Pending Confirmation
            </button>
          </div>
          {hasInsufficientStock && (
            <p className="mt-2.5 text-[11px] font-medium text-rose-700">
              On-hand quantity is below the requested quantity. The server will recheck reservations before confirming.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
