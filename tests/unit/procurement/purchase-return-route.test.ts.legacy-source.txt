/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
vi.mock("@/server/shared/database/prisma", () => ({ getPrisma: vi.fn() }));
vi.mock("@/server/modules/core/auth-session", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/server/modules/core/auth-session")>()), requireVerifiedOrgMember: vi.fn() }));
vi.mock("@/server/modules/finance/inventory-costing.service", () => ({ createAndPostStockAdjustment: vi.fn(async (_prisma, _actor, input) => ({ adjustment: { id: `adj-${input.idempotencyKey}` }, totalCostDelta: input.type === "DECREASE" ? "-50.0000" : "50.0000", idempotentReplay: false })) }));
import { getPrisma } from "@/server/shared/database/prisma";
import { requireVerifiedOrgMember } from "@/server/modules/core/auth-session";
import { createAndPostStockAdjustment } from "@/server/modules/finance/inventory-costing.service";
import { GET, PATCH, POST } from "@/app/api/v1/purchase-returns/route";

const allPerms = ["PURCHASE_RETURN_WRITE", "PURCHASE_RETURN_APPROVE", "PURCHASE_RETURN_INSPECT", "INVENTORY_COST_WRITE"];
const actor: VerifiedFinanceActor = { userId: "user-a", email: "a@example.test", name: "User A", organizationId: "org-a", membershipId: "membership-a", roleKeys: ["OWNER"], permissions: new Set(allPerms), isReadOnly: false };
const grn = { id: "grn-a", organizationId: "org-a", grnNumber: "GRN-10", status: "POSTED", purchaseOrderId: "po-a", supplierId: "supplier-a", warehouseId: "warehouse-a", items: [{ id: "gi-a", productId: "product-a", receivedQty: "5", estimatedUnitCost: "12.5", currencyCode: "USD" }] };
const line = { id: "return-item-a", organizationId: "org-a", returnId: "return-a", grnItemId: "gi-a", productId: "product-a", requestedQty: "4", unitCost: "12.5", currencyCode: "USD", reason: "Defective", inspections: [] as any[] };
const baseReturn = () => ({ id: "return-a", organizationId: "org-a", returnNumber: "PRT-000001", grnId: "grn-a", purchaseOrderId: "po-a", supplierId: "supplier-a", warehouseId: "warehouse-a", status: "SUBMITTED", reason: "Defective", items: [{ ...line, inspections: [] as any[] }] });
const req = (method: string, body?: unknown, url = "http://local/api/v1/purchase-returns?organizationId=org-a") => new Request(url, { method, headers: { "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const createBody = (patch: Record<string, unknown> = {}) => ({ organizationId: "org-a", grnId: "grn-a", reason: "Supplier defect", items: [{ grnItemId: "gi-a", returnQty: "4", reason: "Broken case" }], ...patch });

function setup(options: { currentReturn?: any; receivedGrn?: any; actor?: VerifiedFinanceActor } = {}) {
  let currentReturn = options.currentReturn === undefined ? baseReturn() : options.currentReturn;
  const returnRows: any[] = [];
  const inspectionRows: any[] = [];
  const histories: any[] = [];
  const audits: any[] = [];
  const locks: string[] = [];
  const tx = {
    $queryRaw: vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => { locks.push(`${strings.join("?")}:${values.join(",")}`); return [{ id: "locked" }]; }),
    goodsReceivedNote: { findUnique: vi.fn(async () => options.receivedGrn === undefined ? grn : options.receivedGrn) },
    purchaseReturn: {
      count: vi.fn(async () => returnRows.length),
      create: vi.fn(async ({ data }: any) => { const created = { id: `return-${returnRows.length + 1}`, ...data }; for (const item of data.items.create) returnRows.push({ ...item, returnId: created.id }); return created; }),
      findUnique: vi.fn(async () => currentReturn ? { ...currentReturn, items: currentReturn.items.map((item: any) => ({ ...item, inspections: inspectionRows.filter((entry) => entry.returnItemId === item.id) })) } : null),
      update: vi.fn(async ({ data }: any) => { currentReturn = { ...currentReturn, ...data }; return currentReturn; }),
    },
    purchaseReturnItem: {
      findMany: vi.fn(async ({ where }: any) => where.returnId ? currentReturn.items.map((item: any) => ({ ...item, inspections: inspectionRows.filter((entry) => entry.returnItemId === item.id) })) : returnRows.filter((item) => where.grnItemId.in.includes(item.grnItemId))),
      update: vi.fn(async () => ({})),
    },
    purchaseReturnInspection: {
      create: vi.fn(async ({ data }: any) => { const created = { id: `inspection-${inspectionRows.length + 1}`, ...data }; inspectionRows.push(created); return created; }),
      update: vi.fn(async ({ where, data }: any) => { const found = inspectionRows.find((item) => item.id === where.organizationId_id.id); Object.assign(found, data); return found; }),
    },
    purchaseReturnHistory: { create: vi.fn(async ({ data }: any) => { histories.push(data); return data; }) },
    auditLog: { create: vi.fn(async ({ data }: any) => { audits.push(data); return data; }) },
  };
  let queue = Promise.resolve();
  const prisma = {
    purchaseReturn: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
    $transaction: vi.fn(async (callback: (db: typeof tx) => Promise<unknown>) => { let release!: () => void; const previous = queue; queue = new Promise<void>((resolve) => { release = resolve; }); await previous; try { return await callback(tx); } finally { release(); } }),
  };
  vi.mocked(getPrisma).mockReturnValue(prisma as unknown as PrismaClient);
  vi.mocked(requireVerifiedOrgMember).mockResolvedValue(options.actor ?? actor);
  return { tx, prisma, returnRows, inspectionRows, histories, audits, locks, get currentReturn() { return currentReturn; } };
}

beforeEach(() => vi.clearAllMocks());
describe("purchase return workflow", () => {
  it("creates a persistent return from posted GRN items with receipt-owned supplier, warehouse, and cost", async () => {
    const db = setup();
    const response = await POST(req("POST", createBody()));
    expect(response.status).toBe(201);
    expect(db.tx.purchaseReturn.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ supplierId: "supplier-a", warehouseId: "warehouse-a", purchaseOrderId: "po-a", items: { create: [expect.objectContaining({ grnItemId: "gi-a", productId: "product-a", unitCost: "12.5", currencyCode: "USD" })] } }) }));
    expect(db.histories[0].action).toBe("CREATE");
    expect(db.audits[0].action).toBe("CREATE_PURCHASE_RETURN");
  });
  it("rejects nonpositive and over-received return quantities after prior returns", async () => {
    setup();
    expect((await POST(req("POST", createBody({ items: [{ grnItemId: "gi-a", returnQty: "0", reason: "Bad" }] })))).status).toBe(400);
    const db = setup(); db.returnRows.push({ grnItemId: "gi-a", requestedQty: "3" });
    expect((await POST(req("POST", createBody({ items: [{ grnItemId: "gi-a", returnQty: "3", reason: "More" }] })))).status).toBe(422);
  });
  it("rejects cross-tenant GRNs and GRN items not belonging to the selected receipt", async () => {
    setup({ receivedGrn: null });
    expect((await POST(req("POST", createBody()))).status).toBe(404);
    setup();
    expect((await POST(req("POST", createBody({ items: [{ grnItemId: "foreign-item", returnQty: "1", reason: "Bad" }] })))).status).toBe(400);
  });
  it("scopes return reads to the verified organization", async () => {
    const db = setup({ actor: { ...actor, organizationId: "org-verified" } });
    expect((await GET(req("GET", undefined, "http://local/api/v1/purchase-returns?organizationId=org-spoof"))).status).toBe(200);
    expect(db.prisma.purchaseReturn.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: "org-verified" } }));
  });
  it("enforces approval authorization and rejection reason", async () => {
    setup({ actor: { ...actor, permissions: new Set(["PURCHASE_RETURN_WRITE"]) } });
    expect((await PATCH(req("PATCH", { organizationId: "org-a", returnId: "return-a", action: "APPROVE" }))).status).toBe(403);
    setup();
    expect((await PATCH(req("PATCH", { organizationId: "org-a", returnId: "return-a", action: "REJECT" }))).status).toBe(400);
  });
  it("approves by posting a costed FIFO decrease in the same transaction and persists decision history", async () => {
    const db = setup();
    const response = await PATCH(req("PATCH", { organizationId: "org-a", returnId: "return-a", action: "APPROVE" }));
    expect(response.status).toBe(200);
    expect(createAndPostStockAdjustment).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ organizationId: "org-a" }), expect.objectContaining({ type: "DECREASE", quantityDelta: "-4" }), db.tx);
    expect(db.currentReturn.status).toBe("APPROVED");
    expect(db.histories[0]).toMatchObject({ action: "APPROVE", toStatus: "APPROVED" });
    expect(db.audits[0].action).toBe("APPROVE_PURCHASE_RETURN");
  });
  it("serializes concurrent approval so the return is removed from stock only once", async () => {
    setup();
    const responses = await Promise.all([
      PATCH(req("PATCH", { organizationId: "org-a", returnId: "return-a", action: "APPROVE" })),
      PATCH(req("PATCH", { organizationId: "org-a", returnId: "return-a", action: "APPROVE" })),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(createAndPostStockAdjustment).toHaveBeenCalledTimes(1);
  });
  it("restocks inspected quantities through the existing inventory costing service", async () => {
    const db = setup({ currentReturn: { ...baseReturn(), status: "APPROVED" } });
    const response = await POST(req("POST", { action: "INSPECT", organizationId: "org-a", returnId: "return-a", items: [{ returnItemId: "return-item-a", disposition: "RESTOCK", quantity: "4", reason: "Supplier returned good stock" }] }));
    expect(response.status).toBe(200);
    expect(createAndPostStockAdjustment).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ permissions: expect.any(Set) }), expect.objectContaining({ type: "INCREASE", quantityDelta: "4", unitCost: "12.5", currencyCode: "USD" }), db.tx);
    expect(db.inspectionRows[0]).toMatchObject({ disposition: "RESTOCK", stockAdjustmentId: expect.any(String) });
    expect(db.currentReturn.status).toBe("COMPLETED");
  });
  it("records quarantine and damaged dispositions without increasing available inventory", async () => {
    const db = setup({ currentReturn: { ...baseReturn(), status: "APPROVED" } });
    await POST(req("POST", { action: "INSPECT", organizationId: "org-a", returnId: "return-a", items: [{ returnItemId: "return-item-a", disposition: "QUARANTINE", quantity: "2", reason: "Hold for QA" }] }));
    expect(db.inspectionRows[0]).toMatchObject({ disposition: "QUARANTINE", quantity: "2" });
    expect(createAndPostStockAdjustment).not.toHaveBeenCalled();
    const second = await POST(req("POST", { action: "INSPECT", organizationId: "org-a", returnId: "return-a", items: [{ returnItemId: "return-item-a", disposition: "DAMAGED", quantity: "2", reason: "Not repairable" }] }));
    expect(second.status).toBe(200);
    expect(db.currentReturn.status).toBe("COMPLETED");
    expect(db.inspectionRows.map((entry) => entry.disposition)).toEqual(["QUARANTINE", "DAMAGED"]);
  });
  it("rejects excessive inspection quantities and unauthorized inspection attempts", async () => {
    setup({ currentReturn: { ...baseReturn(), status: "APPROVED" } });
    expect((await POST(req("POST", { action: "INSPECT", organizationId: "org-a", returnId: "return-a", items: [{ returnItemId: "return-item-a", disposition: "DAMAGED", quantity: "5", reason: "Too many" }] }))).status).toBe(422);
    setup({ actor: { ...actor, permissions: new Set(["PURCHASE_RETURN_WRITE"]) }, currentReturn: { ...baseReturn(), status: "APPROVED" } });
    expect((await POST(req("POST", { action: "INSPECT", organizationId: "org-a", returnId: "return-a", items: [{ returnItemId: "return-item-a", disposition: "DAMAGED", quantity: "1", reason: "No access" }] }))).status).toBe(403);
  });
  it("serializes concurrent return creation to prevent over-return", async () => {
    const db = setup();
    const responses = await Promise.all([
      POST(req("POST", createBody({ items: [{ grnItemId: "gi-a", returnQty: "4", reason: "first" }] }))),
      POST(req("POST", createBody({ items: [{ grnItemId: "gi-a", returnQty: "4", reason: "second" }] }))),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 422]);
    expect(db.tx.purchaseReturn.create).toHaveBeenCalledTimes(1);
    expect(db.locks.filter((lock) => lock.includes("GoodsReceivedNote"))).toHaveLength(2);
  });
  it("serializes concurrent inspection to prevent duplicate disposition", async () => {
    const db = setup({ currentReturn: { ...baseReturn(), status: "APPROVED" } });
    const responses = await Promise.all([
      POST(req("POST", { action: "INSPECT", organizationId: "org-a", returnId: "return-a", items: [{ returnItemId: "return-item-a", disposition: "QUARANTINE", quantity: "3", reason: "batch one" }] })),
      POST(req("POST", { action: "INSPECT", organizationId: "org-a", returnId: "return-a", items: [{ returnItemId: "return-item-a", disposition: "DAMAGED", quantity: "3", reason: "batch two" }] })),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 422]);
    expect(db.inspectionRows).toHaveLength(1);
  });
});
