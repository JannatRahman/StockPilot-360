export type SalesOrderStatus =
  | "PENDING"
  | "RESERVED"
  | "PACKED"
  | "DISPATCHED"
  | "DELIVERED"
  | "CANCELLED";

export type OversellPolicy = "STRICT_BLOCK" | "ALLOW_BACKORDER";

export type BatchStatus = "VALID" | "EXPIRING_SOON" | "EXPIRED";

export interface StockBatch {
  id: string;
  organizationId: string;
  batchCode: string;
  productId: string;
  productName: string;
  sku: string;
  warehouseId: string;
  warehouseName: string;
  quantity: number;
  expiryDate: string; // YYYY-MM-DD
  receivedDate: string; // YYYY-MM-DD
  unitCost: number;
}

export interface ProductStock {
  id: string;
  organizationId: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  availableQty: number;
  reservedQty: number;
  unitPrice: number;
  unitCostFifo: number;
  unitCostWac: number;
  lastMovedDate: string;
}

export interface DispatchEntry {
  id: string;
  dispatchCode: string;
  batchId: string;
  batchCode: string;
  quantity: number;
  dispatchedAt: string;
  dispatchedBy: string;
}

export interface SalesOrder {
  id: string;
  organizationId: string;
  orderNo: string;
  customerName: string;
  customerEmail: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  productId: string;
  productSku: string;
  productName: string;
  unit: string;
  quantity: number;
  reservedQty: number;
  dispatchedQty: number;
  backorderQty: number;
  unitPrice: number;
  status: SalesOrderStatus;
  createdAt: string;
  updatedAt: string;
  dispatches: DispatchEntry[];
  notes?: string;
}

export interface SalesReturnRecord {
  id: string;
  organizationId: string;
  returnNo: string;
  orderNo: string;
  customerName: string;
  productName: string;
  warehouseName: string;
  quantity: number;
  reason: string;
  condition: "RESTOCKABLE" | "DAMAGED" | "EXPIRED";
  status: "REQUESTED" | "INSPECTED" | "REFUNDED";
  requestedDate: string;
}

export type AuditStatus = "SUCCESS" | "FAILED";

export type AuditActionType =
  | "CREATE"
  | "RESERVE"
  | "PACK"
  | "DISPATCH"
  | "DELIVER"
  | "CANCEL"
  | "ADJUST"
  | "UPDATE"
  | "DELETE"
  | "EXPORT"
  | "ACCESS_DENIED";

export interface AuditLogEntry {
  id: string;
  organizationId: string;
  user: string;
  role: string;
  action: AuditActionType;
  resource: string;
  resourceId: string;
  timestamp: string;
  status: AuditStatus;
  details: string;
  ipAddress?: string;
}
