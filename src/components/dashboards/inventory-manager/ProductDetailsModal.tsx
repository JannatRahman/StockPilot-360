"use client";

import React from "react";
import { X } from "lucide-react";
import { StatusBadge, formatDate } from "@/components/dashboards/super-admin/ui";
import {
  calculateEligibleAvailableStock,
  deriveStockStatus,
  formatCents,
} from "@/lib/inventory-manager/calculations";
import type { CatalogProduct } from "@/lib/inventory-catalog-api";
import type { InventoryWarehouse, Product, ProductCategory, StockBalance, StockMovement } from "@/types/inventory-manager";

function isApiCatalogProduct(product: Product | CatalogProduct): product is CatalogProduct {
  return !("barcode" in product);
}

export function ProductDetailsModal({
  product,
  categories,
  warehouses,
  balances,
  movements,
  onClose,
}: {
  product: Product | CatalogProduct | null;
  categories: ProductCategory[];
  warehouses: InventoryWarehouse[];
  balances: StockBalance[];
  movements: StockMovement[];
  onClose: () => void;
}) {
  if (!product) return null;

  const categoryName =
    categories.find((category) => category.id === product.categoryId)?.name ??
    "Uncategorized";
  const apiProduct = isApiCatalogProduct(product);
  const productBalances = apiProduct ? [] : balances.filter((balance) => balance.productId === product.id);
  const productMovements = apiProduct ? [] : movements.filter((movement) => movement.productId === product.id).slice(0, 5);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#D5CEA3] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#1A120B]">
              {product.name}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {product.sku} · Barcode: {apiProduct ? "Not connected" : product.barcode} · {categoryName}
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
          <p className="text-slate-600">{product.description || "No description"}</p>

          <dl className="grid grid-cols-2 gap-3 rounded-lg bg-[#FAF8F2] p-3.5 sm:grid-cols-4">
            <div><dt className="text-slate-500">Cost Price</dt><dd className="mt-0.5 font-semibold text-[#1A120B]">{apiProduct ? "Not connected" : formatCents(product.costPriceCents)}</dd></div>
            <div><dt className="text-slate-500">Selling Price</dt><dd className="mt-0.5 font-semibold text-[#1A120B]">{apiProduct ? "Not connected" : formatCents(product.sellingPriceCents)}</dd></div>
            <div><dt className="text-slate-500">Min / Max</dt><dd className="mt-0.5 font-medium text-[#1A120B]">{apiProduct ? "Not connected" : `${product.minStockLevel} / ${product.maxStockLevel}`}</dd></div>
            <div>
              <dt className="text-slate-500">Status</dt>
              <dd className="mt-0.5"><StatusBadge status={product.status === "Active" ? "active" : !apiProduct && product.status === "Draft" ? "trial" : "disabled"} label={product.status} /></dd>
            </div>
          </dl>

          <div>
            <h3 className="mb-2 font-semibold text-[#1A120B]">Stock by Warehouse</h3>
            {apiProduct ? <p className="text-slate-500">Stock data is not connected for this catalog product.</p> : productBalances.length === 0 ? <p className="text-slate-500">No warehouse balances recorded.</p> : (
              <div className="overflow-x-auto rounded-lg border border-[#D5CEA3]">
                <table className="w-full text-left text-xs"><thead className="bg-[#FAF8F2] text-slate-500"><tr><th className="px-3 py-2 font-medium">Warehouse</th><th className="px-3 py-2 font-medium">On-Hand</th><th className="px-3 py-2 font-medium">Reserved</th><th className="px-3 py-2 font-medium">Eligible Avail.</th><th className="px-3 py-2 font-medium">Status</th></tr></thead>
                  <tbody className="divide-y divide-[#D5CEA3]/70">{productBalances.map((balance) => {
                    const whName = warehouses.find((warehouse) => warehouse.id === balance.warehouseId)?.name ?? balance.warehouseId;
                    const eligible = calculateEligibleAvailableStock(balance);
                    const status = deriveStockStatus(balance, product.minStockLevel, product.maxStockLevel);
                    return <tr key={balance.id}><td className="px-3 py-2 font-medium text-[#1A120B]">{whName}</td><td className="px-3 py-2">{balance.onHandQty}</td><td className="px-3 py-2">{balance.reservedQty}</td><td className="px-3 py-2 font-semibold text-[#1A120B]">{eligible}</td><td className="px-3 py-2"><StatusBadge status={status === "In Stock" ? "active" : status === "Low Stock" ? "warning" : "suspended"} label={status} /></td></tr>;
                  })}</tbody>
                </table>
              </div>
            )}
          </div>
          <div>
            <h3 className="mb-2 font-semibold text-[#1A120B]">Recent Stock Movements</h3>
            {apiProduct ? <p className="text-slate-500">Stock movement data is not connected for this catalog product.</p> : productMovements.length === 0 ? <p className="text-slate-500">No recent movements recorded.</p> : <div className="space-y-1.5">{productMovements.map((movement) => <div key={movement.id} className="flex items-center justify-between rounded-lg border border-[#D5CEA3]/70 bg-[#FAF8F2] px-3 py-2"><span className="font-semibold text-[#1A120B]">{movement.movementType} <span className="font-normal text-slate-500">({movement.reference})</span></span><span className="text-slate-400">{movement.quantity >= 0 ? `+${movement.quantity}` : movement.quantity} · {formatDate(movement.date)}</span></div>)}</div>}
          </div>

          <div className="flex justify-between border-t border-[#D5CEA3] pt-3 text-[11px] text-slate-500">
            <span>Created: {formatDate(product.createdAt)}</span>
            <span>Last Updated: {formatDate(product.updatedAt)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
