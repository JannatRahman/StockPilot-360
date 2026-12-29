"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { INITIAL_INVENTORY_PRODUCTS } from "@/data/inventory-manager/products";
import { INVENTORY_WAREHOUSES } from "@/data/inventory-manager/warehouses";
import {
  INITIAL_PROCUREMENT_GRNS,
  INITIAL_PURCHASE_ORDERS,
  INITIAL_PURCHASE_RETURNS,
  INITIAL_RECEIVING_DISCREPANCIES,
  INITIAL_REQUISITIONS,
  INITIAL_SUPPLIERS,
  INITIAL_SUPPLIER_PAYMENTS,
} from "@/data/procurement-officer/workspace";
import { computeReturnableQtyForPoItem } from "@/lib/procurement-officer/calculations";
import { useDashboardSound } from "@/components/shared/sound-system";
import type {
  DiscrepancyResolutionStatus,
  ProcurementGrnSummary,
  PurchaseOrder,
  PurchaseRequisition,
  PurchaseReturn,
  ReceivingDiscrepancy,
  Supplier,
  SupplierPayment,
} from "@/types/procurement-officer";

export interface ProcurementToast {
  id: string;
  tone: "success" | "info" | "warning";
  message: string;
}

interface ProcurementContextValue {
  suppliers: Supplier[];
  requisitions: PurchaseRequisition[];
  purchaseOrders: PurchaseOrder[];
  grns: ProcurementGrnSummary[];
  discrepancies: ReceivingDiscrepancy[];
  returns: PurchaseReturn[];
  payments: SupplierPayment[];
  products: typeof INITIAL_INVENTORY_PRODUCTS;
  warehouses: typeof INVENTORY_WAREHOUSES;
  toast: ProcurementToast | null;
  dismissToast: () => void;
  notify: (message: string, tone?: ProcurementToast["tone"]) => void;

  getSupplier: (supplierId: string) => Supplier | undefined;
  getSupplierName: (supplierId: string) => string;
  getWarehouseName: (warehouseId: string) => string;
  getProductName: (productId: string) => string;
  getProductSku: (productId: string) => string;

  addSupplier: (input: Omit<Supplier, "id" | "code" | "createdAt">) => void;
  updateSupplier: (id: string, patch: Partial<Supplier>) => void;
  setSupplierStatus: (id: string, status: Supplier["status"]) => void;

  createRequisition: (
    input: Omit<PurchaseRequisition, "id" | "requisitionNumber" | "createdAt" | "updatedAt" | "approverName" | "approvedAt" | "linkedPoId">,
    submitImmediately?: boolean
  ) => void;
  updateRequisition: (id: string, patch: Partial<PurchaseRequisition>) => void;
  submitRequisition: (id: string) => void;
  cancelRequisition: (id: string) => void;

  createPurchaseOrder: (
    input: Omit<PurchaseOrder, "id" | "poNumber" | "createdBy" | "approvedBy">,
    submitForApproval?: boolean
  ) => void;
  updatePurchaseOrder: (id: string, patch: Partial<PurchaseOrder>) => void;
  submitPoForApproval: (id: string) => void;
  sendPoToSupplier: (id: string) => void;
  cancelPurchaseOrder: (id: string) => void;
  closePurchaseOrder: (id: string) => void;

  updateDiscrepancy: (
    id: string,
    resolutionStatus: DiscrepancyResolutionStatus,
    coordinationNotes: string
  ) => void;

  createReturn: (
    input: Omit<PurchaseReturn, "id" | "returnNumber" | "requestedDate" | "requestedBy">,
    submitImmediately?: boolean
  ) => { ok: boolean; error?: string };
  submitReturn: (id: string) => void;
  markReturnDispatched: (id: string) => void;

  recordSimulatedPayment: (paymentId: string, additionalPaidCents: number, referenceNote: string) => void;
}

const ProcurementContext = createContext<ProcurementContextValue | null>(null);

export function ProcurementProvider({ children }: { children: React.ReactNode }) {
  const { playSound } = useDashboardSound();
  const [suppliers, setSuppliers] = useState<Supplier[]>(INITIAL_SUPPLIERS);
  const [requisitions, setRequisitions] = useState<PurchaseRequisition[]>(INITIAL_REQUISITIONS);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(INITIAL_PURCHASE_ORDERS);
  const [grns] = useState<ProcurementGrnSummary[]>(INITIAL_PROCUREMENT_GRNS);
  const [discrepancies, setDiscrepancies] = useState<ReceivingDiscrepancy[]>(
    INITIAL_RECEIVING_DISCREPANCIES
  );
  const [returns, setReturns] = useState<PurchaseReturn[]>(INITIAL_PURCHASE_RETURNS);
  const [payments, setPayments] = useState<SupplierPayment[]>(INITIAL_SUPPLIER_PAYMENTS);
  const [toast, setToast] = useState<ProcurementToast | null>(null);

  const dismissToast = useCallback(() => setToast(null), []);

  const notify = useCallback(
    (message: string, tone: ProcurementToast["tone"] = "success") => {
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

  const getSupplier = useCallback(
    (supplierId: string) => suppliers.find((s) => s.id === supplierId),
    [suppliers]
  );

  const getSupplierName = useCallback(
    (supplierId: string) => suppliers.find((s) => s.id === supplierId)?.name ?? "Unknown Supplier",
    [suppliers]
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

  const addSupplier = useCallback(
    (input: Omit<Supplier, "id" | "code" | "createdAt">) => {
      const nextNum = 101 + suppliers.length;
      const created: Supplier = {
        ...input,
        id: `sup-${Date.now()}`,
        code: `SUP-${nextNum}`,
        createdAt: "2026-12-25",
      };
      setSuppliers((prev) => [created, ...prev]);
      notify(`Supplier "${created.name}" added to local demo directory.`);
    },
    [suppliers.length, notify]
  );

  const updateSupplier = useCallback(
    (id: string, patch: Partial<Supplier>) => {
      setSuppliers((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
      notify("Supplier profile updated in local state.");
    },
    [notify]
  );

  const setSupplierStatus = useCallback(
    (id: string, status: Supplier["status"]) => {
      setSuppliers((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
      notify(`Supplier status changed to ${status} (demo state).`, "info");
    },
    [notify]
  );

  const createRequisition = useCallback(
    (
      input: Omit<
        PurchaseRequisition,
        | "id"
        | "requisitionNumber"
        | "createdAt"
        | "updatedAt"
        | "approverName"
        | "approvedAt"
        | "linkedPoId"
      >,
      submitImmediately = false
    ) => {
      const seq = 419 + requisitions.length;
      const created: PurchaseRequisition = {
        ...input,
        id: `req-${Date.now()}`,
        requisitionNumber: `PR-2026-${seq}`,
        status: submitImmediately ? "Pending Approval" : "Draft",
        approverName: submitImmediately ? "Jordan Hayes" : null,
        approvedAt: null,
        linkedPoId: null,
        createdAt: "2026-12-25",
        updatedAt: "2026-12-25",
      };
      setRequisitions((prev) => [created, ...prev]);
      notify(
        submitImmediately
          ? `Requisition ${created.requisitionNumber} submitted for approval.`
          : `Draft requisition ${created.requisitionNumber} saved.`
      );
    },
    [requisitions.length, notify]
  );

  const updateRequisition = useCallback(
    (id: string, patch: Partial<PurchaseRequisition>) => {
      setRequisitions((prev) =>
        prev.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: "2026-12-25" } : r))
      );
      notify("Requisition updated in local state.");
    },
    [notify]
  );

  const submitRequisition = useCallback(
    (id: string) => {
      setRequisitions((prev) =>
        prev.map((r) =>
          r.id === id && r.status === "Draft"
            ? {
                ...r,
                status: "Pending Approval",
                approverName: "Jordan Hayes",
                updatedAt: "2026-12-25",
              }
            : r
        )
      );
      notify("Requisition submitted to Organization Owner for approval.", "info");
    },
    [notify]
  );

  const cancelRequisition = useCallback(
    (id: string) => {
      setRequisitions((prev) =>
        prev.map((r) =>
          r.id === id ? { ...r, status: "Cancelled", updatedAt: "2026-12-25" } : r
        )
      );
      notify("Requisition cancelled in local state.", "warning");
    },
    [notify]
  );

  const createPurchaseOrder = useCallback(
    (
      input: Omit<PurchaseOrder, "id" | "poNumber" | "createdBy" | "approvedBy">,
      submitForApproval = false
    ) => {
      const seq = 893 + purchaseOrders.length;
      const created: PurchaseOrder = {
        ...input,
        id: `po-${Date.now()}`,
        poNumber: `PO-2026-${seq}`,
        status: submitForApproval ? "Pending Approval" : "Draft",
        createdBy: "Nadia Patel",
        approvedBy: null,
      };
      setPurchaseOrders((prev) => [created, ...prev]);
      if (input.requisitionId) {
        setRequisitions((prev) =>
          prev.map((r) =>
            r.id === input.requisitionId
              ? { ...r, status: "Converted to PO", linkedPoId: created.id, updatedAt: "2026-12-25" }
              : r
          )
        );
      }
      notify(
        submitForApproval
          ? `Purchase Order ${created.poNumber} submitted for approval.`
          : `Draft Purchase Order ${created.poNumber} created.`
      );
    },
    [purchaseOrders.length, notify]
  );

  const updatePurchaseOrder = useCallback(
    (id: string, patch: Partial<PurchaseOrder>) => {
      setPurchaseOrders((prev) => prev.map((po) => (po.id === id ? { ...po, ...patch } : po)));
      notify("Purchase Order updated in local state.");
    },
    [notify]
  );

  const submitPoForApproval = useCallback(
    (id: string) => {
      setPurchaseOrders((prev) =>
        prev.map((po) =>
          po.id === id && po.status === "Draft" ? { ...po, status: "Pending Approval" } : po
        )
      );
      notify("Purchase Order submitted for approval.", "info");
    },
    [notify]
  );

  const sendPoToSupplier = useCallback(
    (id: string) => {
      setPurchaseOrders((prev) =>
        prev.map((po) =>
          po.id === id && po.status === "Approved"
            ? { ...po, status: "Sent to Supplier" }
            : po
        )
      );
      notify("Approved PO marked as Sent to Supplier (demo state).");
    },
    [notify]
  );

  const cancelPurchaseOrder = useCallback(
    (id: string) => {
      setPurchaseOrders((prev) =>
        prev.map((po) => (po.id === id ? { ...po, status: "Cancelled" } : po))
      );
      notify("Purchase Order cancelled in local state.", "warning");
    },
    [notify]
  );

  const closePurchaseOrder = useCallback(
    (id: string) => {
      setPurchaseOrders((prev) =>
        prev.map((po) => (po.id === id ? { ...po, status: "Closed" } : po))
      );
      notify("Purchase Order closed.", "info");
    },
    [notify]
  );

  const updateDiscrepancy = useCallback(
    (
      id: string,
      resolutionStatus: DiscrepancyResolutionStatus,
      coordinationNotes: string
    ) => {
      setDiscrepancies((prev) =>
        prev.map((d) =>
          d.id === id ? { ...d, resolutionStatus, coordinationNotes } : d
        )
      );
      notify("Discrepancy coordination note updated.");
    },
    [notify]
  );

  const createReturn = useCallback(
    (
      input: Omit<PurchaseReturn, "id" | "returnNumber" | "requestedDate" | "requestedBy">,
      submitImmediately = false
    ): { ok: boolean; error?: string } => {
      for (const item of input.items) {
        const maxReturnable = computeReturnableQtyForPoItem(
          input.poId,
          item.productId,
          purchaseOrders,
          returns
        );
        if (item.returnQty <= 0) {
          playSound("error");
          return { ok: false, error: "Return quantity must be greater than zero." };
        }
        if (item.returnQty > maxReturnable) {
          playSound("error");
          return {
            ok: false,
            error: `Return quantity (${item.returnQty}) exceeds available received units (${maxReturnable}) for this PO line.`,
          };
        }
      }

      const seq = 115 + returns.length;
      const created: PurchaseReturn = {
        ...input,
        id: `ret-${Date.now()}`,
        returnNumber: `PR-RET-2026-${seq}`,
        status: submitImmediately ? "Submitted" : "Draft",
        requestedDate: "2026-12-25",
        requestedBy: "Nadia Patel",
      };
      setReturns((prev) => [created, ...prev]);
      notify(
        submitImmediately
          ? `Return request ${created.returnNumber} submitted.`
          : `Draft return request ${created.returnNumber} saved.`
      );
      return { ok: true };
    },
    [purchaseOrders, returns, notify, playSound]
  );

  const submitReturn = useCallback(
    (id: string) => {
      setReturns((prev) =>
        prev.map((r) => (r.id === id && r.status === "Draft" ? { ...r, status: "Submitted" } : r))
      );
      notify("Return request submitted.", "info");
    },
    [notify]
  );

  const markReturnDispatched = useCallback(
    (id: string) => {
      setReturns((prev) =>
        prev.map((r) =>
          r.id === id && r.status === "Approved" ? { ...r, status: "Dispatched" } : r
        )
      );
      notify("Return marked as Dispatched to Supplier.");
    },
    [notify]
  );

  const recordSimulatedPayment = useCallback(
    (paymentId: string, additionalPaidCents: number, referenceNote: string) => {
      setPayments((prev) =>
        prev.map((p) => {
          if (p.id !== paymentId) return p;
          const nextPaid = Math.min(p.amountCents, p.paidCents + Math.max(0, additionalPaidCents));
          const status = nextPaid >= p.amountCents ? "Paid" : nextPaid > 0 ? "Partial" : p.status;
          return {
            ...p,
            paidCents: nextPaid,
            status,
            referenceNote: referenceNote || p.referenceNote,
          };
        })
      );
      notify("Simulated payment recorded in local prototype state.");
    },
    [notify]
  );

  const value = useMemo<ProcurementContextValue>(
    () => ({
      suppliers,
      requisitions,
      purchaseOrders,
      grns,
      discrepancies,
      returns,
      payments,
      products: INITIAL_INVENTORY_PRODUCTS,
      warehouses: INVENTORY_WAREHOUSES,
      toast,
      dismissToast,
      notify,
      getSupplier,
      getSupplierName,
      getWarehouseName,
      getProductName,
      getProductSku,
      addSupplier,
      updateSupplier,
      setSupplierStatus,
      createRequisition,
      updateRequisition,
      submitRequisition,
      cancelRequisition,
      createPurchaseOrder,
      updatePurchaseOrder,
      submitPoForApproval,
      sendPoToSupplier,
      cancelPurchaseOrder,
      closePurchaseOrder,
      updateDiscrepancy,
      createReturn,
      submitReturn,
      markReturnDispatched,
      recordSimulatedPayment,
    }),
    [
      suppliers,
      requisitions,
      purchaseOrders,
      grns,
      discrepancies,
      returns,
      payments,
      toast,
      dismissToast,
      notify,
      getSupplier,
      getSupplierName,
      getWarehouseName,
      getProductName,
      getProductSku,
      addSupplier,
      updateSupplier,
      setSupplierStatus,
      createRequisition,
      updateRequisition,
      submitRequisition,
      cancelRequisition,
      createPurchaseOrder,
      updatePurchaseOrder,
      submitPoForApproval,
      sendPoToSupplier,
      cancelPurchaseOrder,
      closePurchaseOrder,
      updateDiscrepancy,
      createReturn,
      submitReturn,
      markReturnDispatched,
      recordSimulatedPayment,
    ]
  );

  return <ProcurementContext.Provider value={value}>{children}</ProcurementContext.Provider>;
}

export function useProcurement() {
  const ctx = useContext(ProcurementContext);
  if (!ctx) {
    throw new Error("useProcurement must be used within ProcurementProvider");
  }
  return ctx;
}
