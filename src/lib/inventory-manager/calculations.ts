import type {
  BatchStatus,
  Product,
  StockBalance,
  StockStatus,
} from "@/types/inventory-manager";

export const INVENTORY_REFERENCE_DATE = "2026-12-25";

export function formatCents(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatCentsCompact(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

/**
 * Available Stock = On-hand - Reserved
 */
export function calculateAvailableStock(balance: StockBalance): number {
  return Math.max(0, balance.onHandQty - balance.reservedQty);
}

/**
 * Eligible Available Stock excludes reserved, damaged, quarantined, and expired quantities.
 * In-transit quantities are never counted as eligible available stock.
 */
export function calculateEligibleAvailableStock(balance: StockBalance): number {
  const nonEligible =
    balance.reservedQty +
    balance.damagedQty +
    balance.quarantinedQty +
    balance.expiredQty;
  return Math.max(0, balance.onHandQty - nonEligible);
}

/**
 * Suggested Reorder Quantity = max(0, Maximum Stock - Eligible Available Stock)
 */
export function calculateSuggestedReorderQty(
  eligibleAvailable: number,
  maxStockLevel: number
): number {
  return Math.max(0, maxStockLevel - eligibleAvailable);
}

/**
 * Adjustment Difference = Physical Quantity - System Quantity
 */
export function calculateAdjustmentDifference(
  physicalQty: number,
  systemQty: number
): number {
  return physicalQty - systemQty;
}

/**
 * Derive consistent StockStatus from underlying quantities and thresholds.
 */
export function deriveStockStatus(
  balance: StockBalance,
  minStockLevel: number,
  maxStockLevel: number
): StockStatus {
  const eligible = calculateEligibleAvailableStock(balance);
  if (eligible === 0) {
    if (balance.expiredQty > 0 && balance.onHandQty === balance.expiredQty) {
      return "Expired";
    }
    if (
      balance.quarantinedQty > 0 &&
      balance.onHandQty === balance.quarantinedQty
    ) {
      return "Quarantined";
    }
    if (balance.damagedQty > 0 && balance.onHandQty === balance.damagedQty) {
      return "Damaged";
    }
    return "Out of Stock";
  }
  if (eligible < minStockLevel) return "Low Stock";
  if (eligible > maxStockLevel) return "Overstocked";
  return "In Stock";
}

/**
 * Days remaining until expiry relative to referenceDate (YYYY-MM-DD).
 */
export function calculateDaysRemaining(
  expiryDate: string,
  referenceDate: string = INVENTORY_REFERENCE_DATE
): number {
  const exp = new Date(`${expiryDate}T00:00:00Z`).getTime();
  const ref = new Date(`${referenceDate}T00:00:00Z`).getTime();
  return Math.round((exp - ref) / 86400000);
}

export function deriveBatchStatus(daysRemaining: number): BatchStatus {
  if (daysRemaining < 0) return "Expired";
  if (daysRemaining <= 30) return "Near Expiry";
  return "Active";
}

export function calculateStockAgeDays(
  lastStockedAt: string,
  referenceDate: string = INVENTORY_REFERENCE_DATE
): number {
  const stocked = new Date(`${lastStockedAt}T00:00:00Z`).getTime();
  const ref = new Date(`${referenceDate}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((ref - stocked) / 86400000));
}

export function calculateTotalInventoryValueCents(
  balances: StockBalance[],
  products: Product[]
): number {
  const productMap = new Map(products.map((p) => [p.id, p]));
  let totalCents = 0;
  for (const b of balances) {
    const prod = productMap.get(b.productId);
    if (!prod) continue;
    totalCents += b.onHandQty * prod.costPriceCents;
  }
  return totalCents;
}

export function exportToCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const escapeCell = (val: string | number) => {
    const str = String(val);
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
