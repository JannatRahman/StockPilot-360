"use client";

import React, { createContext, useContext, useState } from "react";
import { INITIAL_STOCK_ADJUSTMENTS } from "@/data/inventory-manager/adjustments";
import { INITIAL_INVENTORY_CATEGORIES } from "@/data/inventory-manager/categories";
import { INITIAL_INVENTORY_PRODUCTS } from "@/data/inventory-manager/products";
import { INITIAL_STOCK_BALANCES } from "@/data/inventory-manager/stock-balances";
import { INITIAL_STOCK_BATCHES } from "@/data/inventory-manager/stock-batches";
import { INITIAL_STOCK_MOVEMENTS } from "@/data/inventory-manager/stock-movements";
import { INVENTORY_WAREHOUSES } from "@/data/inventory-manager/warehouses";
import {
  INVENTORY_REFERENCE_DATE,
  calculateAdjustmentDifference,
} from "@/lib/inventory-manager/calculations";
import type {
  AdjustmentStatus,
  CostingMethod,
  InventoryWarehouse,
  Product,
  ProductCategory,
  StockAdjustmentRequest,
  StockBalance,
  StockBatch,
  StockMovement,
} from "@/types/inventory-manager";

interface InventoryContextValue {
  warehouses: InventoryWarehouse[];
  categories: ProductCategory[];
  products: Product[];
  balances: StockBalance[];
  movements: StockMovement[];
  batches: StockBatch[];
  adjustments: StockAdjustmentRequest[];
  costingMethod: CostingMethod;
  setCostingMethod: (method: CostingMethod) => void;
  addProduct: (
    product: Omit<Product, "id" | "createdAt" | "updatedAt">
  ) => Product;
  updateProduct: (
    productId: string,
    updates: Partial<Omit<Product, "id" | "createdAt">>
  ) => void;
  archiveProduct: (productId: string) => void;
  importProducts: (
    items: Omit<Product, "id" | "createdAt" | "updatedAt">[]
  ) => number;
  addCategory: (category: Omit<ProductCategory, "id" | "createdAt">) => void;
  updateCategory: (
    categoryId: string,
    updates: Partial<Omit<ProductCategory, "id" | "createdAt">>
  ) => void;
  archiveCategory: (categoryId: string) => void;
  createAdjustmentRequest: (input: {
    productId: string;
    warehouseId: string;
    physicalQty: number;
    reason: StockAdjustmentRequest["reason"];
    notes: string;
  }) => StockAdjustmentRequest;
  simulateAdjustmentStatus: (
    adjustmentId: string,
    status: AdjustmentStatus
  ) => void;
}

const InventoryContext = createContext<InventoryContextValue | null>(null);

export function InventoryProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [categories, setCategories] = useState<ProductCategory[]>(
    INITIAL_INVENTORY_CATEGORIES
  );
  const [products, setProducts] = useState<Product[]>(
    INITIAL_INVENTORY_PRODUCTS
  );
  const [balances] = useState<StockBalance[]>(INITIAL_STOCK_BALANCES);
  const [movements] = useState<StockMovement[]>(INITIAL_STOCK_MOVEMENTS);
  const [batches] = useState<StockBatch[]>(INITIAL_STOCK_BATCHES);
  const [adjustments, setAdjustments] = useState<StockAdjustmentRequest[]>(
    INITIAL_STOCK_ADJUSTMENTS
  );
  const [costingMethod, setCostingMethod] = useState<CostingMethod>(
    "Weighted Average Cost (WAC)"
  );

  const addProduct = (
    data: Omit<Product, "id" | "createdAt" | "updatedAt">
  ): Product => {
    const newProd: Product = {
      ...data,
      id: `prod-${Date.now()}`,
      createdAt: INVENTORY_REFERENCE_DATE,
      updatedAt: INVENTORY_REFERENCE_DATE,
    };
    setProducts((prev) => [newProd, ...prev]);
    return newProd;
  };

  const updateProduct = (
    productId: string,
    updates: Partial<Omit<Product, "id" | "createdAt">>
  ) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? { ...p, ...updates, updatedAt: INVENTORY_REFERENCE_DATE }
          : p
      )
    );
  };

  const archiveProduct = (productId: string) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? { ...p, status: "Archived", updatedAt: INVENTORY_REFERENCE_DATE }
          : p
      )
    );
  };

  const importProducts = (
    items: Omit<Product, "id" | "createdAt" | "updatedAt">[]
  ): number => {
    const now = Date.now();
    const created: Product[] = items.map((item, idx) => ({
      ...item,
      id: `prod-imp-${now}-${idx}`,
      createdAt: INVENTORY_REFERENCE_DATE,
      updatedAt: INVENTORY_REFERENCE_DATE,
    }));
    setProducts((prev) => [...created, ...prev]);
    return created.length;
  };

  const addCategory = (data: Omit<ProductCategory, "id" | "createdAt">) => {
    const newCat: ProductCategory = {
      ...data,
      id: `cat-${Date.now()}`,
      createdAt: INVENTORY_REFERENCE_DATE,
    };
    setCategories((prev) => [newCat, ...prev]);
  };

  const updateCategory = (
    categoryId: string,
    updates: Partial<Omit<ProductCategory, "id" | "createdAt">>
  ) => {
    setCategories((prev) =>
      prev.map((c) => (c.id === categoryId ? { ...c, ...updates } : c))
    );
  };

  const archiveCategory = (categoryId: string) => {
    setCategories((prev) =>
      prev.map((c) => (c.id === categoryId ? { ...c, status: "Archived" } : c))
    );
  };

  const createAdjustmentRequest = (input: {
    productId: string;
    warehouseId: string;
    physicalQty: number;
    reason: StockAdjustmentRequest["reason"];
    notes: string;
  }): StockAdjustmentRequest => {
    const existingBalance = balances.find(
      (b) =>
        b.productId === input.productId && b.warehouseId === input.warehouseId
    );
    const systemQty = existingBalance?.onHandQty ?? 0;
    const difference = calculateAdjustmentDifference(
      input.physicalQty,
      systemQty
    );

    const nextNum = 1011 + adjustments.length - INITIAL_STOCK_ADJUSTMENTS.length;
    const req: StockAdjustmentRequest = {
      id: `ADJ-${nextNum}`,
      productId: input.productId,
      warehouseId: input.warehouseId,
      systemQty,
      physicalQty: input.physicalQty,
      difference,
      reason: input.reason,
      notes: input.notes.trim(),
      requestedBy: "Sophia Patel",
      requestedDate: INVENTORY_REFERENCE_DATE,
      status: "Pending",
    };
    setAdjustments((prev) => [req, ...prev]);
    return req;
  };

  const simulateAdjustmentStatus = (
    adjustmentId: string,
    status: AdjustmentStatus
  ) => {
    setAdjustments((prev) =>
      prev.map((a) =>
        a.id === adjustmentId
          ? {
              ...a,
              status,
              reviewedBy: "Demo Reviewer",
              reviewedDate: INVENTORY_REFERENCE_DATE,
            }
          : a
      )
    );
  };

  return (
    <InventoryContext.Provider
      value={{
        warehouses: INVENTORY_WAREHOUSES,
        categories,
        products,
        balances,
        movements,
        batches,
        adjustments,
        costingMethod,
        setCostingMethod,
        addProduct,
        updateProduct,
        archiveProduct,
        importProducts,
        addCategory,
        updateCategory,
        archiveCategory,
        createAdjustmentRequest,
        simulateAdjustmentStatus,
      }}
    >
      {children}
    </InventoryContext.Provider>
  );
}

export function useInventory(): InventoryContextValue {
  const ctx = useContext(InventoryContext);
  if (!ctx) {
    throw new Error("useInventory must be used within an InventoryProvider");
  }
  return ctx;
}
