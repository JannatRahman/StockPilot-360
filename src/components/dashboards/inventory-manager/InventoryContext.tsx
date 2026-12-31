"use client";

import React, { createContext, startTransition, useContext, useEffect, useState } from "react";
import { INITIAL_STOCK_ADJUSTMENTS } from "@/data/inventory-manager/adjustments";
import { INITIAL_INVENTORY_CATEGORIES } from "@/data/inventory-manager/categories";
import { INITIAL_INVENTORY_PRODUCTS } from "@/data/inventory-manager/products";
import { INITIAL_STOCK_BALANCES } from "@/data/inventory-manager/stock-balances";
import { INITIAL_STOCK_BATCHES } from "@/data/inventory-manager/stock-batches";
import { INITIAL_STOCK_MOVEMENTS } from "@/data/inventory-manager/stock-movements";
import { INVENTORY_WAREHOUSES } from "@/data/inventory-manager/warehouses";
import {
  archiveCatalogProduct,
  createCatalogCategory,
  createCatalogProduct,
  deleteCatalogCategory,
  listCatalogCategories,
  listCatalogProducts,
  updateCatalogCategory,
  updateCatalogProduct,
  type CatalogCategory,
  type CatalogProduct,
} from "@/lib/inventory-catalog-api";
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
  catalogCategories: ProductCategory[];
  catalogProducts: CatalogProduct[];
  catalogLoading: boolean;
  catalogError: string | null;
  balances: StockBalance[];
  movements: StockMovement[];
  batches: StockBatch[];
  adjustments: StockAdjustmentRequest[];
  costingMethod: CostingMethod;
  setCostingMethod: (method: CostingMethod) => void;
  addProduct: (
    product: Omit<Product, "id" | "createdAt" | "updatedAt">
  ) => Promise<CatalogProduct>;
  updateProduct: (
    productId: string,
    updates: Partial<Omit<Product, "id" | "createdAt">>
  ) => Promise<void>;
  archiveProduct: (productId: string) => Promise<void>;
  importProducts: (
    items: Omit<Product, "id" | "createdAt" | "updatedAt">[]
  ) => Promise<number>;
  addCategory: (category: Omit<ProductCategory, "id" | "createdAt">) => Promise<void>;
  updateCategory: (
    categoryId: string,
    updates: Partial<Omit<ProductCategory, "id" | "createdAt">>
  ) => Promise<void>;
  archiveCategory: (categoryId: string) => Promise<void>;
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

export function toInventoryCategory(row: CatalogCategory): ProductCategory {
  return { id: row.id, name: row.name, description: row.description ?? "", createdAt: row.createdAt, status: null };
}
export function InventoryProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  // Keep the existing demo inventory collections separate from API catalog rows.
  const [categories] = useState<ProductCategory[]>(INITIAL_INVENTORY_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(INITIAL_INVENTORY_PRODUCTS);
  const [catalogCategories, setCatalogCategories] = useState<ProductCategory[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [balances] = useState<StockBalance[]>(INITIAL_STOCK_BALANCES);
  const [movements] = useState<StockMovement[]>(INITIAL_STOCK_MOVEMENTS);
  const [batches] = useState<StockBatch[]>(INITIAL_STOCK_BATCHES);
  const [adjustments, setAdjustments] = useState<StockAdjustmentRequest[]>(
    INITIAL_STOCK_ADJUSTMENTS
  );
  const [costingMethod, setCostingMethod] = useState<CostingMethod>(
    "Weighted Average Cost (WAC)"
  );

  const refreshCatalog = async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [productRows, categoryRows] = await Promise.all([
        listCatalogProducts(),
        listCatalogCategories(),
      ]);
      setCatalogProducts(productRows);
      setCatalogCategories(categoryRows.map(toInventoryCategory));
    } catch (error) {
      setCatalogError(error instanceof Error ? error.message : "Unable to load catalog.");
    } finally {
      setCatalogLoading(false);
    }
  };
  useEffect(() => { startTransition(() => { void refreshCatalog(); }); }, []);

  const addProduct = async (
    data: Omit<Product, "id" | "createdAt" | "updatedAt">
  ): Promise<CatalogProduct> => {
    const created = await createCatalogProduct({
      sku: data.sku,
      name: data.name,
      description: data.description || null,
      categoryId: data.categoryId || null,
      reorderLevel: String(data.reorderLevel ?? 0),
      status: data.status === "Archived" ? "Archived" : "Active",
    });
    setCatalogProducts((prev) => [created, ...prev]);
    return created;
  };

  const updateProduct = async (
    productId: string,
    updates: Partial<Omit<Product, "id" | "createdAt">>
  ): Promise<void> => {
    const updated = await updateCatalogProduct(productId, {
        ...(updates.sku !== undefined ? { sku: updates.sku } : {}),
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.description !== undefined ? { description: updates.description || null } : {}),
        ...(updates.categoryId !== undefined ? { categoryId: updates.categoryId || null } : {}),
        ...(updates.reorderLevel !== undefined ? { reorderLevel: String(updates.reorderLevel) } : {}),
        ...(updates.status !== undefined ? { status: updates.status === "Archived" ? "Archived" : "Active" } : {}),
    });
    setCatalogProducts((prev) => prev.map((p) => p.id === productId ? updated : p));
  };

  const archiveProduct = async (productId: string) => {
    const archived = await archiveCatalogProduct(productId);
    setCatalogProducts((prev) => prev.map((p) => p.id === productId ? archived : p));
  };

  const importProducts = async (
    items: Omit<Product, "id" | "createdAt" | "updatedAt">[]
  ): Promise<number> => {
    const now = Date.now();
    const created = items.map((item, idx) => ({
      ...item,
      id: `prod-imp-${now}-${idx}`,
      createdAt: INVENTORY_REFERENCE_DATE,
      updatedAt: INVENTORY_REFERENCE_DATE,
    }));
    setProducts((prev) => [...created, ...prev]);
    return created.length;
  };

  const addCategory = async (data: Omit<ProductCategory, "id" | "createdAt">) => {
    const row = await createCatalogCategory({
      name: data.name,
      description: data.description || null,
    });
    setCatalogCategories((prev) => [toInventoryCategory(row), ...prev]);
  };

  const updateCategory = async (
    categoryId: string,
    updates: Partial<Omit<ProductCategory, "id" | "createdAt">>
  ) => {
    const row = await updateCatalogCategory(categoryId, {
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.description !== undefined ? { description: updates.description || null } : {}),
    });
    setCatalogCategories((prev) => prev.map((c) => c.id === categoryId ? toInventoryCategory(row) : c));
  };

  const archiveCategory = async (categoryId: string) => {
    await deleteCatalogCategory(categoryId);
    setCatalogCategories((prev) => prev.filter((c) => c.id !== categoryId));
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
        catalogCategories,
        catalogProducts,
        catalogLoading,
        catalogError,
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
