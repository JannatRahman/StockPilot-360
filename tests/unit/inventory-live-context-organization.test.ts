import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OrganizationContext, type OrganizationContextValue } from "@/hooks/use-organization";
import { InventoryLiveProvider, useInventoryLive } from "@/components/dashboards/inventory-manager/InventoryLiveContext";
import type { InventoryBalanceRecord } from "@/lib/inventory-live-api";

const api = vi.hoisted(() => ({ createInventoryAdjustment: vi.fn(), listAllInventoryBalances: vi.fn(), listAllStockAdjustments: vi.fn(), listAllStockMovements: vi.fn(), listAllWarehouses: vi.fn(), listLowStockInventory: vi.fn() }));
vi.mock("@/lib/inventory-live-api", () => api);
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((done) => { resolve = done; }); return { promise, resolve }; }
function balance(id: string): InventoryBalanceRecord { return { organizationId: id, productId: `p-${id}`, warehouseId: `w-${id}`, quantity: "12", reservedQuantity: "5", availableQuantity: "7", updatedAt: "2026-12-01T00:00:00.000Z", product: { id: `p-${id}`, sku: `SKU-${id}`, name: id, status: "ACTIVE" }, warehouse: { id: `w-${id}`, code: `WH-${id}`, name: id, isActive: true } }; }
function organization(id: string): OrganizationContextValue { return { organizations: [], organizationId: id, organization: null, userEmail: null, setOrganizationId: vi.fn(), loading: false, error: null, status: "ready", refetch: vi.fn() }; }
function container() { const doc = { nodeType: 9, documentElement: { namespaceURI: "http://www.w3.org/1999/xhtml" }, activeElement: null, addEventListener() {}, removeEventListener() {} }; Object.assign(doc, { defaultView: { document: doc, HTMLIFrameElement: class {} } }); return { nodeType: 1, tagName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", ownerDocument: doc, addEventListener() {}, removeEventListener() {} } as unknown as Element; }

describe("InventoryLiveProvider organization scope", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

  it("keeps an adjustment bound to its original organization and ignores its late completion", async () => {
    vi.stubGlobal("window", { performance: { now: () => Date.now() } });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const pendingMutation = deferred<unknown>();
    api.listAllInventoryBalances.mockImplementation(async (id: string) => [balance(id)]);
    api.listAllStockMovements.mockResolvedValue([]);
    api.listAllStockAdjustments.mockResolvedValue([]);
    api.listAllWarehouses.mockImplementation(async (id: string) => [{ id: `w-${id}`, organizationId: id, code: "WH", name: id, isActive: true, createdAt: "2026-01-01", updatedAt: "2026-01-01" }]);
    api.listLowStockInventory.mockResolvedValue([]);
    api.createInventoryAdjustment.mockReturnValue(pendingMutation.promise);
    const latest: { value: ReturnType<typeof useInventoryLive> | null } = { value: null };
    function Probe() { latest.value = useInventoryLive(); return null; }
    const root = createRoot(container());
    const tree = (id: string): ReactNode => createElement(OrganizationContext.Provider, { value: organization(id) }, createElement(InventoryLiveProvider, null, createElement(Probe)));
    try {
      await act(async () => { root.render(tree("org-a")); });
      let mutation!: Promise<void>;
      act(() => { mutation = latest.value!.createAdjustment({ productId: "p-org-a", warehouseId: "w-org-a", direction: "IN", quantity: 2, note: "count" }); });
      expect(api.createInventoryAdjustment).toHaveBeenCalledWith("org-a", expect.objectContaining({ productId: "p-org-a" }));
      await act(async () => { root.render(tree("org-b")); });
      expect(latest.value?.balances.map((item) => item.organizationId)).toEqual(["org-b"]);
      pendingMutation.resolve({});
      await act(async () => { await mutation; });
      expect(latest.value?.balances.map((item) => item.organizationId)).toEqual(["org-b"]);
      expect(api.listAllInventoryBalances.mock.calls.filter(([id]) => id === "org-a")).toHaveLength(1);
      expect(api.listAllInventoryBalances.mock.calls.filter(([id]) => id === "org-b")).toHaveLength(1);
    } finally { await act(async () => { root.unmount(); }); }
  });
});
