import type {
  CogsCalculationResult,
  CostingMethod,
  FifoLayerBreakdown,
  InventoryValuationItem,
  PayableStatus,
  ProfitabilityItem,
  ProfitabilityMetrics,
  ReceiptLayer,
  WarehouseValuationSummary,
} from "@/types/finance";

export function calculateFifoVsWac(
  layers: ReceiptLayer[],
  requestedQty: number,
): CogsCalculationResult {
  // Always sort chronologically by receivedDate ascending for FIFO order
  const orderedLayers = [...layers].sort((a, b) =>
    a.receivedDate.localeCompare(b.receivedDate),
  );

  const sanitizedRequested = Math.max(0, Number.isFinite(requestedQty) ? Math.floor(requestedQty) : 0);

  let totalAvailableQty = 0;
  let totalAvailableValue = 0;
  for (const layer of orderedLayers) {
    const qty = Math.max(0, layer.quantity);
    const cost = Math.max(0, layer.unitCost);
    totalAvailableQty += qty;
    totalAvailableValue += qty * cost;
  }

  const issuedQty = Math.min(sanitizedRequested, totalAvailableQty);
  const shortfallQty = Math.max(0, sanitizedRequested - totalAvailableQty);
  const remainingQty = totalAvailableQty - issuedQty;

  let toIssue = issuedQty;
  let fifoCogs = 0;
  let fifoEndingValue = 0;

  const breakdown: FifoLayerBreakdown[] = orderedLayers.map((layer) => {
    const qty = Math.max(0, layer.quantity);
    const unitCost = Math.max(0, layer.unitCost);
    const consumedQty = Math.min(qty, toIssue);
    const layerRemaining = qty - consumedQty;
    toIssue -= consumedQty;

    const consumedCost = consumedQty * unitCost;
    const remainingValue = layerRemaining * unitCost;
    fifoCogs += consumedCost;
    fifoEndingValue += remainingValue;

    let status: FifoLayerBreakdown["status"] = "UNTOUCHED";
    if (qty > 0 && consumedQty === qty) {
      status = "DEPLETED";
    } else if (consumedQty > 0) {
      status = "PARTIAL";
    }

    return {
      layer,
      consumedQty,
      remainingQty: layerRemaining,
      consumedCost,
      remainingValue,
      status,
    };
  });

  const wacUnitCost = totalAvailableQty > 0 ? totalAvailableValue / totalAvailableQty : 0;
  const wacCogs = issuedQty * wacUnitCost;
  const wacEndingValue = Math.max(0, totalAvailableValue - wacCogs);
  const fifoAverageUnitCost = issuedQty > 0 ? fifoCogs / issuedQty : 0;

  return {
    totalAvailableQty,
    totalAvailableValue,
    requestedQty: sanitizedRequested,
    issuedQty,
    shortfallQty,
    remainingQty,
    fifoCogs,
    fifoEndingValue,
    fifoAverageUnitCost,
    wacUnitCost,
    wacCogs,
    wacEndingValue,
    cogsVariance: fifoCogs - wacCogs,
    endingVariance: fifoEndingValue - wacEndingValue,
    breakdown,
  };
}

export function aggregateValuationByWarehouse(
  items: InventoryValuationItem[],
  warehouseCities: Record<string, string>,
): WarehouseValuationSummary[] {
  const map = new Map<string, WarehouseValuationSummary>();

  for (const item of items) {
    const existing = map.get(item.warehouseId);
    if (existing) {
      existing.skuCount += 1;
      existing.totalUnits += item.quantityOnHand;
      existing.fifoValue += item.fifoValue;
      existing.wacValue += item.wacValue;
    } else {
      map.set(item.warehouseId, {
        warehouseId: item.warehouseId,
        warehouseCode: item.warehouseCode,
        warehouseName: item.warehouseName,
        city: warehouseCities[item.warehouseId] ?? "Bangladesh",
        skuCount: 1,
        totalUnits: item.quantityOnHand,
        fifoValue: item.fifoValue,
        wacValue: item.wacValue,
        variance: 0,
        variancePercent: 0,
      });
    }
  }

  return Array.from(map.values()).map((summary) => {
    const variance = summary.fifoValue - summary.wacValue;
    const variancePercent =
      summary.wacValue > 0 ? (variance / summary.wacValue) * 100 : 0;
    return { ...summary, variance, variancePercent };
  });
}

export function computeProfitability(
  item: ProfitabilityItem,
  method: CostingMethod,
): ProfitabilityMetrics {
  const unitPurchaseCost =
    method === "FIFO" ? item.purchaseCostFifo : item.purchaseCostWac;
  const revenue = item.unitsSold * item.sellingPrice;
  const cogs = item.unitsSold * unitPurchaseCost;
  const grossProfit = revenue - cogs;
  const grossMarginPercent = revenue > 0 ? (grossProfit / revenue) * 100 : 0;
  const markupPercent =
    unitPurchaseCost > 0
      ? ((item.sellingPrice - unitPurchaseCost) / unitPurchaseCost) * 100
      : 0;
  const unitSpread = item.sellingPrice - unitPurchaseCost;

  return {
    ...item,
    unitPurchaseCost,
    revenue,
    cogs,
    grossProfit,
    grossMarginPercent,
    markupPercent,
    unitSpread,
  };
}

export function derivePayableStatus(
  totalAmount: number,
  paidAmount: number,
  dueDate: string,
  referenceDate: string,
): PayableStatus {
  if (paidAmount >= totalAmount - 0.01) return "PAID";
  if (dueDate < referenceDate) return "OVERDUE";
  if (paidAmount > 0) return "PARTIAL";
  return "PENDING";
}

export function daysDifference(fromIsoDate: string, toIsoDate: string): number {
  const start = new Date(`${fromIsoDate}T00:00:00Z`).getTime();
  const end = new Date(`${toIsoDate}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.round((end - start) / (1000 * 60 * 60 * 24));
}
