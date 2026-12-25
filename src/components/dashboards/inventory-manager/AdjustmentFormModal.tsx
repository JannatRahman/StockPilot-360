"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { calculateAdjustmentDifference } from "@/lib/inventory-manager/calculations";
import type {
  AdjustmentReason,
  InventoryWarehouse,
  Product,
  StockBalance,
} from "@/types/inventory-manager";

const REASONS: AdjustmentReason[] = [
  "Physical Count Discrepancy",
  "Damaged Goods",
  "Expired Goods",
  "Missing Stock",
  "Data Entry Error",
  "Other",
];

export function AdjustmentFormModal({
  open,
  products,
  warehouses,
  balances,
  onClose,
  onSubmit,
}: {
  open: boolean;
  products: Product[];
  warehouses: InventoryWarehouse[];
  balances: StockBalance[];
  onClose: () => void;
  onSubmit: (input: {
    productId: string;
    warehouseId: string;
    physicalQty: number;
    reason: AdjustmentReason;
    notes: string;
  }) => void;
}) {
  const activeProducts = products.filter((p) => p.status !== "Archived");
  const [productId, setProductId] = useState(activeProducts[0]?.id ?? "");
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? "");
  const [physicalQty, setPhysicalQty] = useState("0");
  const [reason, setReason] = useState<AdjustmentReason>(
    "Physical Count Discrepancy"
  );
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  if (!open) return null;

  const currentBalance = balances.find(
    (b) => b.productId === productId && b.warehouseId === warehouseId
  );
  const systemQty = currentBalance?.onHandQty ?? 0;
  const parsedPhysical = Number(physicalQty);
  const difference = Number.isNaN(parsedPhysical)
    ? 0
    : calculateAdjustmentDifference(parsedPhysical, systemQty);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (Number.isNaN(parsedPhysical) || parsedPhysical < 0) {
      setError("Physical quantity must be a valid non-negative number.");
      return;
    }
    if (!notes.trim()) {
      setError("Please provide adjustment notes explaining the discrepancy.");
      return;
    }
    onSubmit({
      productId,
      warehouseId,
      physicalQty: parsedPhysical,
      reason,
      notes: notes.trim(),
    });
    setNotes("");
    setError("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-xl border border-[#DBE2EF] bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#DBE2EF] pb-3">
          <h2 className="text-base font-semibold text-[#112D4E]">
            Request Stock Adjustment
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          {error ? <p className="text-rose-600">{error}</p> : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-[#112D4E]">
                Product
              </label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E]"
              >
                {activeProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#112D4E]">
                Warehouse
              </label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E]"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] p-3">
            <div>
              <p className="text-slate-500">System Qty</p>
              <p className="mt-1 text-base font-bold text-[#112D4E]">
                {systemQty}
              </p>
            </div>
            <div>
              <label className="block text-slate-500">Physical Qty *</label>
              <input
                type="number"
                min={0}
                value={physicalQty}
                onChange={(e) => setPhysicalQty(e.target.value)}
                className="mt-1 w-full rounded border border-[#DBE2EF] bg-white px-2.5 py-1 text-sm font-semibold text-[#112D4E]"
              />
            </div>
            <div>
              <p className="text-slate-500">Difference</p>
              <p
                className={`mt-1 text-base font-bold ${
                  difference > 0
                    ? "text-emerald-600"
                    : difference < 0
                    ? "text-rose-600"
                    : "text-slate-600"
                }`}
              >
                {difference > 0 ? `+${difference}` : difference}
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-[#112D4E]">
              Adjustment Reason
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as AdjustmentReason)}
              className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E]"
            >
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-medium text-[#112D4E]">
              Notes *
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Document count variance or condition details..."
              className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E]"
            />
          </div>

          <p className="text-[11px] text-slate-500">
            Submitting creates a local Pending adjustment request and does not
            directly alter warehouse stock balances.
          </p>
        </div>

        <div className="mt-6 flex justify-end gap-2.5 border-t border-[#DBE2EF] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#DBE2EF] bg-white px-4 py-2 text-xs font-medium text-[#112D4E]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#112D4E] px-4 py-2 text-xs font-medium text-white hover:bg-[#3F72AF]"
          >
            Submit Mock Request
          </button>
        </div>
      </form>
    </div>
  );
}
