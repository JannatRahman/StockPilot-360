"use client";

import React, { createContext, startTransition, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useOrganization } from "@/hooks/use-organization";
import {
  createInventoryAdjustment,
  listAllInventoryBalances,
  listAllStockAdjustments,
  listAllStockMovements,
  listAllWarehouses,
  listLowStockInventory,
  type InventoryBalanceRecord,
  type InventoryMovementRecord,
  type InventoryWarehouseRecord,
  type LowStockInventoryRecord,
} from "@/lib/inventory-live-api";

interface InventoryLiveValue {
  balances: InventoryBalanceRecord[];
  movements: InventoryMovementRecord[];
  adjustments: InventoryMovementRecord[];
  warehouses: InventoryWarehouseRecord[];
  lowStock: LowStockInventoryRecord[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  createAdjustment: (input: { productId: string; warehouseId: string; direction: "IN" | "OUT"; quantity: number; note: string; reference?: string | null }) => Promise<void>;
}

const InventoryLiveContext = createContext<InventoryLiveValue | null>(null);

export function InventoryLiveProvider({ children }: { children: React.ReactNode }) {
  const activeOrganization = useOrganization();
  const organizationId = activeOrganization.organizationId;
  const scope = useMemo(() => ({ id: organizationId }), [organizationId]);
  const currentScopeRef = useRef<typeof scope | null>(null);
  useLayoutEffect(() => {
    currentScopeRef.current = scope;
    return () => { if (currentScopeRef.current === scope) currentScopeRef.current = null; };
  }, [scope]);
  const requestSequence = useRef(0);
  const currentScope = useCallback((id: string, requestScope: typeof scope) => currentScopeRef.current === requestScope && requestScope.id === id, []);
  const [balances, setBalances] = useState<InventoryBalanceRecord[]>([]);
  const [movements, setMovements] = useState<InventoryMovementRecord[]>([]);
  const [adjustments, setAdjustments] = useState<InventoryMovementRecord[]>([]);
  const [warehouses, setWarehouses] = useState<InventoryWarehouseRecord[]>([]);
  const [lowStock, setLowStock] = useState<LowStockInventoryRecord[]>([]);
  const [dataOrganizationId, setDataOrganizationId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const id = organizationId;
    const selectedScope = scope;
    if (!id || !currentScope(id, selectedScope)) return;
    const request = ++requestSequence.current;
    setLoading(true);
    setError(null);
    try {
      const [nextBalances, nextMovements, nextAdjustments, nextWarehouses, nextLowStock] = await Promise.all([
        listAllInventoryBalances(id),
        listAllStockMovements(id),
        listAllStockAdjustments(id),
        listAllWarehouses(id),
        listLowStockInventory(id),
      ]);
      if (request !== requestSequence.current || !currentScope(id, selectedScope)) return;
      setBalances(nextBalances);
      setMovements(nextMovements);
      setAdjustments(nextAdjustments);
      setWarehouses(nextWarehouses);
      setLowStock(nextLowStock);
      setDataOrganizationId(id);
    } catch (caught) {
      if (request === requestSequence.current && currentScope(id, selectedScope)) {
        setError(caught instanceof Error ? caught.message : "Unable to load organization inventory.");
        setDataOrganizationId(id);
      }
    } finally {
      if (request === requestSequence.current && currentScope(id, selectedScope)) setLoading(false);
    }
  }, [currentScope, organizationId, scope]);

  useEffect(() => {
    requestSequence.current += 1;
    if (!organizationId) {
      return;
    }
    startTransition(() => { void reload(); });
    return () => { requestSequence.current += 1; };
  }, [organizationId, reload]);

  const createAdjustment = async (input: Parameters<InventoryLiveValue["createAdjustment"]>[0]) => {
    const selectedId = organizationId;
    const selectedScope = scope;
    if (!selectedId) throw new Error("Select an organization before adjusting stock.");
    await createInventoryAdjustment(selectedId, input);
    if (currentScope(selectedId, selectedScope)) await reload();
  };

  const currentData = dataOrganizationId === organizationId;
  return <InventoryLiveContext.Provider value={{
    balances: currentData ? balances : [],
    movements: currentData ? movements : [],
    adjustments: currentData ? adjustments : [],
    warehouses: currentData ? warehouses : [],
    lowStock: currentData ? lowStock : [],
    loading: activeOrganization.loading || loading || (!!organizationId && !currentData),
    error: currentData ? error : activeOrganization.error,
    reload,
    createAdjustment,
  }}>{children}</InventoryLiveContext.Provider>;
}

export function useInventoryLive() {
  const context = useContext(InventoryLiveContext);
  if (!context) throw new Error("useInventoryLive must be used within InventoryLiveProvider");
  return context;
}
