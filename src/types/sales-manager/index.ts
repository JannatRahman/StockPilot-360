export type CustomerStatus = "Active" | "Inactive";

export type SalesOrderStatus =
  | "Draft"
  | "Pending Confirmation"
  | "Confirmed"
  | "Reserved"
  | "Processing"
  | "Partially Fulfilled"
  | "Fulfilled"
  | "Dispatched"
  | "Cancelled";

export type OrderReservationStatus =
  | "Not Reserved"
  | "Reserved"
  | "Partially Released"
  | "Fulfilled"
  | "Released";

export type OrderFulfillmentStatus =
  | "Awaiting Picking"
  | "Picking"
  | "Packing"
  | "Partially Fulfilled"
  | "Dispatched"
  | "Cancelled";

export type StockReservationStatus =
  | "Active"
  | "Released"
  | "Fulfilled"
  | "Cancelled";

export type SalesReturnStatus =
  | "Requested"
  | "Under Inspection"
  | "Approved"
  | "Rejected"
  | "Restock Pending"
  | "Completed";

export type ReturnDisposition =
  | "Pending Inspection"
  | "Restock to Available"
  | "Quarantined"
  | "Damaged / Write-off";

export interface SalesPermissions {
  canOverridePrices: boolean;
  canApplyDiscounts: boolean;
  canCancelOrders: boolean;
  canReserveStock: boolean;
  canReleaseReservations: boolean;
  canCreateReturns: boolean;
}

export interface SalesCustomer {
  id: string;
  code: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  status: CustomerStatus;
  notes: string;
  createdAt: string;
}

export interface SalesOrderItem {
  id: string;
  productId: string;
  quantity: number;
  unitPriceCents: number;
  discountCents: number;
  reservedQty: number;
  pickedQty: number;
  packedQty: number;
  dispatchedQty: number;
}

export interface SalesOrderTimelineEvent {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  detail: string;
}

export interface SalesOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  warehouseId: string;
  orderDate: string;
  expectedDispatchDate: string;
  status: SalesOrderStatus;
  reservationStatus: OrderReservationStatus;
  fulfillmentStatus: OrderFulfillmentStatus;
  taxRateBps: number; // e.g., 825 = 8.25%
  orderDiscountCents: number;
  notes: string;
  items: SalesOrderItem[];
  timeline: SalesOrderTimelineEvent[];
}

export interface StockReservation {
  id: string;
  reservationNumber: string;
  orderId: string;
  orderNumber: string;
  productId: string;
  warehouseId: string;
  reservedQty: number;
  reservationDate: string;
  expirationDate: string;
  status: StockReservationStatus;
}

export interface SalesReturn {
  id: string;
  returnNumber: string;
  orderId: string;
  orderNumber: string;
  customerId: string;
  warehouseId: string;
  productId: string;
  requestedQty: number;
  reason: string;
  requestDate: string;
  status: SalesReturnStatus;
  disposition: ReturnDisposition;
  notes: string;
}

export interface SalesProfileState {
  name: string;
  email: string;
  phone: string;
  avatarInitials: string;
  territory: string;
  timezone: string;
}

export interface MonthlySalesPoint {
  month: string;
  salesCents: number;
  orders: number;
}
