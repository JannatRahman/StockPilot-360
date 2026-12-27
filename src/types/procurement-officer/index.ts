export type SupplierStatus = "Active" | "Inactive" | "Archived";

export type RequisitionStatus =
  | "Draft"
  | "Submitted"
  | "Pending Approval"
  | "Approved"
  | "Rejected"
  | "Converted to PO"
  | "Cancelled";

export type RequisitionPriority = "Low" | "Normal" | "High" | "Urgent";

export type PurchaseOrderStatus =
  | "Draft"
  | "Pending Approval"
  | "Approved"
  | "Sent to Supplier"
  | "Partially Received"
  | "Received"
  | "Cancelled"
  | "Closed";

export type ReturnStatus =
  | "Draft"
  | "Submitted"
  | "Pending Approval"
  | "Approved"
  | "Dispatched"
  | "Completed"
  | "Rejected";

export type PaymentStatus = "Paid" | "Pending" | "Partial" | "Overdue";

export type DiscrepancyResolutionStatus =
  | "Open"
  | "Supplier Contacted"
  | "Credit Note Issued"
  | "Replacement Shipped"
  | "Resolved";

export interface Supplier {
  id: string;
  code: string;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  paymentTerms: "Net 15" | "Net 30" | "Net 45" | "Net 60" | "Due on Receipt";
  taxId: string;
  leadTimeDays: number;
  status: SupplierStatus;
  categories: string[];
  notes: string;
  createdAt: string;
}

export interface RequisitionItem {
  id: string;
  productId: string;
  requestedQty: number;
  estimatedUnitCostCents: number;
  notes?: string;
}

export interface PurchaseRequisition {
  id: string;
  requisitionNumber: string;
  title: string;
  requesterName: string;
  department: string;
  warehouseId: string;
  neededByDate: string;
  priority: RequisitionPriority;
  status: RequisitionStatus;
  approverName: string | null;
  approvedAt: string | null;
  rejectionReason?: string;
  linkedPoId: string | null;
  notes: string;
  items: RequisitionItem[];
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseOrderItem {
  id: string;
  productId: string;
  orderedQty: number;
  acceptedQty: number;
  damagedQty: number;
  rejectedQty: number;
  unitCostCents: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  warehouseId: string;
  requisitionId: string | null;
  orderDate: string;
  expectedDeliveryDate: string;
  status: PurchaseOrderStatus;
  paymentTerms: string;
  discountCents: number;
  taxCents: number;
  notes: string;
  createdBy: string;
  approvedBy: string | null;
  items: PurchaseOrderItem[];
}

export interface ProcurementGrnSummary {
  id: string;
  grnNumber: string;
  poId: string;
  poNumber: string;
  supplierId: string;
  warehouseId: string;
  receivedDate: string;
  physicallyReceivedQty: number;
  acceptedQty: number;
  damagedQty: number;
  rejectedQty: number;
  missingQty: number;
  locationCode: string;
  recordedBy: string;
  notes: string;
  status: "Completed" | "Discrepancy Flagged";
}

export interface ReceivingDiscrepancy {
  id: string;
  grnNumber: string;
  poId: string;
  poNumber: string;
  supplierId: string;
  warehouseId: string;
  productId: string;
  discrepancyType: "Damaged" | "Shortage / Missing" | "Rejected Quality" | "Wrong Spec";
  affectedQty: number;
  reportedDate: string;
  reportedBy: string;
  resolutionStatus: DiscrepancyResolutionStatus;
  coordinationNotes: string;
}

export interface ReturnItem {
  id: string;
  productId: string;
  returnQty: number;
  unitCostCents: number;
  condition: "Damaged" | "Defective" | "Expired" | "Excess" | "Wrong Item";
}

export interface PurchaseReturn {
  id: string;
  returnNumber: string;
  poId: string;
  poNumber: string;
  grnNumber: string;
  supplierId: string;
  warehouseId: string;
  reason: string;
  status: ReturnStatus;
  requestedDate: string;
  requestedBy: string;
  notes: string;
  items: ReturnItem[];
}

export interface SupplierPayment {
  id: string;
  invoiceNumber: string;
  poId: string;
  poNumber: string;
  supplierId: string;
  invoiceDate: string;
  dueDate: string;
  amountCents: number;
  paidCents: number;
  status: PaymentStatus;
  paymentMethod: "ACH Transfer" | "Wire" | "Corporate Card" | "Check";
  referenceNote: string;
}

export interface ProcurementMonthlyTrend {
  month: string;
  spendCents: number;
  poCount: number;
  onTimeRate: number;
  returnsCents: number;
}
