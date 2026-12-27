import type { FinancePurchaseTx, FinanceSaleTx } from "../_data/types";

export interface FifoLayer {
  purchaseId: string;
  purchaseDate: string;
  remainingQty: number;
  unitCostMinor: number;
}

export interface FifoValuationResult {
  onHandQty: number;
  totalValueMinor: number;
  effectiveUnitCostMinor: number;
  remainingLayers: FifoLayer[];
}

export interface FifoSaleCogsResult {
  saleId: string;
  cogsMinor: number;
  unitCostMinor: number;
}

/**
 * Computes FIFO COGS for every sale and remaining FIFO inventory layers
 * for a given product + warehouse pair from chronological purchases & sales.
 */
export function runFifoLedger(
  purchases: FinancePurchaseTx[],
  sales: FinanceSaleTx[]
): {
  saleCogsById: Map<string, FifoSaleCogsResult>;
  valuationByKey: Map<string, FifoValuationResult>;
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
    // Purchases settle before same-day sales
    return a.kind === "purchase" ? -1 : 1;
  });

  const layersByKey = new Map<string, FifoLayer[]>();
  const saleCogsById = new Map<string, FifoSaleCogsResult>();

  for (const ev of events) {
    const key = `${ev.tx.productId}::${ev.tx.warehouseId}`;
    const layers = layersByKey.get(key) ?? [];

    if (ev.kind === "purchase") {
      layers.push({
        purchaseId: ev.tx.id,
        purchaseDate: ev.tx.purchaseDate,
        remainingQty: ev.tx.quantity,
        unitCostMinor: ev.tx.unitCostMinor,
      });
      layersByKey.set(key, layers);
    } else {
      let qtyToConsume = ev.tx.quantity;
      let totalCostMinor = 0;

      for (const layer of layers) {
        if (qtyToConsume <= 0) break;
        if (layer.remainingQty <= 0) continue;
        const take = Math.min(layer.remainingQty, qtyToConsume);
        layer.remainingQty -= take;
        totalCostMinor += take * layer.unitCostMinor;
        qtyToConsume -= take;
      }

      const consumedQty = ev.tx.quantity - qtyToConsume;
      const unitCostMinor =
        consumedQty > 0 ? Math.round(totalCostMinor / consumedQty) : 0;

      saleCogsById.set(ev.tx.id, {
        saleId: ev.tx.id,
        cogsMinor: totalCostMinor,
        unitCostMinor,
      });
    }
  }

  const valuationByKey = new Map<string, FifoValuationResult>();
  for (const [key, layers] of layersByKey.entries()) {
    const activeLayers = layers.filter((l) => l.remainingQty > 0);
    const onHandQty = activeLayers.reduce((s, l) => s + l.remainingQty, 0);
    const totalValueMinor = activeLayers.reduce(
      (s, l) => s + l.remainingQty * l.unitCostMinor,
      0
    );
    valuationByKey.set(key, {
      onHandQty,
      totalValueMinor,
      effectiveUnitCostMinor:
        onHandQty > 0 ? Math.round(totalValueMinor / onHandQty) : 0,
      remainingLayers: activeLayers,
    });
  }

  return { saleCogsById, valuationByKey };
}
