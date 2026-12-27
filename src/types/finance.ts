export type CostingMethod = "FIFO" | "WAC";

export type PayableStatus = "PAID" | "PARTIAL" | "PENDING" | "OVERDUE";

export type PaymentMethod = "Bank Transfer" | "RTGS" | "BEFTN" | "Cheque" | "Mobile Banking";

export type ReportCategory =
  | "summary"
  | "valuation"
  | "profitability"
  | "payables";

export interface ReceiptLayer {
  id: string;
  batchCode: string;
  receivedDate: string;
  supplier: string;
  warehouse: string;
  quantity: number;
  unitCost: number;
}

export interface CogsProductPreset {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  defaultIssuedQty: number;
  sellingPrice: number;
  layers: ReceiptLayer[];
}

export interface FifoLayerBreakdown {
  layer: ReceiptLayer;
  consumedQty: number;
  remainingQty: number;
  consumedCost: number;
  remainingValue: number;
  status: "DEPLETED" | "PARTIAL" | "UNTOUCHED";
}

export interface CogsCalculationResult {
  totalAvailableQty: number;
  totalAvailableValue: number;
  requestedQty: number;
  issuedQty: number;
  shortfallQty: number;
  remainingQty: number;
  fifoCogs: number;
  fifoEndingValue: number;
  fifoAverageUnitCost: number;
  wacUnitCost: number;
  wacCogs: number;
  wacEndingValue: number;
  cogsVariance: number; // FIFO - WAC
  endingVariance: number; // FIFO - WAC
  breakdown: FifoLayerBreakdown[];
}

export interface InventoryValuationItem {
  id: string;
  sku: string;
  productName: string;
  category: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  unit: string;
  quantityOnHand: number;
  fifoUnitCost: number;
  wacUnitCost: number;
  fifoValue: number;
  wacValue: number;
  lastReceivedDate: string;
}

export interface WarehouseValuationSummary {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  city: string;
  skuCount: number;
  totalUnits: number;
  fifoValue: number;
  wacValue: number;
  variance: number;
  variancePercent: number;
}

export interface ProfitabilityItem {
  id: string;
  sku: string;
  productName: string;
  category: string;
  unitsSold: number;
  purchaseCostFifo: number;
  purchaseCostWac: number;
  sellingPrice: number;
  lastSoldDate: string;
}

export interface ProfitabilityMetrics extends ProfitabilityItem {
  unitPurchaseCost: number;
  revenue: number;
  cogs: number;
  grossProfit: number;
  grossMarginPercent: number;
  markupPercent: number;
  unitSpread: number;
}

export interface SupplierPayable {
  id: string;
  invoiceNo: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  supplierCategory: string;
  invoiceDate: string;
  dueDate: string;
  totalAmount: number;
  paidAmount: number;
  status: PayableStatus;
  paymentTerms: string;
  notes?: string;
}

export interface SupplierPaymentRecord {
  id: string;
  reference: string;
  payableId: string;
  invoiceNo: string;
  supplierName: string;
  paidDate: string;
  amount: number;
  method: PaymentMethod;
  recordedBy: string;
  note?: string;
}

export interface FinancialReportRow {
  id: string;
  date: string;
  reference: string;
  category: ReportCategory;
  entity: string;
  description: string;
  fifoAmount: number;
  wacAmount: number;
  revenueOrBilled: number;
  balanceImpact: number;
  status: string;
}
