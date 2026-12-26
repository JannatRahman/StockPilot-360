import {
  exportToCsv,
  formatCents,
  formatCentsCompact,
} from "@/lib/inventory-manager/calculations";
import type { StockBalance } from "@/types/inventory-manager";
import type {
  SalesOrder,
  SalesOrderItem,
  SalesReturn,
} from "@/types/sales-manager";

export { exportToCsv, formatCents, formatCentsCompact };

export function computeOrderLineSubtotalCents(item: {
  quantity: number;
  unitPriceCents: number;
  discountCents: number;
}): number {
  const gross = Math.max(0, Math.round(item.quantity)) * Math.max(0, Math.round(item.unitPriceCents));
  const disc = Math.max(0, Math.round(item.discountCents));
  return Math.max(0, gross - disc);
}

export function computeOrderTotalsCents(order: {
  items: Pick<SalesOrderItem, "quantity" | "unitPriceCents" | "discountCents">[];
  orderDiscountCents: number;
  taxRateBps: number;
}): {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  grandTotalCents: number;
} {
  const lineSubtotals = order.items.reduce(
    (sum, item) => sum + computeOrderLineSubtotalCents(item),
    0
  );
  const lineDiscounts = order.items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.discountCents)),
    0
  );
  const extraDiscount = Math.max(0, Math.round(order.orderDiscountCents));
  const taxableBase = Math.max(0, lineSubtotals - extraDiscount);
  const taxCents = Math.round((taxableBase * Math.max(0, order.taxRateBps)) / 10000);
  const grandTotalCents = taxableBase + taxCents;

  return {
    subtotalCents: lineSubtotals + lineDiscounts,
    discountCents: lineDiscounts + extraDiscount,
    taxCents,
    grandTotalCents,
  };
}

export function computeEligibleAvailableStock(balance: StockBalance | undefined): number {
  if (!balance) return 0;
  return Math.max(
    0,
    balance.onHandQty -
      balance.reservedQty -
      balance.damagedQty -
      balance.quarantinedQty -
      balance.expiredQty
  );
}

export function computeOrderTotalUnits(order: SalesOrder): number {
  return order.items.reduce((sum, item) => sum + item.quantity, 0);
}

export function computeOrderDispatchedUnits(order: SalesOrder): number {
  return order.items.reduce((sum, item) => sum + item.dispatchedQty, 0);
}

export function computeOrderUnfulfilledReservedUnits(order: SalesOrder): number {
  return order.items.reduce(
    (sum, item) => sum + Math.max(0, item.reservedQty - item.dispatchedQty),
    0
  );
}

export function computeReturnableQtyForOrderItem(
  orderId: string,
  productId: string,
  orders: SalesOrder[],
  returns: SalesReturn[]
): number {
  const order = orders.find((o) => o.id === orderId);
  if (!order) return 0;
  const line = order.items.find((i) => i.productId === productId);
  if (!line) return 0;

  const soldFulfilledQty = line.dispatchedQty;
  const previouslyReturned = returns
    .filter((r) => r.orderId === orderId && r.productId === productId && r.status !== "Rejected")
    .reduce((sum, r) => sum + r.requestedQty, 0);

  return Math.max(0, soldFulfilledQty - previouslyReturned);
}
