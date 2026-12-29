"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { INITIAL_INVENTORY_PRODUCTS } from "@/data/inventory-manager/products";
import { INITIAL_STOCK_BALANCES } from "@/data/inventory-manager/stock-balances";
import { INVENTORY_WAREHOUSES } from "@/data/inventory-manager/warehouses";
import {
  INITIAL_SALES_CUSTOMERS,
  INITIAL_SALES_ORDERS,
  INITIAL_SALES_PERMISSIONS,
  INITIAL_SALES_PROFILE,
  INITIAL_SALES_RETURNS,
  INITIAL_STOCK_RESERVATIONS,
} from "@/data/sales-manager/workspace";
import {
  computeEligibleAvailableStock,
  computeReturnableQtyForOrderItem,
} from "@/lib/sales-manager/calculations";
import { useDashboardSound } from "@/components/shared/sound-system";
import type { StockBalance } from "@/types/inventory-manager";
import type {
  SalesCustomer,
  SalesOrder,
  SalesOrderItem,
  SalesPermissions,
  SalesProfileState,
  SalesReturn,
  SalesReturnStatus,
  StockReservation,
} from "@/types/sales-manager";

export interface SalesToast {
  id: string;
  tone: "success" | "info" | "warning";
  message: string;
}

interface SalesContextValue {
  customers: SalesCustomer[];
  orders: SalesOrder[];
  reservations: StockReservation[];
  returns: SalesReturn[];
  stockBalances: StockBalance[];
  products: typeof INITIAL_INVENTORY_PRODUCTS;
  warehouses: typeof INVENTORY_WAREHOUSES;
  permissions: SalesPermissions;
  profile: SalesProfileState;
  toast: SalesToast | null;
  dismissToast: () => void;
  notify: (message: string, tone?: SalesToast["tone"]) => void;

  getCustomer: (customerId: string) => SalesCustomer | undefined;
  getCustomerName: (customerId: string) => string;
  getWarehouseName: (warehouseId: string) => string;
  getProductName: (productId: string) => string;
  getProductSku: (productId: string) => string;
  getStockBalance: (productId: string, warehouseId: string) => StockBalance | undefined;
  getAvailableStock: (productId: string, warehouseId: string) => number;

  addCustomer: (input: Omit<SalesCustomer, "id" | "code" | "createdAt">) => void;
  updateCustomer: (id: string, patch: Partial<SalesCustomer>) => void;

  createOrder: (
    input: {
      customerId: string;
      warehouseId: string;
      expectedDispatchDate: string;
      orderDiscountCents: number;
      taxRateBps: number;
      notes: string;
      items: Pick<SalesOrderItem, "productId" | "quantity" | "unitPriceCents" | "discountCents">[];
    },
    confirmAndReserve: boolean
  ) => { ok: boolean; orderId?: string; error?: string };

  updateDraftOrder: (
    orderId: string,
    patch: Partial<Pick<SalesOrder, "expectedDispatchDate" | "notes" | "orderDiscountCents">>
  ) => { ok: boolean; error?: string };

  confirmAndReserveOrder: (orderId: string) => { ok: boolean; error?: string };
  cancelOrder: (orderId: string) => { ok: boolean; error?: string };
  releaseReservation: (reservationId: string) => { ok: boolean; error?: string };

  createReturn: (input: {
    orderId: string;
    productId: string;
    requestedQty: number;
    reason: string;
    notes: string;
  }) => { ok: boolean; error?: string };

  updateReturnStatus: (returnId: string, status: SalesReturnStatus) => void;
  updateProfile: (patch: Partial<SalesProfileState>) => void;
}

const SalesContext = createContext<SalesContextValue | null>(null);

export function SalesProvider({ children }: { children: React.ReactNode }) {
  const { playSound } = useDashboardSound();
  const [customers, setCustomers] = useState<SalesCustomer[]>(INITIAL_SALES_CUSTOMERS);
  const [orders, setOrders] = useState<SalesOrder[]>(INITIAL_SALES_ORDERS);
  const [reservations, setReservations] = useState<StockReservation[]>(
    INITIAL_STOCK_RESERVATIONS
  );
  const [stockBalances, setStockBalances] = useState<StockBalance[]>(INITIAL_STOCK_BALANCES);
  const [returns, setReturns] = useState<SalesReturn[]>(INITIAL_SALES_RETURNS);
  const [permissions] = useState<SalesPermissions>(INITIAL_SALES_PERMISSIONS);
  const [profile, setProfile] = useState<SalesProfileState>(INITIAL_SALES_PROFILE);
  const [toast, setToast] = useState<SalesToast | null>(null);

  const dismissToast = useCallback(() => setToast(null), []);
  const notify = useCallback(
    (message: string, tone: SalesToast["tone"] = "success") => {
      playSound(
        tone === "warning"
          ? "warning"
          : tone === "info"
            ? "notification"
            : "success",
      );
      setToast({ id: `${Date.now()}`, tone, message });
    },
    [playSound]
  );
  const reportActionError = useCallback(
    (error: string) => {
      playSound("error");
      return { ok: false as const, error };
    },
    [playSound]
  );

  const getCustomer = useCallback(
    (customerId: string) => customers.find((c) => c.id === customerId),
    [customers]
  );

  const getCustomerName = useCallback(
    (customerId: string) =>
      customers.find((c) => c.id === customerId)?.name ?? "Unknown Customer",
    [customers]
  );

  const getWarehouseName = useCallback(
    (warehouseId: string) =>
      INVENTORY_WAREHOUSES.find((w) => w.id === warehouseId)?.name ?? warehouseId,
    []
  );

  const getProductName = useCallback(
    (productId: string) =>
      INITIAL_INVENTORY_PRODUCTS.find((p) => p.id === productId)?.name ?? productId,
    []
  );

  const getProductSku = useCallback(
    (productId: string) =>
      INITIAL_INVENTORY_PRODUCTS.find((p) => p.id === productId)?.sku ?? "N/A",
    []
  );

  const getStockBalance = useCallback(
    (productId: string, warehouseId: string) =>
      stockBalances.find(
        (b) => b.productId === productId && b.warehouseId === warehouseId
      ),
    [stockBalances]
  );

  const getAvailableStock = useCallback(
    (productId: string, warehouseId: string) =>
      computeEligibleAvailableStock(getStockBalance(productId, warehouseId)),
    [getStockBalance]
  );

  const addCustomer = useCallback(
    (input: Omit<SalesCustomer, "id" | "code" | "createdAt">) => {
      const seq = 1001 + customers.length;
      const created: SalesCustomer = {
        ...input,
        id: `cust-${Date.now()}`,
        code: `CUST-${seq}`,
        createdAt: "2026-12-26",
      };
      setCustomers((prev) => [created, ...prev]);
      notify(`Customer "${created.name}" added to local demo directory.`);
    },
    [customers.length, notify]
  );

  const updateCustomer = useCallback(
    (id: string, patch: Partial<SalesCustomer>) => {
      setCustomers((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
      );
      notify("Customer contact details updated in local state.");
    },
    [notify]
  );

  const createOrder = useCallback(
    (
      input: {
        customerId: string;
        warehouseId: string;
        expectedDispatchDate: string;
        orderDiscountCents: number;
        taxRateBps: number;
        notes: string;
        items: Pick<
          SalesOrderItem,
          "productId" | "quantity" | "unitPriceCents" | "discountCents"
        >[];
      },
      confirmAndReserve: boolean
    ): { ok: boolean; orderId?: string; error?: string } => {
      if (input.items.length === 0) {
      return reportActionError("Add at least one product line item.");
      }

      for (const line of input.items) {
        if (line.quantity <= 0) {
        return reportActionError("Line quantity must be greater than zero.");
        }
        if (confirmAndReserve) {
          if (!permissions.canReserveStock) {
          return reportActionError(
            "Permission denied: stock reservation is disabled for this role.",
          );
          }
          const available = getAvailableStock(line.productId, input.warehouseId);
          if (line.quantity > available) {
          return reportActionError(
            `Insufficient stock for ${getProductName(line.productId)} at ${getWarehouseName(input.warehouseId)}: requested ${line.quantity}, available ${available}.`,
          );
          }
        }
      }

      const seq = 4413 + orders.length;
      const orderId = `so-${Date.now()}`;
      const orderNumber = `SO-2026-${seq}`;

      const items: SalesOrderItem[] = input.items.map((line, idx) => ({
        id: `soi-${Date.now()}-${idx}`,
        productId: line.productId,
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
        discountCents: permissions.canApplyDiscounts ? line.discountCents : 0,
        reservedQty: confirmAndReserve ? line.quantity : 0,
        pickedQty: 0,
        packedQty: 0,
        dispatchedQty: 0,
      }));

      const newOrder: SalesOrder = {
        id: orderId,
        orderNumber,
        customerId: input.customerId,
        warehouseId: input.warehouseId,
        orderDate: "2026-12-26",
        expectedDispatchDate: input.expectedDispatchDate,
        status: confirmAndReserve ? "Reserved" : "Pending Confirmation",
        reservationStatus: confirmAndReserve ? "Reserved" : "Not Reserved",
        fulfillmentStatus: "Awaiting Picking",
        taxRateBps: input.taxRateBps,
        orderDiscountCents: permissions.canApplyDiscounts
          ? input.orderDiscountCents
          : 0,
        notes: input.notes,
        items,
        timeline: [
          {
            id: `tl-${Date.now()}`,
            timestamp: "2026-12-26 10:00",
            actor: profile.name,
            action: confirmAndReserve
              ? "Order Confirmed & Stock Reserved"
              : "Order Created (Pending Confirmation)",
            detail: confirmAndReserve
              ? `Reserved stock at ${getWarehouseName(input.warehouseId)}.`
              : "Awaiting stock reservation.",
          },
        ],
      };

      if (confirmAndReserve) {
        const newReservations: StockReservation[] = items.map((item, idx) => ({
          id: `res-${Date.now()}-${idx}`,
          reservationNumber: `RES-2026-${912 + reservations.length + idx}`,
          orderId,
          orderNumber,
          productId: item.productId,
          warehouseId: input.warehouseId,
          reservedQty: item.quantity,
          reservationDate: "2026-12-26",
          expirationDate: "2026-12-31",
          status: "Active",
        }));

        setReservations((prev) => [...newReservations, ...prev]);
        setStockBalances((prev) =>
          prev.map((bal) => {
            if (bal.warehouseId !== input.warehouseId) return bal;
            const match = items.find((i) => i.productId === bal.productId);
            if (!match) return bal;
            return { ...bal, reservedQty: bal.reservedQty + match.quantity };
          })
        );
      }

      setOrders((prev) => [newOrder, ...prev]);
      notify(
        confirmAndReserve
          ? `Order ${orderNumber} created and stock reserved (demo state).`
          : `Order ${orderNumber} saved as Pending Confirmation.`
      );
      return { ok: true, orderId };
    },
    [
      orders.length,
      reservations.length,
      permissions,
      profile.name,
      getAvailableStock,
      getProductName,
      getWarehouseName,
      notify,
      reportActionError,
    ]
  );

  const updateDraftOrder = useCallback(
    (
      orderId: string,
      patch: Partial<Pick<SalesOrder, "expectedDispatchDate" | "notes" | "orderDiscountCents">>
    ): { ok: boolean; error?: string } => {
      const target = orders.find((o) => o.id === orderId);
      if (!target) return reportActionError("Order not found.");
      if (target.status !== "Draft" && target.status !== "Pending Confirmation") {
        return reportActionError(
          "Only Draft or Pending Confirmation orders can be edited.",
        );
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o))
      );
      notify(`Order ${target.orderNumber} updated in local state.`);
      return { ok: true };
    },
    [orders, notify, reportActionError]
  );

  const confirmAndReserveOrder = useCallback(
    (orderId: string): { ok: boolean; error?: string } => {
      if (!permissions.canReserveStock) {
        return reportActionError("Permission denied: cannot reserve stock.");
      }
      const target = orders.find((o) => o.id === orderId);
      if (!target) return reportActionError("Order not found.");
      if (
        target.status !== "Draft" &&
        target.status !== "Pending Confirmation"
      ) {
        return reportActionError("Order is already confirmed or closed.");
      }

      for (const item of target.items) {
        const available = getAvailableStock(item.productId, target.warehouseId);
        if (item.quantity > available) {
          return reportActionError(
            `Insufficient stock for ${getProductName(item.productId)}: requested ${item.quantity}, available ${available}.`,
          );
        }
      }

      const newReservations: StockReservation[] = target.items.map((item, idx) => ({
        id: `res-${Date.now()}-${idx}`,
        reservationNumber: `RES-2026-${912 + reservations.length + idx}`,
        orderId: target.id,
        orderNumber: target.orderNumber,
        productId: item.productId,
        warehouseId: target.warehouseId,
        reservedQty: item.quantity,
        reservationDate: "2026-12-26",
        expirationDate: "2026-12-31",
        status: "Active",
      }));

      setReservations((prev) => [...newReservations, ...prev]);
      setStockBalances((prev) =>
        prev.map((bal) => {
          if (bal.warehouseId !== target.warehouseId) return bal;
          const match = target.items.find((i) => i.productId === bal.productId);
          if (!match) return bal;
          return { ...bal, reservedQty: bal.reservedQty + match.quantity };
        })
      );

      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: "Reserved",
                reservationStatus: "Reserved",
                items: o.items.map((i) => ({ ...i, reservedQty: i.quantity })),
                timeline: [
                  {
                    id: `tl-${Date.now()}`,
                    timestamp: "2026-12-26 10:15",
                    actor: profile.name,
                    action: "Stock Reserved",
                    detail: `Reserved all order lines at ${getWarehouseName(target.warehouseId)}.`,
                  },
                  ...o.timeline,
                ],
              }
            : o
        )
      );

      notify(`Order ${target.orderNumber} confirmed and stock reserved.`);
      return { ok: true };
    },
    [
      permissions.canReserveStock,
      orders,
      reservations.length,
      profile.name,
      getAvailableStock,
      getProductName,
      getWarehouseName,
      notify,
      reportActionError,
    ]
  );

  const cancelOrder = useCallback(
    (orderId: string): { ok: boolean; error?: string } => {
      if (!permissions.canCancelOrders) {
        return reportActionError("Permission denied: cannot cancel orders.");
      }
      const target = orders.find((o) => o.id === orderId);
      if (!target) return reportActionError("Order not found.");
      if (
        target.status === "Fulfilled" ||
        target.status === "Dispatched" ||
        target.status === "Cancelled"
      ) {
        return reportActionError(
          "Fulfilled, dispatched, or already cancelled orders cannot be cancelled.",
        );
      }

      // Release only unfulfilled reservation quantities (reservedQty - dispatchedQty)
      const releaseByProduct = new Map<string, number>();
      for (const item of target.items) {
        const unfulfilled = Math.max(0, item.reservedQty - item.dispatchedQty);
        if (unfulfilled > 0) {
          releaseByProduct.set(item.productId, unfulfilled);
        }
      }

      if (releaseByProduct.size > 0) {
        setStockBalances((prev) =>
          prev.map((bal) => {
            if (bal.warehouseId !== target.warehouseId) return bal;
            const releaseQty = releaseByProduct.get(bal.productId) ?? 0;
            if (releaseQty <= 0) return bal;
            return {
              ...bal,
              reservedQty: Math.max(0, bal.reservedQty - releaseQty),
            };
          })
        );

        setReservations((prev) =>
          prev.map((r) =>
            r.orderId === orderId && r.status === "Active"
              ? { ...r, status: "Released" }
              : r
          )
        );
      }

      const hadDispatched = target.items.some((i) => i.dispatchedQty > 0);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: "Cancelled",
                reservationStatus: hadDispatched ? "Partially Released" : "Released",
                fulfillmentStatus: "Cancelled",
                items: o.items.map((i) => ({
                  ...i,
                  reservedQty: i.dispatchedQty,
                })),
                timeline: [
                  {
                    id: `tl-${Date.now()}`,
                    timestamp: "2026-12-26 10:30",
                    actor: profile.name,
                    action: "Order Cancelled",
                    detail: "Released eligible unfulfilled stock reservations.",
                  },
                  ...o.timeline,
                ],
              }
            : o
        )
      );

      notify(`Order ${target.orderNumber} cancelled and unfulfilled reservations released.`, "warning");
      return { ok: true };
    },
    [permissions.canCancelOrders, orders, profile.name, notify, reportActionError]
  );

  const releaseReservation = useCallback(
    (reservationId: string): { ok: boolean; error?: string } => {
      if (!permissions.canReleaseReservations) {
        return reportActionError(
          "Permission denied: cannot release stock reservations.",
        );
      }
      const resv = reservations.find((r) => r.id === reservationId);
      if (!resv || resv.status !== "Active") {
        return reportActionError("Only active reservations can be released.");
      }

      const linkedOrder = orders.find((o) => o.id === resv.orderId);
      const linkedLine = linkedOrder?.items.find((i) => i.productId === resv.productId);
      const eligibleReleaseQty = linkedLine
        ? Math.max(0, resv.reservedQty - linkedLine.dispatchedQty)
        : resv.reservedQty;

      setReservations((prev) =>
        prev.map((r) => (r.id === reservationId ? { ...r, status: "Released" } : r))
      );

      if (eligibleReleaseQty > 0) {
        setStockBalances((prev) =>
          prev.map((bal) =>
            bal.productId === resv.productId && bal.warehouseId === resv.warehouseId
              ? {
                  ...bal,
                  reservedQty: Math.max(0, bal.reservedQty - eligibleReleaseQty),
                }
              : bal
          )
        );
      }

      notify(`Reservation ${resv.reservationNumber} released (${eligibleReleaseQty} units).`, "info");
      return { ok: true };
    },
    [permissions.canReleaseReservations, reservations, orders, notify, reportActionError]
  );

  const createReturn = useCallback(
    (input: {
      orderId: string;
      productId: string;
      requestedQty: number;
      reason: string;
      notes: string;
    }): { ok: boolean; error?: string } => {
      if (!permissions.canCreateReturns) {
        return reportActionError("Permission denied: cannot create sales returns.");
      }
      const order = orders.find((o) => o.id === input.orderId);
      if (!order) return reportActionError("Original order not found.");

      const maxReturnable = computeReturnableQtyForOrderItem(
        input.orderId,
        input.productId,
        orders,
        returns
      );
      if (input.requestedQty <= 0) {
        return reportActionError("Return quantity must be greater than zero.");
      }
      if (input.requestedQty > maxReturnable) {
        return reportActionError(
          `Return quantity (${input.requestedQty}) exceeds fulfilled/returnable units (${maxReturnable}).`,
        );
      }

      const created: SalesReturn = {
        id: `sr-${Date.now()}`,
        returnNumber: `SRET-2026-${305 + returns.length}`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerId: order.customerId,
        warehouseId: order.warehouseId,
        productId: input.productId,
        requestedQty: input.requestedQty,
        reason: input.reason.trim(),
        requestDate: "2026-12-26",
        status: "Requested",
        disposition: "Pending Inspection",
        notes: input.notes.trim(),
      };

      setReturns((prev) => [created, ...prev]);
      notify(`Sales return ${created.returnNumber} recorded for warehouse inspection.`);
      return { ok: true };
    },
    [permissions.canCreateReturns, orders, returns, notify, reportActionError]
  );

  const updateReturnStatus = useCallback(
    (returnId: string, status: SalesReturnStatus) => {
      setReturns((prev) =>
        prev.map((r) => (r.id === returnId ? { ...r, status } : r))
      );
      notify(`Return status updated to ${status} (coordination state).`, "info");
    },
    [notify]
  );

  const updateProfile = useCallback(
    (patch: Partial<SalesProfileState>) => {
      setProfile((prev) => ({ ...prev, ...patch }));
      notify("Sales Manager profile updated in session state.");
    },
    [notify]
  );

  const value = useMemo<SalesContextValue>(
    () => ({
      customers,
      orders,
      reservations,
      returns,
      stockBalances,
      products: INITIAL_INVENTORY_PRODUCTS,
      warehouses: INVENTORY_WAREHOUSES,
      permissions,
      profile,
      toast,
      dismissToast,
      notify,
      getCustomer,
      getCustomerName,
      getWarehouseName,
      getProductName,
      getProductSku,
      getStockBalance,
      getAvailableStock,
      addCustomer,
      updateCustomer,
      createOrder,
      updateDraftOrder,
      confirmAndReserveOrder,
      cancelOrder,
      releaseReservation,
      createReturn,
      updateReturnStatus,
      updateProfile,
    }),
    [
      customers,
      orders,
      reservations,
      returns,
      stockBalances,
      permissions,
      profile,
      toast,
      dismissToast,
      notify,
      getCustomer,
      getCustomerName,
      getWarehouseName,
      getProductName,
      getProductSku,
      getStockBalance,
      getAvailableStock,
      addCustomer,
      updateCustomer,
      createOrder,
      updateDraftOrder,
      confirmAndReserveOrder,
      cancelOrder,
      releaseReservation,
      createReturn,
      updateReturnStatus,
      updateProfile,
    ]
  );

  return <SalesContext.Provider value={value}>{children}</SalesContext.Provider>;
}

export function useSales() {
  const ctx = useContext(SalesContext);
  if (!ctx) {
    throw new Error("useSales must be used within SalesProvider");
  }
  return ctx;
}
