import type {
  PendingPurchaseOrder,
  StockCountSession,
  WarehouseTransfer,
} from "@/types/warehouse-manager";

export const WAREHOUSE_REFERENCE_DATE = "2026-12-25";

export function calculatePOQuantities(po: PendingPurchaseOrder): {
  ordered: number;
  accepted: number;
  outstanding: number;
} {
  let ordered = 0;
  let accepted = 0;
  for (const item of po.items) {
    ordered += item.orderedQty;
    accepted += item.previouslyAcceptedQty;
  }
  return {
    ordered,
    accepted,
    outstanding: Math.max(0, ordered - accepted),
  };
}

export function validateReceivingBreakdown(
  physicallyReceived: number,
  accepted: number,
  damaged: number,
  rejected: number,
  outstanding: number
): string | null {
  if (physicallyReceived <= 0) {
    return "Physically received quantity must be greater than 0.";
  }
  if (accepted < 0 || damaged < 0 || rejected < 0) {
    return "Quantities cannot be negative.";
  }
  if (accepted + damaged + rejected !== physicallyReceived) {
    return "Accepted + Damaged + Rejected must equal Physically Received.";
  }
  if (accepted > outstanding) {
    return `Accepted quantity (${accepted}) cannot exceed outstanding quantity (${outstanding}).`;
  }
  if ((damaged > 0 || rejected > 0) === false && physicallyReceived < outstanding) {
    return null;
  }
  return null;
}

export function calculateTransferInTransit(transfer: WarehouseTransfer): number {
  return Math.max(
    0,
    transfer.dispatchedQty -
      transfer.receivedAcceptedQty -
      transfer.receivedDamagedQty -
      transfer.missingQty
  );
}

export function calculateCountDiscrepancies(session: StockCountSession): {
  counted: number;
  matched: number;
  discrepancies: number;
} {
  let counted = 0;
  let matched = 0;
  let discrepancies = 0;
  for (const item of session.items) {
    if (item.physicalQty === null) continue;
    counted += 1;
    if (item.physicalQty === item.systemQty) matched += 1;
    else discrepancies += 1;
  }
  return { counted, matched, discrepancies };
}
