import type { FinancePurchaseTx, FinanceSaleTx } from "../_data/types";

export interface WacValuationResult {
  onHandQty: number;
  totalValueMinor: number;
  wacUnitCostMinor: number;
}

export interface WacSaleCogsResult {
  saleId: string;
  cogsMinor: number;
  unitCostMinor: number;
}

/**
 * Computes moving Weighted Average Cost (WAC = Total Inventory Cost / Total Inventory Qty)
 * across chronological purchases and sales.
 */
export function runWacLedger(
  purchases: FinancePurchaseTx[],
  sales: FinanceSaleTx[]
): {
  saleCogsById: Map<string, WacSaleCogsResult>;
  valuationByKey: Map<string, WacValuationResult>;
} {
  type Event =
    | { kind: "purchase"; date: string; tx: FinancePurchaseTx }
    | { kind: "sale"; date: string; tx: FinanceSaleTx };

  const events: Event[] = [
    ...purchases.map((tx) => ({ kind: "purchase" as const, date: tx.purchaseDate, tx })),
    ...sales.map((tx) => ({ kind: "sale" as const, date: tx.saleDate, tx })),
  ].sort((a, b) => {
    const cmp = a.date.localeCompare(b.date);
    if (cmp !== 0) return cmp;
    return a.kind === "purchase" ? -1 : 1;
  });

  const poolByKey = new Map<string, { qty: number; totalCostMinor: number }>();
  const saleCogsById = new Map<string, WacSaleCogsResult>();

  for (const ev of events) {
    const key = `${ev.tx.productId}::${ev.tx.warehouseId}`;
    const pool = poolByKey.get(key) ?? { qty: 0, totalCostMinor: 0 };

    if (ev.kind === "purchase") {
      pool.qty += ev.tx.quantity;
      pool.totalCostMinor += ev.tx.quantity * ev.tx.unitCostMinor;
      poolByKey.set(key, pool);
    } else {
      const avgUnitCost =
        pool.qty > 0 ? Math.round(pool.totalCostMinor / pool.qty) : 0;
      const take = Math.min(pool.qty, ev.tx.quantity);
      const cogsMinor = take * avgUnitCost;
      pool.qty = Math.max(0, pool.qty - take);
      pool.totalCostMinor = Math.max(0, pool.totalCostMinor - cogsMinor);
      poolByKey.set(key, pool);

      saleCogsById.set(ev.tx.id, {
        saleId: ev.tx.id,
        cogsMinor,
        unitCostMinor: avgUnitCost,
      });
    }
  }

  const valuationByKey = new Map<string, WacValuationResult>();
  for (const [key, pool] of poolByKey.entries()) {
    valuationByKey.set(key, {
      onHandQty: pool.qty,
      totalValueMinor: pool.totalCostMinor,
      wacUnitCostMinor:
        pool.qty > 0 ? Math.round(pool.totalCostMinor / pool.qty) : 0,
    });
  }

  return { saleCogsById, valuationByKey };
}
