import { daysDifference } from "@/components/modules/finance/calculations";
import type { BatchStatus, SalesOrderStatus, StockBatch } from "@/types/sales";

export const SALES_REFERENCE_DATE = "2026-12-26";

export const ORDER_WORKFLOW: SalesOrderStatus[] = [
  "PENDING",
  "RESERVED",
  "PACKED",
  "DISPATCHED",
  "DELIVERED",
];

export function getBatchExpiryStatus(
  expiryDate: string,
  referenceDate: string = SALES_REFERENCE_DATE,
): { status: BatchStatus; daysUntilExpiry: number; label: string } {
  const days = daysDifference(referenceDate, expiryDate);
  if (days < 0) {
    return {
      status: "EXPIRED",
      daysUntilExpiry: days,
      label: `Expired ${Math.abs(days)}d ago`,
    };
  }
  if (days <= 30) {
    return {
      status: "EXPIRING_SOON",
      daysUntilExpiry: days,
      label: days === 0 ? "Expires today" : `Expires in ${days}d`,
    };
  }
  return {
    status: "VALID",
    daysUntilExpiry: days,
    label: `Valid (${days}d left)`,
  };
}

export function isBatchExpired(
  batch: Pick<StockBatch, "expiryDate">,
  referenceDate: string = SALES_REFERENCE_DATE,
): boolean {
  return getBatchExpiryStatus(batch.expiryDate, referenceDate).status === "EXPIRED";
}

export function getOrderStatusBadgeVariant(
  status: SalesOrderStatus,
): "neutral" | "info" | "warning" | "primary" | "success" | "danger" {
  switch (status) {
    case "PENDING":
      return "warning";
    case "RESERVED":
      return "info";
    case "PACKED":
      return "primary";
    case "DISPATCHED":
      return "info";
    case "DELIVERED":
      return "success";
    case "CANCELLED":
      return "danger";
  }
}

export function getOrderStatusLabel(status: SalesOrderStatus): string {
  switch (status) {
    case "PENDING":
      return "Pending";
    case "RESERVED":
      return "Reserved";
    case "PACKED":
      return "Packed";
    case "DISPATCHED":
      return "Dispatched";
    case "DELIVERED":
      return "Delivered";
    case "CANCELLED":
      return "Cancelled";
  }
}
