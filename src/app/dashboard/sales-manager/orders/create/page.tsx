"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { useSales } from "@/components/dashboards/sales-manager/SalesContext";
import { PageHeader } from "@/components/dashboards/super-admin/ui";
import {
  computeOrderLineSubtotalCents,
  computeOrderTotalsCents,
  formatCents,
} from "@/lib/sales-manager/calculations";

interface OrderLineDraft {
  id: string;
  productId: string;
  quantity: number;
  unitPriceCents: number;
  discountCents: number;
}

export default function CreateSalesOrderPage() {
  const router = useRouter();
  const {
    customers,
    warehouses,
    products,
    permissions,
    getAvailableStock,
    createOrder,
  } = useSales();

  const activeCustomers = customers.filter((c) => c.status === "Active");
  const activeProducts = products.filter((p) => p.status === "Active");

  const [customerId, setCustomerId] = useState(activeCustomers[0]?.id ?? "");
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? "wh-chi");
  const [expectedDispatchDate, setExpectedDispatchDate] = useState("2026-12-29");
  const [orderDiscountDollars, setOrderDiscountDollars] = useState("0");
  const [notes, setNotes] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [lines, setLines] = useState<OrderLineDraft[]>([
    {
      id: "sol-1",
      productId: activeProducts[0]?.id ?? "prod-1",
      quantity: 2,
      unitPriceCents: activeProducts[0]?.sellingPriceCents ?? 46500,
      discountCents: 0,
    },
  ]);

  const selectedCustomer = customers.find((c) => c.id === customerId);

  const lineAvailability = useMemo(
    () =>
      lines.map((line) => {
        const available = getAvailableStock(line.productId, warehouseId);
        return {
          lineId: line.id,
          available,
          insufficient: line.quantity > available,
        };
      }),
    [lines, warehouseId, getAvailableStock]
  );

  const hasInsufficientStock = lineAvailability.some((a) => a.insufficient);

  const totals = useMemo(() => {
    const extraDisc = permissions.canApplyDiscounts
      ? Math.max(0, Math.round((Number(orderDiscountDollars) || 0) * 100))
      : 0;
    return computeOrderTotalsCents({
      items: lines,
      orderDiscountCents: extraDisc,
      taxRateBps: 825,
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

  const handleSubmit = (confirmAndReserve: boolean) => {
    setErrorMsg(null);
    const extraDisc = permissions.canApplyDiscounts
      ? Math.max(0, Math.round((Number(orderDiscountDollars) || 0) * 100))
      : 0;

    const res = createOrder(
      {
        customerId,
        warehouseId,
        expectedDispatchDate,
        orderDiscountCents: extraDisc,
        taxRateBps: 825,
        notes,
        items: lines.map((l) => ({
          productId: l.productId,
          quantity: Math.max(1, Math.round(l.quantity)),
          unitPriceCents: l.unitPriceCents,
          discountCents: l.discountCents,
        })),
      },
      confirmAndReserve
    );

    if (!res.ok) {
      setErrorMsg(res.error ?? "Unable to create order.");
      return;
    }

    router.push(`/dashboard/sales-manager/orders/${res.orderId}`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Create Sales Order"
        description="Select a customer, origin warehouse, and product lines. Stock availability is validated before reservation."
        backHref="/dashboard/sales-manager/orders"
        backLabel="Back to Sales Orders"
      />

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
                <label className="mb-1 block font-semibold">Customer</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-[#1A120B]"
                >
                  {activeCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.company})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Origin Warehouse</label>
                <select
                  value={warehouseId}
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
                <strong>{selectedCustomer.company}</strong> · {selectedCustomer.email} ·{" "}
                {selectedCustomer.address}, {selectedCustomer.city}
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
                          value={line.productId}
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
                          Eligible available stock: {avail?.available ?? 0} units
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
            <div className="flex justify-between">
              <dt className="text-[#6E5D53]">Estimated Tax (8.25%)</dt>
              <dd className="font-medium text-[#1A120B] dark:text-[#F8F5ED]">
                {formatCents(totals.taxCents)}
              </dd>
            </div>
            <div className="flex justify-between border-t border-[#D5CEA3]/60 pt-2 text-sm font-bold text-[#1A120B] dark:text-[#F8F5ED]">
              <dt>Grand Total</dt>
              <dd>{formatCents(totals.grandTotalCents)}</dd>
            </div>
          </dl>

          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              disabled={hasInsufficientStock || !permissions.canReserveStock}
              onClick={() => handleSubmit(true)}
              className="w-full rounded-xl bg-[#3C2A21] px-4 py-2.5 font-semibold text-[#E5E5CB] hover:bg-[#1A120B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Confirm & Reserve Stock
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              className="w-full rounded-xl border border-[#D5CEA3] bg-[#FAF8F2] px-4 py-2.5 font-semibold text-[#1A120B] hover:bg-[#EFEBD6]"
            >
              Save as Pending Confirmation
            </button>
          </div>
          {hasInsufficientStock && (
            <p className="mt-2.5 text-[11px] font-medium text-rose-700">
              Cannot confirm & reserve while one or more lines exceed available stock.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
