export type ProductType = "Standard" | "Perishable" | "Serialized" | "Variant";

export type ProductStatus = "Active" | "Draft" | "Archived";

export type CategoryStatus = "Active" | "Archived";

export type StockStatus =
  | "In Stock"
  | "Low Stock"
  | "Out of Stock"
  | "Overstocked"
  | "Damaged"
  | "Quarantined"
  | "Expired";

export type MovementType =
  | "Purchase Receiving"
  | "Sales Issue"
  | "Customer Return"
  | "Warehouse Transfer"
  | "Stock Adjustment";

export type BatchStatus = "Active" | "Near Expiry" | "Expired";

export type AdjustmentReason =
  | "Physical Count Discrepancy"
  | "Damaged Goods"
  | "Expired Goods"
  | "Missing Stock"
  | "Data Entry Error"
  | "Other";

export type AdjustmentStatus =
  | "Pending"
  | "Approved"
  | "Rejected"
  | "Completed";

export type CostingMethod = "Weighted Average Cost (WAC)" | "FIFO";

export interface InventoryWarehouse {
  id: string;
  name: string;
  code: string;
  location: string;
}

export interface ProductCategory {
  id: string;
  name: string;
  description: string;
  /** undefined means hierarchy is unavailable; null means confirmed top-level. */
  parentId?: string | null;
  status: CategoryStatus | null;
  createdAt: string;
}

export interface ProductVariant {
  id: string;
  name: string;
  skuSuffix: string;
  attributes: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  description: string;
  imageUrl: string;
  categoryId: string;
  subcategoryId: string | null;
  productType: ProductType;
  brand: string;
  unitOfMeasurement: string;
  costPriceCents: number;
  sellingPriceCents: number;
  minStockLevel: number;
  maxStockLevel: number;
  reorderLevel: number;
  status: ProductStatus;
  variants: ProductVariant[];
  createdAt: string;
  updatedAt: string;
}

export interface StockBalance {
  id: string;
  productId: string;
  warehouseId: string;
  onHandQty: number;
  reservedQty: number;
  damagedQty: number;
  quarantinedQty: number;
  expiredQty: number;
  inTransitQty: number;
  lastStockedAt: string;
}

export interface StockMovement {
  id: string;
  productId: string;
  warehouseId: string;
  movementType: MovementType;
  quantity: number;
  previousQty: number;
  resultingQty: number;
  reference: string;
  date: string;
  recordedBy: string;
}

export interface StockBatch {
  id: string;
  batchNumber: string;
  productId: string;
  warehouseId: string;
  quantity: number;
  manufacturedAt: string;
  expiryDate: string;
}

export interface StockAdjustmentRequest {
  id: string;
  productId: string;
  warehouseId: string;
  systemQty: number;
  physicalQty: number;
  difference: number;
  reason: AdjustmentReason;
  notes: string;
  requestedBy: string;
  requestedDate: string;
  status: AdjustmentStatus;
  reviewedBy?: string;
  reviewedDate?: string;
  relatedMovementRef?: string;
}

export interface InventoryValuationPoint {
  period: string;
  valueCents: number;
  incomingMovements: number;
  outgoingMovements: number;
}
