export type ValuationMethod = "FIFO" | "WAC";

export interface FinanceProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  unitOfMeasurement: string;
}

export interface FinanceWarehouse {
  id: string;
  code: string;
  name: string;
  location: string;
}

export interface FinanceSupplier {
  id: string;
  code: string;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  paymentTerms: string;
}

export interface FinancePurchaseTx {
  id: string;
  poNumber: string;
  supplierId: string;
  productId: string;
  warehouseId: string;
  quantity: number;
  unitCostMinor: number; // in paisa (100 = ৳1)
  purchaseDate: string;
  status: "Received" | "Partially Received" | "In Transit";
}

export interface FinanceSaleTx {
  id: string;
  orderNumber: string;
  customerName: string;
  productId: string;
  warehouseId: string;
  quantity: number;
  unitSellingPriceMinor: number;
  saleDate: string;
}

export interface FinanceSupplierInvoice {
  id: string;
  invoiceNumber: string;
  poNumber: string;
  supplierId: string;
  invoiceDate: string;
  dueDate: string;
  amountMinor: number;
}

export interface FinanceSupplierPayment {
  id: string;
  paymentNumber: string;
  invoiceId: string;
  supplierId: string;
  paymentDate: string;
  amountMinor: number;
  method: "Bank Transfer (BEFTN)" | "RTGS" | "Corporate Cheque";
  reference: string;
  status: "Cleared" | "Processing";
}

export interface FinanceInventoryAvailability {
  productId: string;
  warehouseId: string;
  reservedQty: number;
  nonSellableQty: number;
  lastUpdated: string;
}
