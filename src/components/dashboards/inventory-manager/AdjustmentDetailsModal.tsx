"use client";

import React from "react";
import { X } from "lucide-react";
import { StatusBadge, formatDate } from "@/components/dashboards/super-admin/ui";
import type {
  AdjustmentStatus,
  InventoryWarehouse,
  Product,
  StockAdjustmentRequest,
} from "@/types/inventory-manager";

export function AdjustmentDetailsModal({
  adjustment,
  products,
  warehouses,
  onClose,
  onSimulateStatus,
}: {
  adjustment: StockAdjustmentRequest | null;
  products: Product[];
  warehouses: InventoryWarehouse[];
  onClose: () => void;
  onSimulateStatus: (id: string, status: AdjustmentStatus) => void;
}) {
  if (!adjustment) return null;

  const product = products.find((p) => p.id === adjustment.productId);
  const warehouse = warehouses.find((w) => w.id === adjustment.warehouseId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#DBE2EF] bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-[#DBE2EF] pb-3">
          <h2 className="text-base font-semibold text-[#112D4E]">
            Adjustment {adjustment.id}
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
          <dl className="grid grid-cols-2 gap-3 rounded-lg bg-[#F8FAFD] p-3.5">
            <div>
              <dt className="text-slate-500">Product</dt>
              <dd className="mt-0.5 font-semibold text-[#112D4E]">
                {product?.name ?? adjustment.productId} ({product?.sku})
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Warehouse</dt>
              <dd className="mt-0.5 font-medium text-[#112D4E]">
                {warehouse?.name ?? adjustment.warehouseId}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">System / Physical</dt>
              <dd className="mt-0.5 font-medium text-[#112D4E]">
                {adjustment.systemQty} → {adjustment.physicalQty}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Difference</dt>
              <dd
                className={`mt-0.5 font-bold ${
                  adjustment.difference >= 0 ? "text-emerald-600" : "text-rose-600"
                }`}
              >
                {adjustment.difference > 0
                  ? `+${adjustment.difference}`
                  : adjustment.difference}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Reason</dt>
              <dd className="mt-0.5 text-[#112D4E]">{adjustment.reason}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Status</dt>
              <dd className="mt-0.5">
                <StatusBadge
                  status={
                    adjustment.status === "Pending"
                      ? "trial"
                      : adjustment.status === "Approved" ||
                        adjustment.status === "Completed"
                      ? "active"
                      : "suspended"
                  }
                  label={adjustment.status}
                />
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Requested By</dt>
              <dd className="mt-0.5 text-[#112D4E]">
                {adjustment.requestedBy} ({formatDate(adjustment.requestedDate)})
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Approval / Movement Ref</dt>
              <dd className="mt-0.5 text-[#112D4E]">
                {adjustment.reviewedBy
                  ? `${adjustment.reviewedBy} • ${adjustment.relatedMovementRef ?? "Pending post"}`
                  : "Awaiting review"}
              </dd>
            </div>
          </dl>

          <div>
            <p className="font-medium text-[#112D4E]">Notes</p>
            <p className="mt-1 text-slate-600">{adjustment.notes}</p>
          </div>

          {adjustment.status === "Pending" ? (
            <div className="border-t border-[#DBE2EF] pt-3">
              <p className="mb-2 text-[11px] text-slate-500">
                Demo Prototype Controls (simulated local state transition only):
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSimulateStatus(adjustment.id, "Approved");
                    onClose();
                  }}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  Simulate Approve
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSimulateStatus(adjustment.id, "Rejected");
                    onClose();
                  }}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                >
                  Simulate Reject
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
