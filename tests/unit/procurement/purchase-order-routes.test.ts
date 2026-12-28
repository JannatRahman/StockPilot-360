import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { FinanceAuthError, type VerifiedFinanceActor } from "@/server/modules/finance/auth";

vi.mock("@/server/shared/database/prisma", () => ({
  getPrisma: vi.fn(),
}));

vi.mock("@/server/modules/core/auth-session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/modules/core/auth-session")>();
  return {
    ...actual,
    requireVerifiedOrgMember: vi.fn(),
  };
});

import { getPrisma } from "@/server/shared/database/prisma";
import { requireVerifiedOrgMember } from "@/server/modules/core/auth-session";
import { GET, PATCH, POST } from "@/app/api/v1/purchase-orders/route";

function makeActor(overrides: Partial<VerifiedFinanceActor> = {}): VerifiedFinanceActor {
  return {
    userId: "user-1",
    email: "user@example.com",
    name: "User One",
    organizationId: "org-a",
    membershipId: "mem-1",
    roleKeys: ["PROCUREMENT_OFFICER"],
    permissions: new Set(["PURCHASE_ORDER_WRITE"]),
    isReadOnly: false,
    ...overrides,
  };
}

interface MockTx {
  $queryRaw: ReturnType<typeof vi.fn>;
  purchaseOrder: {
    create: ReturnType<typeof vi.fn>;
    findUnique: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  auditLog: { create: ReturnType<typeof vi.fn> };
}

function setupDb(
  overrides: Partial<MockTx["purchaseOrder"]> = {},
  options: { lockRows?: Array<{ id: string }> } = {},
) {
  const po = {
    id: "po-1",
    organizationId: "org-a",
    poNumber: "PO-100",
    status: "DRAFT",
    approvedByUserId: null as string | null,
    approvedAt: null as Date | null,
  };
  const tx: MockTx = {
    $queryRaw: vi.fn(async () => options.lockRows ?? [{ id: "po-1" }]),
    purchaseOrder: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        ...po,
        poNumber: data.poNumber as string,
        items: [{ id: "poi-1" }],
      })),
      findUnique: vi.fn(async () => ({ ...po })),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...po, ...data })),
      ...overrides,
    },
    auditLog: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: "audit-1",
        ...data,
      })),
    },
  };

  const prisma = {
    purchaseOrder: {
      count: vi.fn(async () => 0),
      findMany: vi.fn(async () => []),
    },
    $transaction: vi.fn(async (fn: (inner: MockTx) => Promise<unknown>) => fn(tx)),
  };
  vi.mocked(getPrisma).mockReturnValue(prisma as unknown as PrismaClient);
  return { prisma, tx, po };
}

function jsonRequest(method: string, body: unknown) {
  return new Request("http://localhost/api/v1/purchase-orders", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const validCreateBody = {
  organizationId: "org-a",
  poNumber: "PO-200",
  supplierId: "sup-1",
  warehouseId: "wh-1",
  currencyCode: "USD",
  orderDate: "2026-12-28",
  items: [{ productId: "prod-1", orderedQty: "5", unitPrice: "12.50" }],
};

describe("/api/v1/purchase-orders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireVerifiedOrgMember).mockResolvedValue(makeActor());
  });

  it("GET scopes results to the verified organization and filters SENT_TO_SUPPLIER", async () => {
    const { prisma } = setupDb();
    const response = await GET(
      new Request(
        "http://localhost/api/v1/purchase-orders?organizationId=org-spoof&status=SENT_TO_SUPPLIER",
      ),
    );
    expect(response.status).toBe(200);
    expect(requireVerifiedOrgMember).toHaveBeenCalledWith(expect.any(Headers), "org-spoof");
    expect(prisma.purchaseOrder.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: "org-a", status: "SENT_TO_SUPPLIER" },
      }),
    );
  });

  it("POST creates a DRAFT purchase order and audit log inside one transaction with PURCHASE_ORDER_WRITE", async () => {
    const { tx } = setupDb();
    const response = await POST(jsonRequest("POST", validCreateBody));
    expect(response.status).toBe(201);
    expect(tx.purchaseOrder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: "org-a",
          createdByUserId: "user-1",
        }),
      }),
    );
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "CREATE_PURCHASE_ORDER",
        resourceType: "PurchaseOrder",
        resourceId: "po-1",
      }),
    });
  });

  it("POST rejects zero quantities, missing permission, and read-only actors", async () => {
    const { tx } = setupDb();
    const zeroQty = await POST(
      jsonRequest("POST", {
        ...validCreateBody,
        items: [{ productId: "prod-1", orderedQty: "0", unitPrice: "10" }],
      }),
    );
    expect(zeroQty.status).toBe(400);

    vi.mocked(requireVerifiedOrgMember).mockResolvedValue(
      makeActor({ permissions: new Set(["SUPPLIER_INVOICE_WRITE"]) }),
    );
    const denied = await POST(jsonRequest("POST", validCreateBody));
    expect(denied.status).toBe(403);
    expect(await denied.json()).toMatchObject({ code: "PERMISSION_DENIED" });

    vi.mocked(requireVerifiedOrgMember).mockResolvedValue(
      makeActor({
        roleKeys: ["AUDITOR"],
        isReadOnly: true,
        permissions: new Set(["PURCHASE_ORDER_WRITE"]),
      }),
    );
    const readOnly = await POST(jsonRequest("POST", validCreateBody));
    expect(readOnly.status).toBe(403);
    expect(await readOnly.json()).toMatchObject({ code: "READ_ONLY_ROLE_FORBIDDEN" });

    expect(tx.purchaseOrder.create).not.toHaveBeenCalled();
  });

  it("POST maps duplicate PO numbers and cross-tenant foreign keys to safe 409/400 responses", async () => {
    setupDb({
      create: vi.fn(async () => {
        throw { code: "P2002" };
      }),
    });
    const duplicate = await POST(jsonRequest("POST", validCreateBody));
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({ code: "CONFLICT_DUPLICATE" });

    setupDb({
      create: vi.fn(async () => {
        throw { code: "P2003" };
      }),
    });
    const badRef = await POST(jsonRequest("POST", validCreateBody));
    expect(badRef.status).toBe(400);
    expect(await badRef.json()).toMatchObject({ code: "FOREIGN_KEY_VIOLATION" });
  });

  it("PATCH validates transition payloads and persists allowed transitions with audit log", async () => {
    setupDb();
    const missingReason = await PATCH(
      jsonRequest("PATCH", {
        organizationId: "org-a",
        purchaseOrderId: "po-1",
        action: "REJECT",
      }),
    );
    expect(missingReason.status).toBe(400);
    expect(requireVerifiedOrgMember).not.toHaveBeenCalled();

    vi.mocked(requireVerifiedOrgMember).mockResolvedValue(
      makeActor({ permissions: new Set(["PURCHASE_ORDER_APPROVE"]) }),
    );
    const submittedPo = {
      id: "po-1",
      organizationId: "org-a",
      poNumber: "PO-100",
      status: "SUBMITTED",
      approvedByUserId: null,
      approvedAt: null,
    };
    const { tx } = setupDb({
      findUnique: vi.fn(async () => ({ ...submittedPo })),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        ...submittedPo,
        ...data,
      })),
    });
    const ok = await PATCH(
      jsonRequest("PATCH", {
        organizationId: "org-a",
        purchaseOrderId: "po-1",
        action: "APPROVE",
      }),
    );
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.purchaseOrder.status).toBe("APPROVED");
    expect(body.auditLog.action).toBe("APPROVE_PURCHASE_ORDER");
    expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it("PATCH surfaces invalid transitions, cross-tenant 404s, and unauthenticated requests with correct statuses", async () => {
    setupDb();
    const invalid = await PATCH(
      jsonRequest("PATCH", {
        organizationId: "org-a",
        purchaseOrderId: "po-1",
        action: "SEND_TO_SUPPLIER",
      }),
    );
    expect(invalid.status).toBe(409);
    expect(await invalid.json()).toMatchObject({ code: "INVALID_PURCHASE_ORDER_TRANSITION" });

    const crossTenantDb = setupDb({}, { lockRows: [] });
    const notFound = await PATCH(
      jsonRequest("PATCH", {
        organizationId: "org-a",
        purchaseOrderId: "po-other-org",
        action: "SUBMIT_FOR_APPROVAL",
      }),
    );
    expect(notFound.status).toBe(404);
    expect(await notFound.json()).toMatchObject({ code: "PURCHASE_ORDER_NOT_FOUND" });
    expect(crossTenantDb.tx.purchaseOrder.update).not.toHaveBeenCalled();

    vi.mocked(requireVerifiedOrgMember).mockRejectedValue(
      new FinanceAuthError(401, "UNAUTHORIZED", "Session required"),
    );
    const unauthenticated = await PATCH(
      jsonRequest("PATCH", {
        organizationId: "org-a",
        purchaseOrderId: "po-1",
        action: "SUBMIT_FOR_APPROVAL",
      }),
    );
    expect(unauthenticated.status).toBe(401);
  });
});
