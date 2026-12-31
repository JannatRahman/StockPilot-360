import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getAdminAnalytics,
  getAdminOrganization,
  listAdminNotifications,
  listAllAdminAuditLogs,
} from "@/lib/admin-read-api";

function success(data: unknown, meta?: unknown) {
  return new Response(JSON.stringify({ ok: true, data, ...(meta ? { meta } : {}) }), { status: 200 });
}

describe("Admin read API adapters", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("maps organization and analytics responses and sends the selected organization", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(success({ id: "org-a", name: "A", slug: "a", status: "ACTIVE", baseCurrencyCode: null, timezone: "UTC", defaultLandedCostMethod: "FIFO", createdAt: "2026-01-01", _count: { memberships: 4, roles: 3 } }))
      .mockResolvedValueOnce(success({ organizationId: "org-a", counts: { products: 2, warehouses: 1, suppliers: 3, openPurchaseOrders: 5, openSalesOrders: 6 }, financialSummary: null }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await getAdminOrganization("org-a"))._count.memberships).toBe(4);
    expect((await getAdminAnalytics("org-a")).counts).toEqual({ products: 2, warehouses: 1, suppliers: 3, openPurchaseOrders: 5, openSalesOrders: 6 });
    expect(fetchMock.mock.calls[0][0]).toContain("/api/v1/organizations/org-a");
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({ "x-organization-id": "org-a" });
    expect(fetchMock.mock.calls[1][0]).toContain("organizationId=org-a");
    expect(fetchMock.mock.calls[1][1]?.headers).toEqual({ "x-organization-id": "org-a" });
  });

  it("loads every audit-log page with the organization header and preserves backend fields", async () => {
    const record = (id: string) => ({ id, organizationId: "org-a", actorUserId: null, action: "member.updated", entityType: "Membership", entityId: "membership-1", metadata: { status: "ACTIVE" }, createdAt: "2026-02-01T00:00:00.000Z", actor: null });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(success([record("audit-1")], { page: 1, pageSize: 100, total: 2, totalPages: 2, hasNextPage: true, hasPreviousPage: false }))
      .mockResolvedValueOnce(success([record("audit-2")], { page: 2, pageSize: 100, total: 2, totalPages: 2, hasNextPage: false, hasPreviousPage: true }));
    vi.stubGlobal("fetch", fetchMock);
    const records = await listAllAdminAuditLogs("org-a");
    expect(records.map((item) => item.id)).toEqual(["audit-1", "audit-2"]);
    expect(records[0]).toMatchObject({ action: "member.updated", entityType: "Membership", actor: null });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.every((call) => (call[1]?.headers as Record<string, string>)["x-organization-id"] === "org-a")).toBe(true);
  });

  it("rejects audit listing when a later page fails and maps notification summaries", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(success([], { page: 1, pageSize: 100, total: 101, totalPages: 2, hasNextPage: true, hasPreviousPage: false }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "Audit permission denied" }), { status: 403 }))
      .mockResolvedValueOnce(success({ items: [{ id: "alert-1", severity: "WARNING", category: "APPROVALS", title: "Pending approvals", message: "Review requests." }], total: 1 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(listAllAdminAuditLogs("org-a")).rejects.toThrow("Audit permission denied");
    const notifications = await listAdminNotifications("org-a");
    expect(notifications.total).toBe(1);
    expect(notifications.items[0]).toEqual({ id: "alert-1", severity: "WARNING", category: "APPROVALS", title: "Pending approvals", message: "Review requests." });
    expect(fetchMock.mock.calls[2][0]).toContain("organizationId=org-a");
    expect(fetchMock.mock.calls[2][1]?.headers).toEqual({ "x-organization-id": "org-a" });
  });
});
