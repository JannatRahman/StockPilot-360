import { formatCents, formatCentsCompact, exportToCsv } from "@/lib/inventory-manager/calculations";
import type {
  ProcurementGrnSummary,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseRequisition,
  PurchaseReturn,
  Supplier,
} from "@/types/procurement-officer";

export { formatCents, formatCentsCompact, exportToCsv };

export function computeLineSubtotalCents(qty: number, unitCostCents: number): number {
  return Math.max(0, Math.round(qty)) * Math.max(0, Math.round(unitCostCents));
}

export function computeRequisitionTotalCents(req: PurchaseRequisition): number {
  return req.items.reduce(
    (sum, item) => sum + computeLineSubtotalCents(item.requestedQty, item.estimatedUnitCostCents),
    0
  );
}

export function computePoSubtotalCents(items: PurchaseOrderItem[]): number {
  return items.reduce(
    (sum, item) => sum + computeLineSubtotalCents(item.orderedQty, item.unitCostCents),
    0
  );
}

export function computePoTotalCents(po: Pick<PurchaseOrder, "items" | "discountCents" | "taxCents">): number {
  const subtotal = computePoSubtotalCents(po.items);
  return Math.max(0, subtotal - Math.max(0, po.discountCents) + Math.max(0, po.taxCents));
}

export function computePoOrderedQty(po: PurchaseOrder): number {
  return po.items.reduce((sum, item) => sum + item.orderedQty, 0);
}

export function computePoAcceptedQty(po: PurchaseOrder): number {
  return po.items.reduce((sum, item) => sum + item.acceptedQty, 0);
}

export function computePoOutstandingQty(po: PurchaseOrder): number {
  return po.items.reduce(
    (sum, item) => sum + Math.max(0, item.orderedQty - item.acceptedQty),
    0
  );
}

export function computeReturnTotalCents(ret: PurchaseReturn): number {
  return ret.items.reduce(
    (sum, item) => sum + computeLineSubtotalCents(item.returnQty, item.unitCostCents),
    0
  );
}

export function isPoOverdue(po: PurchaseOrder, referenceDate = "2026-12-25"): boolean {
  if (
    po.status === "Received" ||
    po.status === "Cancelled" ||
    po.status === "Closed" ||
    po.status === "Draft"
  ) {
    return false;
  }
  return po.expectedDeliveryDate < referenceDate && computePoOutstandingQty(po) > 0;
}

export interface SupplierPerformanceMetrics {
  supplierId: string;
  totalPos: number;
  totalSpendCents: number;
  onTimeDeliveries: number;
  evaluatedDeliveries: number;
  onTimeRatePercent: number | null;
  totalAcceptedUnits: number;
  totalDamagedOrRejectedUnits: number;
  qualityAcceptancePercent: number | null;
  returnCount: number;
}

export function computeSupplierPerformance(
  supplier: Supplier,
  pos: PurchaseOrder[],
  grns: ProcurementGrnSummary[],
  returns: PurchaseReturn[]
): SupplierPerformanceMetrics {
  const supplierPos = pos.filter((p) => p.supplierId === supplier.id && p.status !== "Cancelled");
  const supplierGrns = grns.filter((g) => g.supplierId === supplier.id);
  const supplierReturns = returns.filter((r) => r.supplierId === supplier.id);

  const totalSpendCents = supplierPos.reduce((sum, p) => sum + computePoTotalCents(p), 0);

  let evaluatedDeliveries = 0;
  let onTimeDeliveries = 0;
  for (const grn of supplierGrns) {
    const linkedPo = supplierPos.find((p) => p.id === grn.poId);
    if (linkedPo) {
      evaluatedDeliveries += 1;
      if (grn.receivedDate <= linkedPo.expectedDeliveryDate) {
        onTimeDeliveries += 1;
      }
    }
  }

  const totalAcceptedUnits = supplierGrns.reduce((sum, g) => sum + g.acceptedQty, 0);
  const totalDamagedOrRejectedUnits = supplierGrns.reduce(
    (sum, g) => sum + g.damagedQty + g.rejectedQty,
    0
  );
  const totalChecked = totalAcceptedUnits + totalDamagedOrRejectedUnits;

  return {
    supplierId: supplier.id,
    totalPos: supplierPos.length,
    totalSpendCents,
    onTimeDeliveries,
    evaluatedDeliveries,
    onTimeRatePercent:
      evaluatedDeliveries > 0 ? Math.round((onTimeDeliveries / evaluatedDeliveries) * 100) : null,
    totalAcceptedUnits,
    totalDamagedOrRejectedUnits,
    qualityAcceptancePercent:
      totalChecked > 0 ? Math.round((totalAcceptedUnits / totalChecked) * 100) : null,
    returnCount: supplierReturns.length,
  };
}

export function computeReturnableQtyForPoItem(
  poId: string,
  productId: string,
  pos: PurchaseOrder[],
  returns: PurchaseReturn[]
): number {
  const po = pos.find((p) => p.id === poId);
  if (!po) return 0;
  const line = po.items.find((item) => item.productId === productId);
  if (!line) return 0;
  const receivedPool = line.acceptedQty + line.damagedQty + line.rejectedQty;
  const alreadyReturned = returns
    .filter((r) => r.poId === poId && r.status !== "Rejected")
    .reduce((sum, r) => {
      const rItem = r.items.find((ri) => ri.productId === productId);
      return sum + (rItem?.returnQty ?? 0);
    }, 0);
  return Math.max(0, receivedPool - alreadyReturned);
}
