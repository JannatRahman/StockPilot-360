"use client";

import React, { createContext, useContext, useState } from "react";
import { INITIAL_INVENTORY_CATEGORIES } from "@/data/inventory-manager/categories";
import { INITIAL_INVENTORY_PRODUCTS } from "@/data/inventory-manager/products";
import { INITIAL_STOCK_BALANCES } from "@/data/inventory-manager/stock-balances";
import { INITIAL_STOCK_BATCHES } from "@/data/inventory-manager/stock-batches";
import { INITIAL_STOCK_MOVEMENTS } from "@/data/inventory-manager/stock-movements";
import {
  ASSIGNED_WAREHOUSES,
  INITIAL_DISCREPANCIES,
  INITIAL_FULFILLMENT_ORDERS,
  INITIAL_GRNS,
  INITIAL_PENDING_POS,
  INITIAL_STOCK_COUNTS,
  INITIAL_TRANSFERS,
  INITIAL_WAREHOUSE_ACTIVITIES,
  STORAGE_LOCATIONS,
} from "@/data/warehouse-manager/workspace";
import { WAREHOUSE_REFERENCE_DATE } from "@/lib/warehouse-manager/calculations";
import type {
  Product,
  ProductCategory,
  StockBalance,
  StockBatch,
  StockMovement,
} from "@/types/inventory-manager";
import type {
  AssignedWarehouse,
  DiscrepancyStatus,
  FulfillmentOrder,
  GoodsReceivedNote,
  PendingPurchaseOrder,
  StockCountItem,
  StockCountSession,
  StockCountType,
  StorageLocation,
  WarehouseActivityLog,
  WarehouseDiscrepancy,
  WarehouseTransfer,
} from "@/types/warehouse-manager";

interface WarehouseContextValue {
  warehouses: AssignedWarehouse[];
  locations: StorageLocation[];
  products: Product[];
  categories: ProductCategory[];
  balances: StockBalance[];
  movements: StockMovement[];
  batches: StockBatch[];
  pendingPOs: PendingPurchaseOrder[];
  grns: GoodsReceivedNote[];
  transfers: WarehouseTransfer[];
  fulfillments: FulfillmentOrder[];
  stockCounts: StockCountSession[];
  discrepancies: WarehouseDiscrepancy[];
  activities: WarehouseActivityLog[];
  recordReceiving: (input: {
    poId: string;
    itemId: string;
    physicallyReceived: number;
    accepted: number;
    damaged: number;
    rejected: number;
    locationCode: string;
    batchNumber?: string;
    expiryDate?: string;
    notes: string;
  }) => GoodsReceivedNote | null;
  dispatchTransfer: (
    transferId: string,
    dispatchedQty: number,
    notes: string
  ) => void;
  receiveTransfer: (
    transferId: string,
    acceptedQty: number,
    damagedQty: number,
    missingQty: number,
    notes: string
  ) => void;
  recordPicking: (
    orderId: string,
    pickedQty: number,
    notes: string
  ) => void;
  recordPacking: (
    orderId: string,
    packedQty: number,
    notes: string
  ) => void;
  recordDispatch: (
    orderId: string,
    dispatchedQty: number,
    carrier: string,
    trackingRef: string,
    notes: string
  ) => void;
  startStockCount: (input: {
    warehouseId: string;
    locationCode: string;
    countType: StockCountType;
    scheduledDate: string;
    notes: string;
  }) => StockCountSession;
  updateCountItems: (
    countId: string,
    items: StockCountItem[],
    submit: boolean
  ) => void;
  updateDiscrepancy: (
    discrepancyId: string,
    status: DiscrepancyStatus,
    investigationNotes: string,
    proposedResolution: string
  ) => void;
}

const WarehouseContext = createContext<WarehouseContextValue | null>(null);

export function WarehouseProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [balances, setBalances] = useState<StockBalance[]>(
    INITIAL_STOCK_BALANCES
  );
  const [movements] = useState<StockMovement[]>(INITIAL_STOCK_MOVEMENTS);
  const [batches] = useState<StockBatch[]>(INITIAL_STOCK_BATCHES);
  const [pendingPOs, setPendingPOs] =
    useState<PendingPurchaseOrder[]>(INITIAL_PENDING_POS);
  const [grns, setGrns] = useState<GoodsReceivedNote[]>(INITIAL_GRNS);
  const [transfers, setTransfers] =
    useState<WarehouseTransfer[]>(INITIAL_TRANSFERS);
  const [fulfillments, setFulfillments] = useState<FulfillmentOrder[]>(
    INITIAL_FULFILLMENT_ORDERS
  );
  const [stockCounts, setStockCounts] =
    useState<StockCountSession[]>(INITIAL_STOCK_COUNTS);
  const [discrepancies, setDiscrepancies] = useState<WarehouseDiscrepancy[]>(
    INITIAL_DISCREPANCIES
  );
  const [activities, setActivities] = useState<WarehouseActivityLog[]>(
    INITIAL_WAREHOUSE_ACTIVITIES
  );

  const appendActivity = (
    activity: string,
    relatedRecord: string,
    warehouseId: string
  ) => {
    setActivities((prev) => [
      {
        id: `wact-${Date.now()}`,
        activity,
        relatedRecord,
        warehouseId,
        performedBy: "Devon Brooks",
        timestamp: `${WAREHOUSE_REFERENCE_DATE} 12:00`,
      },
      ...prev,
    ]);
  };

  const adjustBalance = (
    productId: string,
    warehouseId: string,
    deltaOnHand: number,
    deltaDamaged = 0
  ) => {
    setBalances((prev) => {
      const idx = prev.findIndex(
        (b) => b.productId === productId && b.warehouseId === warehouseId
      );
      if (idx === -1) {
        return [
          ...prev,
          {
            id: `sb-${Date.now()}`,
            productId,
            warehouseId,
            onHandQty: Math.max(0, deltaOnHand + deltaDamaged),
            reservedQty: 0,
            damagedQty: Math.max(0, deltaDamaged),
            quarantinedQty: 0,
            expiredQty: 0,
            inTransitQty: 0,
            lastStockedAt: WAREHOUSE_REFERENCE_DATE,
          },
        ];
      }
      return prev.map((b, i) =>
        i === idx
          ? {
              ...b,
              onHandQty: Math.max(0, b.onHandQty + deltaOnHand + deltaDamaged),
              damagedQty: Math.max(0, b.damagedQty + deltaDamaged),
              lastStockedAt: WAREHOUSE_REFERENCE_DATE,
            }
          : b
      );
    });
  };

  const recordReceiving: WarehouseContextValue["recordReceiving"] = (input) => {
    const po = pendingPOs.find((p) => p.id === input.poId);
    const item = po?.items.find((i) => i.id === input.itemId);
    if (!po || !item) return null;

    const nextAccepted = item.previouslyAcceptedQty + input.accepted;
    const isComplete = nextAccepted >= item.orderedQty;

    setPendingPOs((prev) =>
      prev.map((p) =>
        p.id === po.id
          ? {
              ...p,
              status: isComplete ? "Received" : "Partially Received",
              items: p.items.map((it) =>
                it.id === item.id
                  ? { ...it, previouslyAcceptedQty: nextAccepted }
                  : it
              ),
            }
          : p
      )
    );

    // Only accepted quantities enter eligible available stock; damaged are tracked separately
    adjustBalance(item.productId, po.warehouseId, input.accepted, input.damaged);

    const grnNumber = `GRN-2026-${909 + grns.length}`;
    const newGrn: GoodsReceivedNote = {
      id: `grn-${Date.now()}`,
      grnNumber,
      poNumber: po.poNumber,
      supplier: po.supplier,
      warehouseId: po.warehouseId,
      receivedDate: WAREHOUSE_REFERENCE_DATE,
      physicallyReceivedQty: input.physicallyReceived,
      acceptedQty: input.accepted,
      damagedQty: input.damaged,
      rejectedQty: input.rejected,
      locationCode: input.locationCode,
      batchNumber: input.batchNumber?.trim() || undefined,
      expiryDate: input.expiryDate || undefined,
      notes: input.notes.trim(),
      recordedBy: "Devon Brooks",
      status: isComplete ? "Completed" : "Partial",
    };
    setGrns((prev) => [newGrn, ...prev]);

    if (input.damaged > 0 || input.rejected > 0) {
      setDiscrepancies((prev) => [
        {
          id: `DSC-${205 + prev.length}`,
          type: "Receiving",
          warehouseId: po.warehouseId,
          relatedRecord: grnNumber,
          productId: item.productId,
          expectedQty: input.physicallyReceived,
          actualQty: input.accepted,
          difference: input.accepted - input.physicallyReceived,
          reason: `${input.damaged} damaged, ${input.rejected} rejected during receiving`,
          reportedBy: "Devon Brooks",
          reportedDate: WAREHOUSE_REFERENCE_DATE,
          status: "Open",
          severity: input.damaged + input.rejected >= 5 ? "Critical" : "Normal",
          investigationNotes: input.notes.trim() || "Recorded at receiving dock.",
          proposedResolution: "Notify supplier for credit or replacement.",
        },
        ...prev,
      ]);
    }

    appendActivity(
      `Created ${grnNumber} for ${po.poNumber} (${input.accepted} accepted)`,
      grnNumber,
      po.warehouseId
    );
    return newGrn;
  };

  const dispatchTransfer: WarehouseContextValue["dispatchTransfer"] = (
    transferId,
    dispatchedQty,
    notes
  ) => {
    const trf = transfers.find((t) => t.id === transferId);
    if (!trf) return;

    const ref = `DSP-${trf.id}`;
    setTransfers((prev) =>
      prev.map((t) =>
        t.id === transferId
          ? {
              ...t,
              dispatchedQty,
              dispatchDate: WAREHOUSE_REFERENCE_DATE,
              dispatchRef: ref,
              status: "In Transit",
              notes: notes.trim() || t.notes,
            }
          : t
      )
    );
    adjustBalance(trf.productId, trf.sourceWarehouseId, -dispatchedQty, 0);
    appendActivity(
      `Dispatched ${trf.id} (${dispatchedQty} units)`,
      ref,
      trf.sourceWarehouseId
    );
  };

  const receiveTransfer: WarehouseContextValue["receiveTransfer"] = (
    transferId,
    acceptedQty,
    damagedQty,
    missingQty,
    notes
  ) => {
    const trf = transfers.find((t) => t.id === transferId);
    if (!trf) return;

    const totalAcc = trf.receivedAcceptedQty + acceptedQty;
    const totalDmg = trf.receivedDamagedQty + damagedQty;
    const totalMiss = trf.missingQty + missingQty;
    const hasDiscrepancy = totalDmg > 0 || totalMiss > 0;
    const remaining = Math.max(
      0,
      trf.dispatchedQty - totalAcc - totalDmg - totalMiss
    );

    const nextStatus =
      remaining > 0
        ? "Partially Received"
        : hasDiscrepancy
        ? "Discrepancy"
        : "Completed";

    setTransfers((prev) =>
      prev.map((t) =>
        t.id === transferId
          ? {
              ...t,
              receivedAcceptedQty: totalAcc,
              receivedDamagedQty: totalDmg,
              missingQty: totalMiss,
              receivingDate: WAREHOUSE_REFERENCE_DATE,
              status: nextStatus,
              notes: notes.trim() || t.notes,
            }
          : t
      )
    );

    adjustBalance(trf.productId, trf.destinationWarehouseId, acceptedQty, damagedQty);

    if (damagedQty > 0 || missingQty > 0) {
      setDiscrepancies((prev) => [
        {
          id: `DSC-${205 + prev.length}`,
          type: "Transfer",
          warehouseId: trf.destinationWarehouseId,
          relatedRecord: trf.id,
          productId: trf.productId,
          expectedQty: acceptedQty + damagedQty + missingQty,
          actualQty: acceptedQty,
          difference: -(damagedQty + missingQty),
          reason: `${damagedQty} damaged, ${missingQty} missing in transfer receipt`,
          reportedBy: "Devon Brooks",
          reportedDate: WAREHOUSE_REFERENCE_DATE,
          status: "Open",
          severity: missingQty > 0 ? "Critical" : "Normal",
          investigationNotes: notes.trim() || "Transfer receipt variance logged.",
          proposedResolution: "Investigate transit manifest.",
        },
        ...prev,
      ]);
    }

    appendActivity(
      `Received transfer ${trf.id} (${acceptedQty} accepted)`,
      trf.id,
      trf.destinationWarehouseId
    );
  };

  const recordPicking: WarehouseContextValue["recordPicking"] = (
    orderId,
    pickedQty,
    notes
  ) => {
    const order = fulfillments.find((o) => o.id === orderId);
    if (!order) return;

    const nextStatus =
      pickedQty >= order.requiredQty ? "Picked" : "Picking";
    setFulfillments((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              pickedQty,
              status: nextStatus,
              notes: notes.trim() || o.notes,
            }
          : o
      )
    );
    appendActivity(
      `Picked ${pickedQty}/${order.requiredQty} units for ${order.orderNumber}`,
      order.orderNumber,
      order.warehouseId
    );
  };

  const recordPacking: WarehouseContextValue["recordPacking"] = (
    orderId,
    packedQty,
    notes
  ) => {
    const order = fulfillments.find((o) => o.id === orderId);
    if (!order) return;

    const nextStatus =
      packedQty >= order.pickedQty ? "Ready for Dispatch" : "Packing";
    setFulfillments((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              packedQty,
              status: nextStatus,
              notes: notes.trim() || o.notes,
            }
          : o
      )
    );
    appendActivity(
      `Packed ${packedQty} units for ${order.orderNumber}`,
      order.orderNumber,
      order.warehouseId
    );
  };

  const recordDispatch: WarehouseContextValue["recordDispatch"] = (
    orderId,
    dispatchedQty,
    carrier,
    trackingRef,
    notes
  ) => {
    const order = fulfillments.find((o) => o.id === orderId);
    if (!order) return;

    const totalDispatched = order.dispatchedQty + dispatchedQty;
    const nextStatus =
      totalDispatched >= order.requiredQty
        ? "Dispatched"
        : "Partially Dispatched";

    setFulfillments((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              dispatchedQty: totalDispatched,
              carrier: carrier.trim() || o.carrier,
              trackingRef: trackingRef.trim() || o.trackingRef,
              dispatchDate: WAREHOUSE_REFERENCE_DATE,
              status: nextStatus,
              notes: notes.trim() || o.notes,
            }
          : o
      )
    );

    adjustBalance(order.productId, order.warehouseId, -dispatchedQty, 0);
    appendActivity(
      `Dispatched ${dispatchedQty} units for ${order.orderNumber}`,
      order.orderNumber,
      order.warehouseId
    );
  };

  const startStockCount: WarehouseContextValue["startStockCount"] = (input) => {
    const whBalances = balances.filter(
      (b) => b.warehouseId === input.warehouseId
    );
    const items: StockCountItem[] = whBalances.slice(0, 4).map((b) => ({
      productId: b.productId,
      locationCode: input.locationCode || "MAIN-BIN",
      systemQty: b.onHandQty,
      physicalQty: null,
      notes: "",
    }));

    const session: StockCountSession = {
      id: `CNT-${505 + stockCounts.length}`,
      warehouseId: input.warehouseId,
      locationCode: input.locationCode,
      countType: input.countType,
      scheduledDate: input.scheduledDate,
      assignedTo: "Devon Brooks",
      status: "In Progress",
      items,
      notes: input.notes.trim(),
    };
    setStockCounts((prev) => [session, ...prev]);
    appendActivity(
      `Started ${session.countType} ${session.id}`,
      session.id,
      session.warehouseId
    );
    return session;
  };

  const updateCountItems: WarehouseContextValue["updateCountItems"] = (
    countId,
    items,
    submit
  ) => {
    const session = stockCounts.find((c) => c.id === countId);
    if (!session) return;

    setStockCounts((prev) =>
      prev.map((c) =>
        c.id === countId
          ? {
              ...c,
              items,
              status: submit ? "Submitted" : "In Progress",
            }
          : c
      )
    );

    if (submit) {
      for (const item of items) {
        if (item.physicalQty !== null && item.physicalQty !== item.systemQty) {
          setDiscrepancies((prev) => [
            {
              id: `DSC-${205 + prev.length}`,
              type: "Stock Count",
              warehouseId: session.warehouseId,
              relatedRecord: session.id,
              productId: item.productId,
              expectedQty: item.systemQty,
              actualQty: item.physicalQty ?? item.systemQty,
              difference: (item.physicalQty ?? item.systemQty) - item.systemQty,
              reason: "Physical count variance",
              reportedBy: "Devon Brooks",
              reportedDate: WAREHOUSE_REFERENCE_DATE,
              status: "Pending Review",
              severity: "Normal",
              investigationNotes: item.notes || "Logged from stock count submission.",
              proposedResolution: "Pending Inventory Manager adjustment review.",
            },
            ...prev,
          ]);
        }
      }
      appendActivity(
        `Submitted stock count ${session.id} for review`,
        session.id,
        session.warehouseId
      );
    }
  };

  const updateDiscrepancy: WarehouseContextValue["updateDiscrepancy"] = (
    discrepancyId,
    status,
    investigationNotes,
    proposedResolution
  ) => {
    setDiscrepancies((prev) =>
      prev.map((d) =>
        d.id === discrepancyId
          ? { ...d, status, investigationNotes, proposedResolution }
          : d
      )
    );
  };

  return (
    <WarehouseContext.Provider
      value={{
        warehouses: ASSIGNED_WAREHOUSES,
        locations: STORAGE_LOCATIONS,
        products: INITIAL_INVENTORY_PRODUCTS,
        categories: INITIAL_INVENTORY_CATEGORIES,
        balances,
        movements,
        batches,
        pendingPOs,
        grns,
        transfers,
        fulfillments,
        stockCounts,
        discrepancies,
        activities,
        recordReceiving,
        dispatchTransfer,
        receiveTransfer,
        recordPicking,
        recordPacking,
        recordDispatch,
        startStockCount,
        updateCountItems,
        updateDiscrepancy,
      }}
    >
      {children}
    </WarehouseContext.Provider>
  );
}

export function useWarehouse(): WarehouseContextValue {
  const ctx = useContext(WarehouseContext);
  if (!ctx) {
    throw new Error("useWarehouse must be used within a WarehouseProvider");
  }
  return ctx;
}
