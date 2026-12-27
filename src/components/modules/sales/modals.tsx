"use client";

import { useState } from "react";
import {
  IconAlertTriangle,
  IconX,
} from "@/components/modules/finance/icons";
import { StatusBadge } from "@/components/modules/finance/ui";
import {
  getBatchExpiryStatus,
  SALES_REFERENCE_DATE,
} from "@/components/modules/sales/helpers";
import { formatDateShort, formatNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { SalesOrder, StockBatch } from "@/types/sales";

export function ConfirmActionModal({
  open,
  title,
  description,
  confirmLabel,
  tone = "danger",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: "danger" | "primary";
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 bg-[#0d1512]/50 backdrop-blur-[2px]"
        onClick={onCancel}
      />
      <div className="relative w-full max-w-md rounded-2xl border border-[#e5eae5] bg-white p-6 shadow-2xl dark:border-[#24352e] dark:bg-[#141f1b]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className={cn(
                "grid size-10 shrink-0 place-items-center rounded-xl",
                tone === "danger"
                  ? "bg-[#fef1f0] text-[#a6261c] dark:bg-[#311614] dark:text-[#f5978f]"
                  : "bg-[#edf5ef] text-[#174d3b] dark:bg-[#173329] dark:text-[#72cfa0]",
              )}
            >
              <IconAlertTriangle className="size-5" />
            </span>
            <div>
              <h2
                id="confirm-modal-title"
                className="text-base font-semibold text-[#17231f] dark:text-[#e8f0ec]"
              >
                {title}
              </h2>
              <p className="mt-1.5 text-sm leading-5 text-[#5a6962] dark:text-[#9db0a7]">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="text-[#78867f] hover:text-[#17231f] dark:hover:text-[#e8f0ec]"
          >
            <IconX className="size-4" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-[#e5eae5] px-4 py-2 text-sm font-medium text-[#5a6962] hover:bg-[#f2f5f1] dark:border-[#24352e] dark:text-[#b2c2ba] dark:hover:bg-[#192621]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={cn(
              "rounded-xl px-4 py-2 text-sm font-semibold text-white transition",
              tone === "danger"
                ? "bg-[#b42318] hover:bg-[#912018]"
                : "bg-[#174d3b] hover:bg-[#103d2e] dark:bg-[#2f8c6a] dark:hover:bg-[#3ca37c]",
            )}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function DispatchOrderModal({
  order,
  batches,
  onClose,
  onConfirmDispatch,
}: {
  order: SalesOrder | null;
  batches: StockBatch[];
  onClose: () => void;
  onConfirmDispatch: (input: {
    orderId: string;
    batchId: string;
    dispatchQty: number;
  }) => { ok: boolean; error?: string };
}) {
  const productBatches = order
    ? batches.filter((b) => b.productId === order.productId)
    : [];
  const remainingToDispatch = order
    ? Math.max(0, order.quantity - order.dispatchedQty)
    : 0;

  const [selectedBatchId, setSelectedBatchId] = useState<string>(
    productBatches[0]?.id ?? "",
  );
  const [dispatchQty, setDispatchQty] = useState<number>(
    remainingToDispatch >= 100 ? 60 : remainingToDispatch,
  );
  const [stepConfirm, setStepConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!order) return null;

  const selectedBatch = productBatches.find((b) => b.id === selectedBatchId) ?? productBatches[0];
  const expiryInfo = selectedBatch
    ? getBatchExpiryStatus(selectedBatch.expiryDate, SALES_REFERENCE_DATE)
    : null;
  const isExpired = expiryInfo?.status === "EXPIRED";
  const projectedBackorder = Math.max(0, remainingToDispatch - (Number(dispatchQty) || 0));

  const handleProceed = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedBatch) {
      setError("Please select a stock batch to dispatch from.");
      return;
    }
    if (isExpired) {
      setError(
        `Dispatch blocked: Batch ${selectedBatch.batchCode} expired on ${formatDateShort(selectedBatch.expiryDate)}. Expired stock cannot be dispatched — choose a valid batch.`,
      );
      return;
    }
    if (dispatchQty <= 0 || dispatchQty > remainingToDispatch) {
      setError(
        `Enter a dispatch quantity between 1 and ${remainingToDispatch} ${order.unit}.`,
      );
      return;
    }
    if (dispatchQty > selectedBatch.quantity) {
      setError(
        `Batch ${selectedBatch.batchCode} only has ${selectedBatch.quantity} ${order.unit} available.`,
      );
      return;
    }

    setStepConfirm(true);
  };

  const handleFinalConfirm = () => {
    if (!selectedBatch) return;
    const res = onConfirmDispatch({
      orderId: order.id,
      batchId: selectedBatch.id,
      dispatchQty,
    });
    if (!res.ok) {
      setError(res.error ?? "Dispatch failed.");
      setStepConfirm(false);
      return;
    }
    onClose();
  };

  if (stepConfirm && selectedBatch) {
    return (
      <ConfirmActionModal
        open
        tone="primary"
        title={`Confirm dispatch for ${order.orderNo}?`}
        description={`You are dispatching ${dispatchQty} ${order.unit} of ${order.productName} from batch ${selectedBatch.batchCode} (exp. ${formatDateShort(selectedBatch.expiryDate)}). ${
          projectedBackorder > 0
            ? `Remaining ${projectedBackorder} ${order.unit} will stay as Backorder.`
            : "This completes the full order."
        }`}
        confirmLabel="Confirm Dispatch"
        onCancel={() => setStepConfirm(false)}
        onConfirm={handleFinalConfirm}
      />
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispatch-modal-title"
    >
      <button
        type="button"
        aria-label="Close modal"
        className="absolute inset-0 bg-[#0d1512]/50 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="relative w-full max-w-lg rounded-2xl border border-[#e5eae5] bg-white p-6 shadow-2xl dark:border-[#24352e] dark:bg-[#141f1b]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="dispatch-modal-title"
              className="text-lg font-semibold text-[#17231f] dark:text-[#e8f0ec]"
            >
              Dispatch &amp; Partial Fulfillment
            </h2>
            <p className="mt-1 text-xs text-[#697870] dark:text-[#91a59b]">
              {order.orderNo} · {order.customerName} · {order.productName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-8 place-items-center rounded-lg border border-[#e5eae5] text-[#5a6962] hover:bg-[#f2f5f1] dark:border-[#24352e] dark:text-[#9db0a7]"
          >
            <IconX className="size-4" />
          </button>
        </div>

        <form onSubmit={handleProceed} className="mt-5 space-y-4">
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl bg-[#f7f8f5] p-3 dark:bg-[#192621]">
              <span className="block text-[#697870] dark:text-[#91a59b]">Ordered</span>
              <span className="mt-0.5 block text-sm font-semibold tabular-nums">
                {formatNumber(order.quantity)} {order.unit}
              </span>
            </div>
            <div className="rounded-xl bg-[#edf5ef] p-3 dark:bg-[#173329]">
              <span className="block text-[#436455] dark:text-[#9db0a7]">Dispatched</span>
              <span className="mt-0.5 block text-sm font-semibold tabular-nums text-[#174d3b] dark:text-[#72cfa0]">
                {formatNumber(order.dispatchedQty)} {order.unit}
              </span>
            </div>
            <div className="rounded-xl bg-[#fef9ec] p-3 dark:bg-[#2c220e]">
              <span className="block text-[#946209] dark:text-[#f2c46d]">Remaining</span>
              <span className="mt-0.5 block text-sm font-semibold tabular-nums text-[#946209] dark:text-[#f2c46d]">
                {formatNumber(remainingToDispatch)} {order.unit}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#5a6962] dark:text-[#9db0a7]">
              Select Stock Batch (Expiry check enforced)
            </label>
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {productBatches.map((batch) => {
                const info = getBatchExpiryStatus(
                  batch.expiryDate,
                  SALES_REFERENCE_DATE,
                );
                const active = selectedBatch?.id === batch.id;
                return (
                  <button
                    key={batch.id}
                    type="button"
                    onClick={() => {
                      setSelectedBatchId(batch.id);
                      setError(null);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left text-xs transition",
                      active
                        ? info.status === "EXPIRED"
                          ? "border-[#b42318] bg-[#fef1f0] dark:border-[#f5978f] dark:bg-[#311614]"
                          : "border-[#174d3b] bg-[#edf5ef] dark:border-[#5cb88a] dark:bg-[#173329]"
                        : "border-[#e5eae5] bg-[#fbfcfa] hover:border-[#cfd8d0] dark:border-[#24352e] dark:bg-[#192621]",
                    )}
                  >
                    <div>
                      <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                        {batch.batchCode} · {batch.quantity} {order.unit}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#697870] dark:text-[#91a59b]">
                        Expiry: {formatDateShort(batch.expiryDate)} ({info.label})
                      </p>
                    </div>
                    <StatusBadge
                      variant={
                        info.status === "EXPIRED"
                          ? "danger"
                          : info.status === "EXPIRING_SOON"
                            ? "warning"
                            : "success"
                      }
                    >
                      {info.status === "EXPIRED"
                        ? "Expired"
                        : info.status === "EXPIRING_SOON"
                          ? "Expiring"
                          : "Valid"}
                    </StatusBadge>
                  </button>
                );
              })}
            </div>
          </div>

          {isExpired && selectedBatch ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[#f3cdc9] bg-[#fef1f0] px-3.5 py-3 text-xs text-[#a6261c] dark:border-[#572622] dark:bg-[#311614] dark:text-[#f5978f]"
            >
              <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
              <p>
                <strong>Expired batch blocked:</strong> Batch{" "}
                <strong>{selectedBatch.batchCode}</strong> expired on{" "}
                {formatDateShort(selectedBatch.expiryDate)}. StockPilot 360 blocks
                dispatching expired inventory. Please select a valid batch.
              </p>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="dispatch-qty"
                className="font-semibold text-[#5a6962] dark:text-[#9db0a7]"
              >
                Dispatch Quantity ({order.unit})
              </label>
              <span className="text-[#697870] dark:text-[#91a59b]">
                Remaining Backorder:{" "}
                <strong className="text-[#17231f] dark:text-[#e8f0ec]">
                  {formatNumber(projectedBackorder)} {order.unit}
                </strong>
              </span>
            </div>
            <input
              id="dispatch-qty"
              type="number"
              min={1}
              max={remainingToDispatch}
              value={dispatchQty}
              onChange={(e) => {
                setDispatchQty(Math.max(0, Math.floor(Number(e.target.value))));
                setError(null);
              }}
              className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3.5 py-2 text-sm font-semibold tabular-nums text-[#17231f] focus:border-[#174d3b] focus:bg-white focus:outline-none dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
            />
          </div>

          {error ? (
            <p className="rounded-xl border border-[#f3cdc9] bg-[#fef1f0] px-3.5 py-2.5 text-xs font-medium text-[#a6261c] dark:border-[#572622] dark:bg-[#311614] dark:text-[#f5978f]">
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#e5eae5] px-4 py-2 text-sm font-medium text-[#5a6962] hover:bg-[#f2f5f1] dark:border-[#24352e] dark:text-[#9db0a7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isExpired}
              className="rounded-xl bg-[#174d3b] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#103d2e] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#2f8c6a] dark:hover:bg-[#3ca37c]"
            >
              Review &amp; Dispatch
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
