"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { calculateAdjustmentDifference } from "@/lib/inventory-manager/calculations";
import type { AdjustmentReason } from "@/types/inventory-manager";
import type { InventoryBalanceRecord, InventoryWarehouseRecord } from "@/lib/inventory-live-api";

interface AdjustmentProduct { id: string; sku: string; name: string; status: string }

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
  products: AdjustmentProduct[];
  warehouses: InventoryWarehouseRecord[];
  balances: InventoryBalanceRecord[];
  onClose: () => void;
  onSubmit: (input: {
    productId: string;
    warehouseId: string;
    physicalQty: number;
    reason: AdjustmentReason;
    notes: string;
  }) => Promise<void>;
}) {
  const activeProducts = products.filter((p) => p.status !== "ARCHIVED" && p.status !== "Archived");
  const [productId, setProductId] = useState(activeProducts[0]?.id ?? "");
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? "");
  const [physicalQty, setPhysicalQty] = useState("");
  const [reason, setReason] = useState<AdjustmentReason>(
    "Physical Count Discrepancy"
  );
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const selectedProductId = activeProducts.some((product) => product.id === productId) ? productId : activeProducts[0]?.id ?? "";
  const selectedWarehouseId = warehouses.some((warehouse) => warehouse.id === warehouseId) ? warehouseId : warehouses.find((warehouse) => warehouse.isActive)?.id ?? warehouses[0]?.id ?? "";

  const currentBalance = balances.find(
    (b) => b.productId === selectedProductId && b.warehouseId === selectedWarehouseId
  );
  const systemQty = currentBalance ? Number(currentBalance.quantity) : null;
  const availableQty = currentBalance ? currentBalance.availableQuantity : null;
  const parsedPhysical = physicalQty.trim() ? Number(physicalQty) : Number.NaN;
  const difference = Number.isNaN(parsedPhysical) || systemQty === null
    ? null
    : calculateAdjustmentDifference(parsedPhysical, systemQty);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!physicalQty.trim() || Number.isNaN(parsedPhysical) || parsedPhysical < 0) {
      setError("Physical quantity must be a valid non-negative number.");
      return;
    }
    if (!currentBalance) {
      setError("A backend balance is required to compare the physical count.");
      return;
    }
    if (difference === null || difference === 0) {
      setError("The physical count matches the backend on-hand quantity; no adjustment is needed.");
      return;
    }
    if (!notes.trim()) {
      setError("Please provide adjustment notes explaining the discrepancy.");
      return;
    }
    setBusy(true);
    try {
      await onSubmit({ productId: selectedProductId, warehouseId: selectedWarehouseId, physicalQty: parsedPhysical, reason, notes: notes.trim() });
      setNotes(""); setError(""); onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to create stock adjustment.");
    } finally { setBusy(false); }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
          <h2 className="text-base font-semibold text-[#1A120B]">
            Post Stock Adjustment
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          {error ? <p className="text-rose-600">{error}</p> : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Product
              </label>
              <select
                value={selectedProductId}
                onChange={(e) => { setProductId(e.target.value); setPhysicalQty(""); }}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
              >
                {activeProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Warehouse
              </label>
              <select
                value={selectedWarehouseId}
                onChange={(e) => { setWarehouseId(e.target.value); setPhysicalQty(""); }}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] p-3">
            <div>
              <p className="text-slate-500">System Qty</p>
              <p className="mt-1 text-base font-bold text-[#1A120B]">
                {systemQty ?? "Unavailable"}
              </p>
              <p className="text-[10px] text-slate-500">Available: {availableQty ?? "Unavailable"}</p>
            </div>
            <div>
              <label className="block text-slate-500">Physical Qty *</label>
              <input
                type="number"
                min={0}
                value={physicalQty}
                onChange={(e) => setPhysicalQty(e.target.value)}
                className="mt-1 w-full rounded border border-[#D5CEA3] bg-white px-2.5 py-1 text-sm font-semibold text-[#1A120B]"
              />
            </div>
            <div>
              <p className="text-slate-500">Difference</p>
              <p
                className={`mt-1 text-base font-bold ${
                  difference !== null && difference > 0
                  ? "text-emerald-600"
                    : difference !== null && difference < 0
                    ? "text-rose-600"
                    : "text-slate-600"
                }`}
              >
                {difference === null ? "—" : difference > 0 ? `+${difference}` : difference}
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-[#1A120B]">
              Adjustment Reason
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as AdjustmentReason)}
              className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
            >
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-medium text-[#1A120B]">
              Notes *
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Document count variance or condition details..."
              className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
            />
          </div>

          <p className="text-[11px] text-slate-500">
            Submission posts a stock adjustment to the backend and updates the inventory balance immediately.
          </p>
        </div>

        <div className="mt-6 flex justify-end gap-2.5 border-t border-[#D5CEA3] pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg border border-[#D5CEA3] bg-white px-4 py-2 text-xs font-medium text-[#1A120B]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !currentBalance || !productId || !warehouseId}
            className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21] disabled:opacity-50"
          >
            {busy ? "Posting…" : "Post Adjustment"}
          </button>
        </div>
      </form>
    </div>
  );
}
