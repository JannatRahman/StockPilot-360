export type WarehouseOperationalStatus = "Active" | "Maintenance";

export type LocationStatus = "Available" | "Near Full" | "Full" | "Blocked";

export type ReceivingOrderStatus =
  | "Pending"
  | "Partially Received"
  | "Received"
  | "Overdue";

export type TransferStatus =
  | "Requested"
  | "Approved"
  | "In Transit"
  | "Partially Received"
  | "Completed"
  | "Discrepancy";

export type FulfillmentStatus =
  | "Pending Picking"
  | "Picking"
  | "Picked"
  | "Packing"
  | "Packed"
  | "Ready for Dispatch"
  | "Partially Dispatched"
  | "Dispatched"
  | "Exception";

export type StockCountType =
  | "Full Stock Count"
  | "Cycle Count"
  | "Location-Based Count"
  | "Product-Based Count";

export type StockCountStatus =
  | "Draft"
  | "Scheduled"
  | "In Progress"
  | "Submitted"
  | "Completed";

export type DiscrepancyType =
  | "Receiving"
  | "Transfer"
  | "Stock Count"
  | "Picking"
  | "Dispatch";

export type DiscrepancyStatus =
  | "Open"
  | "Under Investigation"
  | "Pending Review"
  | "Resolved";

export interface AssignedWarehouse {
  id: string;
  name: string;
  code: string;
  address: string;
  contactPerson: string;
  phone: string;
  email: string;
  status: WarehouseOperationalStatus;
  lastActivity: string;
}

export interface StorageLocation {
  id: string;
  code: string;
  warehouseId: string;
  zone: string;
  aisle: string;
  rack: string;
  shelf: string;
  bin: string;
  capacity: number;
  occupancy: number;
  status: LocationStatus;
}

export interface PurchaseOrderReceivingItem {
  id: string;
  productId: string;
  orderedQty: number;
  previouslyAcceptedQty: number;
}

export interface PendingPurchaseOrder {
  id: string;
  poNumber: string;
  supplier: string;
  orderDate: string;
  expectedDate: string;
  warehouseId: string;
  status: ReceivingOrderStatus;
  items: PurchaseOrderReceivingItem[];
}

export interface GoodsReceivedNote {
  id: string;
  grnNumber: string;
  poNumber: string;
  supplier: string;
  warehouseId: string;
  receivedDate: string;
  physicallyReceivedQty: number;
  acceptedQty: number;
  damagedQty: number;
  rejectedQty: number;
  locationCode: string;
  batchNumber?: string;
  expiryDate?: string;
  notes: string;
  recordedBy: string;
  status: "Completed" | "Partial";
}

export interface WarehouseTransfer {
  id: string;
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  productId: string;
  requestedQty: number;
  approvedQty: number;
  dispatchedQty: number;
  receivedAcceptedQty: number;
  receivedDamagedQty: number;
  missingQty: number;
  requestedBy: string;
  requestedDate: string;
  expectedArrival: string;
  dispatchDate?: string;
  receivingDate?: string;
  dispatchRef?: string;
  priority: "Normal" | "High" | "Urgent";
  status: TransferStatus;
  notes: string;
}

export interface FulfillmentOrder {
  id: string;
  orderNumber: string;
  customer: string;
  warehouseId: string;
  productId: string;
  locationCode: string;
  requiredQty: number;
  reservedQty: number;
  pickedQty: number;
  packedQty: number;
  dispatchedQty: number;
  orderDate: string;
  priority: "Standard" | "Express" | "Priority";
  carrier?: string;
  trackingRef?: string;
  dispatchDate?: string;
  status: FulfillmentStatus;
  notes: string;
}

export interface StockCountItem {
  productId: string;
  locationCode: string;
  systemQty: number;
  physicalQty: number | null;
  notes: string;
}

export interface StockCountSession {
  id: string;
  warehouseId: string;
  locationCode: string;
  countType: StockCountType;
  scheduledDate: string;
  assignedTo: string;
  status: StockCountStatus;
  items: StockCountItem[];
  notes: string;
}

export interface WarehouseDiscrepancy {
  id: string;
  type: DiscrepancyType;
  warehouseId: string;
  relatedRecord: string;
  productId: string;
  expectedQty: number;
  actualQty: number;
  difference: number;
  reason: string;
  reportedBy: string;
  reportedDate: string;
  status: DiscrepancyStatus;
  severity: "Normal" | "Critical";
  investigationNotes: string;
  proposedResolution: string;
}

export interface WarehouseActivityLog {
  id: string;
  activity: string;
  relatedRecord: string;
  warehouseId: string;
  performedBy: string;
  timestamp: string;
}
