import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findMembership: vi.fn(),
  transaction: vi.fn(),
  queryRaw: vi.fn(),
  executeRaw: vi.fn(),
  poFindFirst: vi.fn(),
  poItemFindMany: vi.fn(),
  grnFindFirst: vi.fn(),
  warehouseFindFirst: vi.fn(),
  balanceUpdate: vi.fn(),
  movementCreate: vi.fn(),
  poItemUpdate: vi.fn(),
  poUpdate: vi.fn(),
  grnCreate: vi.fn(),
  auditCreate: vi.fn(),
  prisma: null as unknown,
}));

const tx = {
  $queryRaw: (...args: unknown[]) => mocks.queryRaw(...args),
  $executeRaw: (...args: unknown[]) => mocks.executeRaw(...args),
  purchaseOrder: { findFirst: (...args: unknown[]) => mocks.poFindFirst(...args), update: (...args: unknown[]) => mocks.poUpdate(...args) },
  purchaseOrderItem: { findMany: (...args: unknown[]) => mocks.poItemFindMany(...args), update: (...args: unknown[]) => mocks.poItemUpdate(...args) },
  goodsReceivedNote: { findFirst: (...args: unknown[]) => mocks.grnFindFirst(...args), create: (...args: unknown[]) => mocks.grnCreate(...args) },
  warehouse: { findFirst: (...args: unknown[]) => mocks.warehouseFindFirst(...args) },
  inventoryBalance: { update: (...args: unknown[]) => mocks.balanceUpdate(...args) },
  stockMovement: { create: (...args: unknown[]) => mocks.movementCreate(...args) },
  auditLog: { create: (...args: unknown[]) => mocks.auditCreate(...args) },
};

const prisma = {
  membership: { findUnique: (...args: unknown[]) => mocks.findMembership(...args) },
  $transaction: (...args: unknown[]) => mocks.transaction(...args),
  purchaseOrder: { findFirst: (...args: unknown[]) => mocks.poFindFirst(...args) },
  goodsReceivedNote: { findFirst: (...args: unknown[]) => mocks.grnFindFirst(...args) },
};
mocks.prisma = prisma;

vi.mock("@/server/shared/database/prisma", () => ({
  get prisma() { return mocks.prisma; },
  getPrisma: () => mocks.prisma,
}));

vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));

import { POST } from "@/app/api/v1/goods-received-notes/route";

const now = new Date("2026-12-28T00:00:00.000Z");
const poItem = {
  id: "poi-1", organizationId: "org-a", purchaseOrderId: "po-1", productId: "prod-1",
  orderedQuantity: "10.0000", receivedQuantity: "4.0000", unitCost: "25.0000", createdAt: now, updatedAt: now,
};
const po = {
  id: "po-1", organizationId: "org-a", supplierId: "sup-1", warehouseId: "wh-1",
  orderNumber: "PO-500", status: "SENT_TO_SUPPLIER", expectedAt: null, orderedAt: now,
  cancelledAt: null, note: null, createdByUserId: "buyer-1", idempotencyKey: null,
  createdAt: now, updatedAt: now, items: [poItem],
};

function makeRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/v1/goods-received-notes", {
    method: "POST",
    headers: { "content-type": "application/json", "x-organization-id": "org-a", ...headers },
    body: JSON.stringify(body),
  });
}

const body = {
  purchaseOrderId: "po-1", warehouseId: "wh-1", grnNumber: "GRN-500", receivedAt: "2026-12-28",
  items: [{ purchaseOrderItemId: "poi-1", receivedQuantity: "6" }],
};

function setup(overrides: { purchaseOrder?: typeof po | null; warehouseId?: string; status?: string } = {}) {
  const purchaseOrder = overrides.purchaseOrder === undefined
    ? { ...po, status: overrides.status ?? po.status, warehouseId: overrides.warehouseId ?? po.warehouseId }
    : overrides.purchaseOrder;
  const item = { ...poItem };
  const currentPo = purchaseOrder ? { ...purchaseOrder, items: [item] } : null;
  mocks.getSession.mockResolvedValue({
    user: { id: "receiver-1", email: "receiver@example.com", name: "Receiver" },
    session: { id: "session-1", token: "token-1", userId: "receiver-1", expiresAt: new Date(Date.now() + 60_000) },
  });
  mocks.findMembership.mockResolvedValue({
    id: "mem-1", organizationId: "org-a", userId: "receiver-1", status: "ACTIVE",
    organization: { id: "org-a", name: "Org A", slug: "org-a", status: "ACTIVE" },
    roles: [{ role: { id: "role-owner", key: "OWNER", name: "Owner", permissions: [{ permission: { key: "procurement:receive" } }] } }],
  });
  mocks.transaction.mockImplementation(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx));
  mocks.queryRaw.mockImplementation(async (strings: TemplateStringsArray) => {
    const sql = strings.join(" ");
    if (sql.includes('FROM "PurchaseOrder"')) return currentPo ? [currentPo] : [];
    if (sql.includes('FROM "PurchaseOrderItem"')) return currentPo ? currentPo.items : [];
    if (sql.includes('FROM "InventoryBalance"')) return [{ quantity: "8.0000", reservedQuantity: "1.0000", updatedAt: now }];
    throw new Error(`Unexpected GRN query: ${sql}`);
  });
  mocks.executeRaw.mockResolvedValue(0);
  mocks.poFindFirst.mockResolvedValue(null);
  mocks.grnFindFirst.mockResolvedValue(null);
  mocks.poItemFindMany.mockResolvedValue(currentPo?.items ?? []);
  mocks.warehouseFindFirst.mockResolvedValue({ id: "wh-1", organizationId: "org-a", code: "WH-1", name: "Warehouse", isActive: true });
  mocks.balanceUpdate.mockImplementation(async ({ data }: { data: { quantity: string } }) => ({ organizationId: "org-a", productId: "prod-1", warehouseId: "wh-1", quantity: data.quantity, reservedQuantity: "1.0000", updatedAt: now }));
  mocks.movementCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ id: "movement-1", ...data, occurredAt: now }));
  mocks.poItemUpdate.mockImplementation(async ({ data }: { data: { receivedQuantity: string } }) => ({ ...item, receivedQuantity: data.receivedQuantity, updatedAt: now }));
  mocks.poUpdate.mockImplementation(async ({ data }: { data: { status: string } }) => ({ ...currentPo, ...data, items: [{ ...item, receivedQuantity: "10.0000" }] }));
  mocks.grnCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
    id: "grn-1", ...data, createdAt: now, updatedAt: now,
    items: [{ id: "grn-item-1", organizationId: "org-a", goodsReceivedNoteId: "grn-1", ...((data.items as { create: Record<string, unknown>[] }).create[0]), createdAt: now }],
  }));
  mocks.auditCreate.mockResolvedValue({ id: "audit-1" });
  return { transaction: mocks.transaction, queryRaw: mocks.queryRaw, grnCreate: mocks.grnCreate, poItemUpdate: mocks.poItemUpdate };
}

describe("POST /api/v1/goods-received-notes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setup();
  });

  it("creates a PO-linked receipt and preserves the remaining quantity as a partial receipt", async () => {
    const db = setup();
    const response = await POST(makeRequest(body));
    expect(response.status).toBe(201);
    expect(db.transaction).toHaveBeenCalledOnce();
    expect(db.grnCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ purchaseOrderId: "po-1", items: { create: [expect.objectContaining({ purchaseOrderItemId: "poi-1", receivedQuantity: "6.0000" })] } }) }));
    expect(db.poItemUpdate).toHaveBeenCalledWith(expect.objectContaining({ data: { receivedQuantity: "10.0000" } }));
  });

  it("rejects zero quantity before starting a database transaction", async () => {
    const db = setup();
    const response = await POST(makeRequest({ ...body, items: [{ purchaseOrderItemId: "poi-1", receivedQuantity: "0" }] }));
    expect(response.status).toBe(400);
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it("rejects non-receivable purchase orders and warehouse mismatch without creating a GRN", async () => {
    const draft = setup({ status: "DRAFT" });
    const draftResponse = await POST(makeRequest(body));
    expect(draftResponse.status).toBe(409);
    expect(draft.grnCreate).not.toHaveBeenCalled();

    setup();
    const mismatch = await POST(makeRequest({ ...body, warehouseId: "wh-other" }));
    expect(mismatch.status).toBe(409);
  });

  it("rejects receipts greater than the remaining purchase-order quantity", async () => {
    const db = setup();
    const response = await POST(makeRequest({ ...body, items: [{ purchaseOrderItemId: "poi-1", receivedQuantity: "6.0001" }] }));
    expect(response.status).toBe(409);
    expect(db.grnCreate).not.toHaveBeenCalled();
  });

  it("rejects missing or mismatched purchase-order items and cross-tenant purchase orders", async () => {
    const missingItem = await POST(makeRequest({ ...body, items: [{ purchaseOrderItemId: "poi-missing", receivedQuantity: "1" }] }));
    expect(missingItem.status).toBe(404);

    const crossTenant = setup({ purchaseOrder: null });
    const response = await POST(makeRequest(body));
    expect(response.status).toBe(404);
    expect(crossTenant.grnCreate).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated and cross-tenant requests", async () => {
    setup();
    mocks.getSession.mockResolvedValue(null);
    expect((await POST(makeRequest(body))).status).toBe(401);

    setup();
    mocks.findMembership.mockResolvedValue(null);
    expect((await POST(makeRequest(body, { "x-organization-id": "org-other" }))).status).toBe(403);
  });
});
