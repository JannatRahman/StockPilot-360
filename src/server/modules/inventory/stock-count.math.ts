import { subtractDecimalStrings } from "@/server/modules/finance/decimal";

export function calculateStockCountVariance(countedQuantity: string, systemQuantity: string): string {
  return subtractDecimalStrings(countedQuantity, systemQuantity, 4);
}
