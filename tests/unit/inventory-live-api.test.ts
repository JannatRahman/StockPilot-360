import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createInventoryAdjustment,
  listAllStockMovements,
  listInventoryBalances,
  listInventoryReportBalances,
} from "@/lib/inventory-live-api";

function response(data: unknown, meta?: unknown, status = 200) {
  return new Response(JSON.stringify({ ok: true, data, ...(meta ? { meta } : {}) }), { status });
}

describe("inventory live API adapter", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the selected organization and preserves backend on-hand, reserved, and available values", async () => {
    const balance = { organizationId: "org-a", productId: "p1", warehouseId: "w1", quantity: "20.0000", reservedQuantity: "7.0000", availableQuantity: "13.0000", updatedAt: "2026-12-01T00:00:00.000Z", product: { id: "p1", sku: "SKU-1", name: "Item", status: "ACTIVE" }, warehouse: { id: "w1", code: "WH1", name: "Main", isActive: true } };
    const fetchMock = vi.fn().mockResolvedValue(response([balance], { page: 1, pageSize: 8, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await listInventoryBalances("org-a", { page: 1, pageSize: 8 });
    expect(result.items[0]).toEqual(balance);
    expect(result.items[0].availableQuantity).toBe("13.0000");
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({ "x-organization-id": "org-a" });
    expect(fetchMock.mock.calls[0][0]).toContain("pageSize=8");
  });

  it("loads movement pages through the reported last page", async () => {
    const movement = (id: string) => ({ id, organizationId: "org-a", productId: "p1", warehouseId: "w1", type: "INBOUND", direction: "IN", quantity: "2.5", balanceAfter: "12.5", reference: null, note: null, createdByUserId: null, transferGroupId: null, occurredAt: "2026-12-01T00:00:00.000Z" });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response([movement("m1")], { page: 1, pageSize: 100, total: 2, totalPages: 2, hasNextPage: true, hasPreviousPage: false }))
      .mockResolvedValueOnce(response([movement("m2")], { page: 2, pageSize: 100, total: 2, totalPages: 2, hasNextPage: false, hasPreviousPage: true }));
    vi.stubGlobal("fetch", fetchMock);
    const rows = await listAllStockMovements("org-a");
    expect(rows.map((row) => row.id)).toEqual(["m1", "m2"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.every((call) => (call[1]?.headers as Record<string, string>)["x-organization-id"] === "org-a")).toBe(true);
  });

  it("passes report filters and leaves backend availability unchanged", async () => {
    const reportRow = { productId: "p1", sku: "SKU-1", productName: "Item", productStatus: "ACTIVE", warehouseId: "w1", warehouseCode: "WH1", warehouseName: "Main", quantity: "20", reservedQuantity: "7", availableQuantity: "13", updatedAt: "2026-12-01T00:00:00.000Z" };
    const fetchMock = vi.fn().mockResolvedValue(response([reportRow], { page: 1, pageSize: 20, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await listInventoryReportBalances("org-a", { warehouseId: "w1", includeZero: false });
    expect(result.items[0]).toEqual(reportRow);
    expect(fetchMock.mock.calls[0][0]).toContain("warehouseId=w1");
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({ "x-organization-id": "org-a" });
  });

  it("posts a supported stock adjustment and surfaces permission or validation errors", async () => {
    const mutationResult = { replayed: false, balance: { organizationId: "org-a", productId: "p1", warehouseId: "w1", quantity: "9", reservedQuantity: "2", availableQuantity: "7", updatedAt: "2026-12-02T00:00:00.000Z" }, movement: { id: "m3", organizationId: "org-a", productId: "p1", warehouseId: "w1", type: "ADJUSTMENT", direction: "OUT", quantity: "1", balanceAfter: "9", reference: null, note: "Physical count", createdByUserId: null, transferGroupId: null, occurredAt: "2026-12-02T00:00:00.000Z" } };
    const fetchMock = vi.fn().mockResolvedValueOnce(response(mutationResult)).mockResolvedValueOnce(new Response(JSON.stringify({ error: "Inventory adjustment denied" }), { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(createInventoryAdjustment("org-a", { productId: "p1", warehouseId: "w1", direction: "OUT", quantity: 1, note: "Physical count" })).resolves.toMatchObject({ movement: { type: "ADJUSTMENT" } });
    const init = fetchMock.mock.calls[0][1]!;
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "x-organization-id": "org-a", "Content-Type": "application/json" });
    expect(JSON.parse(String(init.body))).toMatchObject({ productId: "p1", warehouseId: "w1", direction: "OUT", quantity: 1, note: "Physical count" });
    await expect(createInventoryAdjustment("org-a", { productId: "p1", warehouseId: "w1", direction: "IN", quantity: 1, note: "count" })).rejects.toThrow("Inventory adjustment denied");
  });
});
