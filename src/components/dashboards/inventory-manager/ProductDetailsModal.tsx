"use client";

import React from "react";
import { X } from "lucide-react";
import { StatusBadge, formatDate } from "@/components/dashboards/super-admin/ui";
import {
  calculateEligibleAvailableStock,
  deriveStockStatus,
  formatCents,
} from "@/lib/inventory-manager/calculations";
import type {
  InventoryWarehouse,
  Product,
  ProductCategory,
  StockBalance,
  StockMovement,
} from "@/types/inventory-manager";

export function ProductDetailsModal({
  product,
  categories,
  warehouses,
  balances,
  movements,
  onClose,
}: {
  product: Product | null;
  categories: ProductCategory[];
  warehouses: InventoryWarehouse[];
  balances: StockBalance[];
  movements: StockMovement[];
  onClose: () => void;
}) {
  if (!product) return null;

  const categoryName =
    categories.find((c) => c.id === product.categoryId)?.name ?? "Uncategorized";
  const productBalances = balances.filter((b) => b.productId === product.id);
  const productMovements = movements
    .filter((m) => m.productId === product.id)
    .slice(0, 5);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#DBE2EF] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#DBE2EF] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#112D4E]">
              {product.name}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {product.sku} • Barcode: {product.barcode} • {categoryName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-5 text-xs">
          <p className="text-slate-600">{product.description}</p>

          <dl className="grid grid-cols-2 gap-3 rounded-lg bg-[#F8FAFD] p-3.5 sm:grid-cols-4">
            <div>
              <dt className="text-slate-500">Cost Price</dt>
              <dd className="mt-0.5 font-semibold text-[#112D4E]">
                {formatCents(product.costPriceCents)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Selling Price</dt>
              <dd className="mt-0.5 font-semibold text-[#112D4E]">
                {formatCents(product.sellingPriceCents)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Min / Max</dt>
              <dd className="mt-0.5 font-medium text-[#112D4E]">
                {product.minStockLevel} / {product.maxStockLevel}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Status</dt>
              <dd className="mt-0.5">
                <StatusBadge
                  status={
                    product.status === "Active"
                      ? "active"
                      : product.status === "Draft"
                      ? "trial"
                      : "disabled"
                  }
                  label={product.status}
                />
              </dd>
            </div>
          </dl>

          <div>
            <h3 className="mb-2 font-semibold text-[#112D4E]">
              Stock by Warehouse
            </h3>
            {productBalances.length === 0 ? (
              <p className="text-slate-500">No warehouse balances recorded.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#DBE2EF]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFD] text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">Warehouse</th>
                      <th className="px-3 py-2 font-medium">On-Hand</th>
                      <th className="px-3 py-2 font-medium">Reserved</th>
                      <th className="px-3 py-2 font-medium">Eligible Avail.</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DBE2EF]/70">
                    {productBalances.map((b) => {
                      const whName =
                        warehouses.find((w) => w.id === b.warehouseId)?.name ??
                        b.warehouseId;
                      const eligible = calculateEligibleAvailableStock(b);
                      const status = deriveStockStatus(
                        b,
                        product.minStockLevel,
                        product.maxStockLevel
                      );
                      return (
                        <tr key={b.id}>
                          <td className="px-3 py-2 font-medium text-[#112D4E]">
                            {whName}
                          </td>
                          <td className="px-3 py-2">{b.onHandQty}</td>
                          <td className="px-3 py-2">{b.reservedQty}</td>
                          <td className="px-3 py-2 font-semibold text-[#112D4E]">
                            {eligible}
                          </td>
                          <td className="px-3 py-2">
                            <StatusBadge
                              status={
                                status === "In Stock"
                                  ? "active"
                                  : status === "Low Stock"
                                  ? "warning"
                                  : "suspended"
                              }
                              label={status}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <h3 className="mb-2 font-semibold text-[#112D4E]">
              Recent Stock Movements
            </h3>
            {productMovements.length === 0 ? (
              <p className="text-slate-500">No recent movements recorded.</p>
            ) : (
              <div className="space-y-1.5">
                {productMovements.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-lg border border-[#DBE2EF]/70 bg-[#F8FAFD] px-3 py-2"
                  >
                    <div>
                      <span className="font-semibold text-[#112D4E]">
                        {m.movementType}
                      </span>{" "}
                      <span className="text-slate-500">({m.reference})</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`font-semibold ${
                          m.quantity >= 0 ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                      </span>
                      <span className="text-slate-400">{formatDate(m.date)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-between border-t border-[#DBE2EF] pt-3 text-[11px] text-slate-500">
            <span>Created: {formatDate(product.createdAt)}</span>
            <span>Last Updated: {formatDate(product.updatedAt)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
