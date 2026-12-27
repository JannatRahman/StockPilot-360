import {
  getBatchExpiryStatus,
  SALES_REFERENCE_DATE,
} from "@/components/modules/sales/helpers";
import {
  INITIAL_PRODUCT_STOCK,
  INITIAL_SALES_ORDERS,
  INITIAL_STOCK_BATCHES,
} from "@/components/modules/sales/mock-data";
import { SecurityError } from "@/server/middleware/authorize";
import { appendAuditLog } from "@/server/modules/audit/store";
import type { TenantSession } from "@/types/role";
import type {
  OversellPolicy,
  ProductStock,
  SalesOrder,
  SalesOrderStatus,
  StockBatch,
} from "@/types/sales";

// Tenant-isolated in-memory store (backed by sample seed data until Prisma DB is wired)
const orders: SalesOrder[] = INITIAL_SALES_ORDERS.map((o) => ({
  ...o,
  dispatches: o.dispatches.map((d) => ({ ...d })),
}));
const stock: ProductStock[] = INITIAL_PRODUCT_STOCK.map((s) => ({ ...s }));
const batches: StockBatch[] = INITIAL_STOCK_BATCHES.map((b) => ({ ...b }));

export function listSalesOrders(
  organizationId: string,
  filters?: { search?: string | null; status?: string | null },
): SalesOrder[] {
  const query = filters?.search?.trim().toLowerCase() ?? "";
  const status = filters?.status?.trim().toUpperCase() ?? "";

  return orders.filter((order) => {
    if (order.organizationId !== organizationId) return false;
    if (status && status !== "ALL" && order.status !== status) return false;
    if (query) {
      const hay = `${order.orderNo} ${order.customerName} ${order.productName} ${order.productSku} ${order.warehouseName}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

export function listReservations(organizationId: string) {
  return {
    stock: stock.filter((item) => item.organizationId === organizationId),
    activeReservations: orders.filter(
      (order) =>
        order.organizationId === organizationId &&
        order.reservedQty > 0 &&
        order.status !== "CANCELLED",
    ),
  };
}

export function listFulfillments(organizationId: string) {
  return {
    orders: orders.filter(
      (order) =>
        order.organizationId === organizationId &&
        order.status !== "CANCELLED",
    ),
    batches: batches.filter((b) => b.organizationId === organizationId),
  };
}

export function createSalesOrder(
  session: TenantSession,
  input: {
    customerName: string;
    customerEmail?: string;
    productId: string;
    quantity: number;
    unitPrice?: number;
    oversellPolicy?: OversellPolicy;
    notes?: string;
  },
): SalesOrder {
  const customerName = input.customerName.trim();
  const quantity = Math.floor(Number(input.quantity));
  const policy: OversellPolicy =
    input.oversellPolicy === "ALLOW_BACKORDER"
      ? "ALLOW_BACKORDER"
      : "STRICT_BLOCK";

  if (!customerName) {
    throw new SecurityError(400, "INVALID_CUSTOMER", "Customer name is required.");
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new SecurityError(400, "INVALID_QUANTITY", "Quantity must be greater than zero.");
  }

  const product = stock.find(
    (item) =>
      item.id === input.productId &&
      item.organizationId === session.organizationId,
  );
  if (!product) {
    throw new SecurityError(
      404,
      "PRODUCT_NOT_FOUND",
      "Product stock record not found in your organization.",
    );
  }

  if (policy === "STRICT_BLOCK" && quantity > product.availableQty) {
    appendAuditLog({
      organizationId: session.organizationId,
      user: session.userName,
      role: session.role,
      action: "CREATE",
      resource: "Sales Order",
      resourceId: product.sku,
      status: "FAILED",
      details: `Overselling blocked: requested ${quantity} > available ${product.availableQty} (${product.warehouseName}).`,
    });
    throw new SecurityError(
      422,
      "OVERSELL_BLOCKED",
      `Insufficient stock for ${product.name}. Requested ${quantity} ${product.unit}, only ${product.availableQty} available.`,
    );
  }

  const reservedQty = Math.min(quantity, product.availableQty);
  const backorderQty = Math.max(0, quantity - reservedQty);
  product.availableQty -= reservedQty;
  product.reservedQty += reservedQty;

  const orderNo = `SO-2026-${1011 + orders.length}`;
  const now = SALES_REFERENCE_DATE;
  const order: SalesOrder = {
    id: `so-${Date.now()}`,
    organizationId: session.organizationId,
    orderNo,
    customerName,
    customerEmail: input.customerEmail?.trim() || "orders@customer.bd",
    warehouseId: product.warehouseId,
    warehouseCode: product.warehouseCode,
    warehouseName: product.warehouseName,
    productId: product.id,
    productSku: product.sku,
    productName: product.name,
    unit: product.unit,
    quantity,
    reservedQty,
    dispatchedQty: 0,
    backorderQty,
    unitPrice:
      typeof input.unitPrice === "number" && input.unitPrice >= 0
        ? input.unitPrice
        : product.unitPrice,
    status: reservedQty > 0 ? "RESERVED" : "PENDING",
    createdAt: now,
    updatedAt: now,
    dispatches: [],
    notes: input.notes?.trim() || undefined,
  };

  orders.unshift(order);

  appendAuditLog({
    organizationId: session.organizationId,
    user: session.userName,
    role: session.role,
    action: "CREATE",
    resource: "Sales Order",
    resourceId: order.orderNo,
    status: "SUCCESS",
    details: `Created ${order.orderNo} (${quantity} ${order.unit}): ${reservedQty} reserved, ${backorderQty} backorder.`,
  });

  return order;
}

export function transitionSalesOrderStatus(
  session: TenantSession,
  orderId: string,
  nextStatus: SalesOrderStatus,
): SalesOrder {
  const order = orders.find(
    (o) => o.id === orderId && o.organizationId === session.organizationId,
  );
  if (!order) {
    throw new SecurityError(
      404,
      "ORDER_NOT_FOUND",
      "Sales order not found in your organization.",
    );
  }

  if (nextStatus === "CANCELLED") {
    const product = stock.find(
      (p) =>
        p.id === order.productId &&
        p.organizationId === session.organizationId,
    );
    if (product && order.reservedQty > 0) {
      product.reservedQty = Math.max(0, product.reservedQty - order.reservedQty);
      product.availableQty += order.reservedQty;
    }
    const released = order.reservedQty;
    order.reservedQty = 0;
    order.backorderQty = 0;
    order.status = "CANCELLED";
    order.updatedAt = SALES_REFERENCE_DATE;

    appendAuditLog({
      organizationId: session.organizationId,
      user: session.userName,
      role: session.role,
      action: "CANCEL",
      resource: "Sales Order",
      resourceId: order.orderNo,
      status: "SUCCESS",
      details: `Cancelled ${order.orderNo} and released ${released} reserved ${order.unit}.`,
    });
    return order;
  }

  if (nextStatus === "RESERVED" && order.status === "PENDING") {
    const product = stock.find(
      (p) =>
        p.id === order.productId &&
        p.organizationId === session.organizationId,
    );
    if (!product) {
      throw new SecurityError(404, "PRODUCT_NOT_FOUND", "Product stock not found.");
    }
    const need = Math.max(0, order.quantity - order.dispatchedQty - order.reservedQty);
    const alloc = Math.min(need, product.availableQty);
    if (alloc <= 0) {
      throw new SecurityError(
        422,
        "OVERSELL_BLOCKED",
        `Cannot reserve stock: 0 ${product.unit} available.`,
      );
    }
    product.availableQty -= alloc;
    product.reservedQty += alloc;
    order.reservedQty += alloc;
    order.backorderQty = Math.max(
      0,
      order.quantity - order.dispatchedQty - order.reservedQty,
    );
  }

  order.status = nextStatus;
  order.updatedAt = SALES_REFERENCE_DATE;

  appendAuditLog({
    organizationId: session.organizationId,
    user: session.userName,
    role: session.role,
    action: nextStatus === "PACKED" ? "PACK" : nextStatus === "DELIVERED" ? "DELIVER" : "UPDATE",
    resource: "Sales Order",
    resourceId: order.orderNo,
    status: "SUCCESS",
    details: `Updated ${order.orderNo} status to ${nextStatus}.`,
  });

  return order;
}

export function dispatchOrderPartial(
  session: TenantSession,
  input: { orderId: string; batchId: string; dispatchQty: number },
): SalesOrder {
  const order = orders.find(
    (o) => o.id === input.orderId && o.organizationId === session.organizationId,
  );
  if (!order) {
    throw new SecurityError(
      404,
      "ORDER_NOT_FOUND",
      "Sales order not found in your organization.",
    );
  }

  const batch = batches.find(
    (b) =>
      b.id === input.batchId && b.organizationId === session.organizationId,
  );
  if (!batch || batch.productId !== order.productId) {
    throw new SecurityError(
      404,
      "BATCH_NOT_FOUND",
      "Selected stock batch was not found for this product.",
    );
  }

  const expiry = getBatchExpiryStatus(batch.expiryDate, SALES_REFERENCE_DATE);
  if (expiry.status === "EXPIRED") {
    appendAuditLog({
      organizationId: session.organizationId,
      user: session.userName,
      role: session.role,
      action: "DISPATCH",
      resource: "Stock Batch",
      resourceId: batch.batchCode,
      status: "FAILED",
      details: `Blocked dispatch of expired batch ${batch.batchCode} (expired on ${batch.expiryDate}).`,
    });
    throw new SecurityError(
      422,
      "EXPIRED_BATCH_BLOCKED",
      `Cannot dispatch batch ${batch.batchCode}: this batch expired on ${batch.expiryDate} (${expiry.label}). Please select a valid non-expired batch.`,
    );
  }

  const qty = Math.floor(Number(input.dispatchQty));
  const remainingOrderQty = Math.max(0, order.quantity - order.dispatchedQty);
  if (!Number.isFinite(qty) || qty <= 0 || qty > remainingOrderQty) {
    throw new SecurityError(
      400,
      "INVALID_DISPATCH_QTY",
      `Dispatch quantity must be between 1 and ${remainingOrderQty}.`,
    );
  }
  if (qty > batch.quantity) {
    throw new SecurityError(
      422,
      "INSUFFICIENT_BATCH_STOCK",
      `Batch ${batch.batchCode} only has ${batch.quantity} units available.`,
    );
  }

  const product = stock.find(
    (p) =>
      p.id === order.productId &&
      p.organizationId === session.organizationId,
  );
  const consumeFromReserved = Math.min(order.reservedQty, qty);
  const consumeFromAvailable = qty - consumeFromReserved;
  if (product) {
    product.reservedQty = Math.max(0, product.reservedQty - consumeFromReserved);
    product.availableQty = Math.max(0, product.availableQty - consumeFromAvailable);
  }

  batch.quantity -= qty;
  order.reservedQty = Math.max(0, order.reservedQty - consumeFromReserved);
  order.dispatchedQty += qty;
  order.backorderQty = Math.max(0, order.quantity - order.dispatchedQty);
  order.status = "DISPATCHED";
  order.updatedAt = SALES_REFERENCE_DATE;
  order.dispatches.push({
    id: `dsp-${Date.now()}`,
    dispatchCode: `DSP-2026-${820 + order.dispatches.length}`,
    batchId: batch.id,
    batchCode: batch.batchCode,
    quantity: qty,
    dispatchedAt: SALES_REFERENCE_DATE,
    dispatchedBy: session.userName,
  });

  appendAuditLog({
    organizationId: session.organizationId,
    user: session.userName,
    role: session.role,
    action: "DISPATCH",
    resource: "Sales Order",
    resourceId: order.orderNo,
    status: "SUCCESS",
    details: `Dispatched ${qty} ${order.unit} from ${batch.batchCode}. Backorder remaining: ${order.backorderQty}.`,
  });

  return order;
}
