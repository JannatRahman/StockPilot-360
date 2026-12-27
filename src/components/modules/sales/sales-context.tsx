"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import {
  getBatchExpiryStatus,
  SALES_REFERENCE_DATE,
} from "@/components/modules/sales/helpers";
import {
  DEFAULT_ORG_ID,
  INITIAL_PRODUCT_STOCK,
  INITIAL_SALES_ORDERS,
  INITIAL_SALES_RETURNS,
  INITIAL_STOCK_BATCHES,
} from "@/components/modules/sales/mock-data";
import type {
  OversellPolicy,
  ProductStock,
  SalesOrder,
  SalesOrderStatus,
  SalesReturnRecord,
  StockBatch,
} from "@/types/sales";

interface ActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  order?: SalesOrder;
}

interface SalesContextValue {
  organizationId: string;
  orders: SalesOrder[];
  stock: ProductStock[];
  batches: StockBatch[];
  returns: SalesReturnRecord[];
  toast: { type: "success" | "error"; text: string } | null;
  clearToast: () => void;
  createOrder: (input: {
    customerName: string;
    customerEmail?: string;
    productId: string;
    quantity: number;
    unitPrice: number;
    oversellPolicy: OversellPolicy;
    notes?: string;
  }) => ActionResult;
  reserveOrder: (orderId: string) => ActionResult;
  packOrder: (orderId: string) => ActionResult;
  markDelivered: (orderId: string) => ActionResult;
  cancelOrder: (orderId: string) => ActionResult;
  dispatchPartial: (input: {
    orderId: string;
    batchId: string;
    dispatchQty: number;
  }) => ActionResult;
}

const SalesContext = createContext<SalesContextValue | null>(null);

export function SalesProvider({ children }: { children: ReactNode }) {
  const [orders, setOrders] = useState<SalesOrder[]>(INITIAL_SALES_ORDERS);
  const [stock, setStock] = useState<ProductStock[]>(INITIAL_PRODUCT_STOCK);
  const [batches, setBatches] = useState<StockBatch[]>(INITIAL_STOCK_BATCHES);
  const [returns] = useState<SalesReturnRecord[]>(INITIAL_SALES_RETURNS);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  const clearToast = useCallback(() => setToast(null), []);

  const createOrder = useCallback(
    (input: {
      customerName: string;
      customerEmail?: string;
      productId: string;
      quantity: number;
      unitPrice: number;
      oversellPolicy: OversellPolicy;
      notes?: string;
    }): ActionResult => {
      const customerName = input.customerName.trim();
      const quantity = Math.floor(Number(input.quantity));
      if (!customerName) {
        return { ok: false, error: "Customer name is required." };
      }
      if (!Number.isFinite(quantity) || quantity <= 0) {
        return { ok: false, error: "Order quantity must be greater than zero." };
      }

      const product = stock.find((s) => s.id === input.productId);
      if (!product) {
        return { ok: false, error: "Selected product stock record not found." };
      }

      if (
        input.oversellPolicy === "STRICT_BLOCK" &&
        quantity > product.availableQty
      ) {
        return {
          ok: false,
          error: `Overselling blocked: requested ${quantity} ${product.unit}, but only ${product.availableQty} ${product.unit} are available at ${product.warehouseName}. Reduce quantity or switch to Backorder mode.`,
        };
      }

      const reservedQty = Math.min(quantity, product.availableQty);
      const backorderQty = Math.max(0, quantity - reservedQty);
      const nextOrderNo = `SO-2026-${1011 + orders.length}`;

      const newOrder: SalesOrder = {
        id: `so-local-${orders.length + 1}-${quantity}`,
        organizationId: DEFAULT_ORG_ID,
        orderNo: nextOrderNo,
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
        unitPrice: Math.max(0, Number(input.unitPrice) || product.unitPrice),
        status: reservedQty > 0 ? "RESERVED" : "PENDING",
        createdAt: SALES_REFERENCE_DATE,
        updatedAt: SALES_REFERENCE_DATE,
        dispatches: [],
        notes: input.notes?.trim() || undefined,
      };

      setStock((prev) =>
        prev.map((item) =>
          item.id === product.id
            ? {
                ...item,
                availableQty: item.availableQty - reservedQty,
                reservedQty: item.reservedQty + reservedQty,
              }
            : item,
        ),
      );
      setOrders((prev) => [newOrder, ...prev]);

      const msg =
        backorderQty > 0
          ? `Created ${newOrder.orderNo}: ${reservedQty} ${product.unit} reserved, ${backorderQty} ${product.unit} marked as Backorder.`
          : `Created ${newOrder.orderNo} and reserved ${reservedQty} ${product.unit} from Available stock.`;
      setToast({ type: "success", text: msg });
      return { ok: true, message: msg, order: newOrder };
    },
    [orders.length, stock],
  );

  const reserveOrder = useCallback(
    (orderId: string): ActionResult => {
      const order = orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "Order not found." };
      const product = stock.find((s) => s.id === order.productId);
      if (!product) return { ok: false, error: "Stock record not found." };

      const needed = Math.max(0, order.quantity - order.dispatchedQty - order.reservedQty);
      if (needed === 0) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? { ...o, status: "RESERVED", updatedAt: SALES_REFERENCE_DATE }
              : o,
          ),
        );
        const msg = `${order.orderNo} confirmed as Reserved.`;
        setToast({ type: "success", text: msg });
        return { ok: true, message: msg };
      }

      if (product.availableQty <= 0) {
        const error = `Cannot reserve stock for ${order.orderNo}: 0 ${product.unit} available.`;
        setToast({ type: "error", text: error });
        return { ok: false, error };
      }

      const allocated = Math.min(needed, product.availableQty);
      setStock((prev) =>
        prev.map((s) =>
          s.id === product.id
            ? {
                ...s,
                availableQty: s.availableQty - allocated,
                reservedQty: s.reservedQty + allocated,
              }
            : s,
        ),
      );
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                reservedQty: o.reservedQty + allocated,
                backorderQty: Math.max(0, o.quantity - o.dispatchedQty - (o.reservedQty + allocated)),
                status: "RESERVED",
                updatedAt: SALES_REFERENCE_DATE,
              }
            : o,
        ),
      );
      const msg = `Reserved ${allocated} ${order.unit} for ${order.orderNo}.`;
      setToast({ type: "success", text: msg });
      return { ok: true, message: msg };
    },
    [orders, stock],
  );

  const updateSimpleStatus = useCallback(
    (orderId: string, nextStatus: SalesOrderStatus, label: string): ActionResult => {
      const order = orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "Order not found." };
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? { ...o, status: nextStatus, updatedAt: SALES_REFERENCE_DATE }
            : o,
        ),
      );
      const msg = `${order.orderNo} moved to ${label}.`;
      setToast({ type: "success", text: msg });
      return { ok: true, message: msg };
    },
    [orders],
  );

  const packOrder = useCallback(
    (orderId: string) => updateSimpleStatus(orderId, "PACKED", "Packed"),
    [updateSimpleStatus],
  );

  const markDelivered = useCallback(
    (orderId: string) => updateSimpleStatus(orderId, "DELIVERED", "Delivered"),
    [updateSimpleStatus],
  );

  const cancelOrder = useCallback(
    (orderId: string): ActionResult => {
      const order = orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "Order not found." };

      const released = order.reservedQty;
      if (released > 0) {
        setStock((prev) =>
          prev.map((s) =>
            s.id === order.productId
              ? {
                  ...s,
                  reservedQty: Math.max(0, s.reservedQty - released),
                  availableQty: s.availableQty + released,
                }
              : s,
          ),
        );
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                reservedQty: 0,
                backorderQty: 0,
                status: "CANCELLED",
                updatedAt: SALES_REFERENCE_DATE,
              }
            : o,
        ),
      );
      const msg =
        released > 0
          ? `Cancelled ${order.orderNo} and released ${released} reserved ${order.unit} back to Available.`
          : `Cancelled ${order.orderNo}.`;
      setToast({ type: "success", text: msg });
      return { ok: true, message: msg };
    },
    [orders],
  );

  const dispatchPartial = useCallback(
    (input: {
      orderId: string;
      batchId: string;
      dispatchQty: number;
    }): ActionResult => {
      const order = orders.find((o) => o.id === input.orderId);
      if (!order) return { ok: false, error: "Order not found." };

      const batch = batches.find((b) => b.id === input.batchId);
      if (!batch || batch.productId !== order.productId) {
        return { ok: false, error: "Please select a valid stock batch for this product." };
      }

      const expiry = getBatchExpiryStatus(batch.expiryDate, SALES_REFERENCE_DATE);
      if (expiry.status === "EXPIRED") {
        return {
          ok: false,
          error: `Dispatch blocked: Batch ${batch.batchCode} expired on ${batch.expiryDate} (${expiry.label}). Expired inventory cannot be dispatched — select a valid batch instead.`,
        };
      }

      const remaining = Math.max(0, order.quantity - order.dispatchedQty);
      const qty = Math.floor(Number(input.dispatchQty));
      if (!Number.isFinite(qty) || qty <= 0) {
        return { ok: false, error: "Dispatch quantity must be greater than zero." };
      }
      if (qty > remaining) {
        return {
          ok: false,
          error: `Dispatch quantity (${qty}) exceeds remaining order quantity (${remaining}).`,
        };
      }
      if (qty > batch.quantity) {
        return {
          ok: false,
          error: `Batch ${batch.batchCode} only has ${batch.quantity} ${order.unit} available.`,
        };
      }

      const consumeReserved = Math.min(order.reservedQty, qty);
      const consumeAvailable = qty - consumeReserved;
      const newDispatchedTotal = order.dispatchedQty + qty;
      const newBackorder = Math.max(0, order.quantity - newDispatchedTotal);

      setBatches((prev) =>
        prev.map((b) =>
          b.id === batch.id ? { ...b, quantity: b.quantity - qty } : b,
        ),
      );
      setStock((prev) =>
        prev.map((s) =>
          s.id === order.productId
            ? {
                ...s,
                reservedQty: Math.max(0, s.reservedQty - consumeReserved),
                availableQty: Math.max(0, s.availableQty - consumeAvailable),
              }
            : s,
        ),
      );
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                reservedQty: Math.max(0, o.reservedQty - consumeReserved),
                dispatchedQty: newDispatchedTotal,
                backorderQty: newBackorder,
                status: "DISPATCHED",
                updatedAt: SALES_REFERENCE_DATE,
                dispatches: [
                  ...o.dispatches,
                  {
                    id: `dsp-${o.dispatches.length + 1}-${qty}`,
                    dispatchCode: `DSP-2026-${820 + o.dispatches.length}`,
                    batchId: batch.id,
                    batchCode: batch.batchCode,
                    quantity: qty,
                    dispatchedAt: SALES_REFERENCE_DATE,
                    dispatchedBy: "Rafiqul Islam",
                  },
                ],
              }
            : o,
        ),
      );

      const msg =
        newBackorder > 0
          ? `Dispatched ${qty} ${order.unit} from ${batch.batchCode}. Remaining ${newBackorder} ${order.unit} kept as Backorder.`
          : `Dispatched final ${qty} ${order.unit} from ${batch.batchCode}. Order is fully dispatched.`;
      setToast({ type: "success", text: msg });
      return { ok: true, message: msg };
    },
    [batches, orders],
  );

  return (
    <SalesContext.Provider
      value={{
        organizationId: DEFAULT_ORG_ID,
        orders,
        stock,
        batches,
        returns,
        toast,
        clearToast,
        createOrder,
        reserveOrder,
        packOrder,
        markDelivered,
        cancelOrder,
        dispatchPartial,
      }}
    >
      {children}
    </SalesContext.Provider>
  );
}

export function useSales(): SalesContextValue {
  const ctx = useContext(SalesContext);
  if (!ctx) {
    throw new Error("useSales must be used inside SalesProvider");
  }
  return ctx;
}
