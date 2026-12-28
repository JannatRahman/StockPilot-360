import { describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { PurchaseOrderStatus } from "@/generated/prisma/enums";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import {
  transitionPurchaseOrder,
  type PurchaseOrderTransitionAction,
} from "@/server/modules/approvals/purchase-order.service";

interface FakePo {
  id: string;
  organizationId: string;
  poNumber: string;
  status: PurchaseOrderStatus;
  createdByUserId: string;
  approvedByUserId: string | null;
  approvedAt: Date | null;
  updatedAt: Date;
}

interface FakeAudit {
  id: string;
  organizationId: string;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  status: string;
  reason: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

function makeActor(overrides: Partial<VerifiedFinanceActor> = {}): VerifiedFinanceActor {
  return {
    userId: "user-writer",
    email: "writer@example.com",
    name: "Procurement Writer",
    organizationId: "org-a",
    membershipId: "mem-writer",
    roleKeys: ["PROCUREMENT_OFFICER"],
    permissions: new Set(["PURCHASE_ORDER_WRITE"]),
    isReadOnly: false,
    ...overrides,
  };
}

function makePo(id: string, status: PurchaseOrderStatus = "DRAFT", organizationId = "org-a"): FakePo {
  return {
    id,
    organizationId,
    poNumber: `PO-${id}`,
    status,
    createdByUserId: "user-writer",
    approvedByUserId: null,
    approvedAt: null,
    updatedAt: new Date("2026-12-20T00:00:00.000Z"),
  };
}

function createFakePrisma(initial: FakePo[]) {
  const rows = new Map<string, FakePo>();
  for (const po of initial) rows.set(`${po.organizationId}::${po.id}`, { ...po });
  const auditLogs: FakeAudit[] = [];
  const locks = new Map<string, Promise<void>>();
  let txCount = 0;
  let auditSeq = 0;

  async function acquireLock(key: string): Promise<() => void> {
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const previous = locks.get(key) ?? Promise.resolve();
    locks.set(key, previous.then(() => current));
    await previous;
    return release;
  }

  const $transaction = async (fn: (tx: unknown) => Promise<unknown>) => {
    txCount += 1;
    const releases: Array<() => void> = [];
    const tx = {
      $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
        const sql = Array.from(strings).join(" ");
        if (!sql.includes('"PurchaseOrder"')) {
          throw new Error(`Unexpected raw query in fake prisma: ${sql}`);
        }
        const orgId = String(values[0]);
        const poId = String(values[1]);
        const release = await acquireLock(`${orgId}:${poId}`);
        releases.push(release);
        const found = rows.get(`${orgId}::${poId}`);
        return found ? [{ id: found.id }] : [];
      },
      purchaseOrder: {
        findUnique: async (args: {
          where: { organizationId_id: { organizationId: string; id: string } };
        }) => {
          const key = `${args.where.organizationId_id.organizationId}::${args.where.organizationId_id.id}`;
          const found = rows.get(key);
          return found ? { ...found } : null;
        },
        update: async (args: {
          where: { organizationId_id: { organizationId: string; id: string } };
          data: Partial<Pick<FakePo, "status" | "approvedByUserId" | "approvedAt">>;
        }) => {
          const key = `${args.where.organizationId_id.organizationId}::${args.where.organizationId_id.id}`;
          const current = rows.get(key);
          if (!current) throw new Error("Record to update not found");
          const next: FakePo = {
            ...current,
            ...args.data,
            updatedAt: new Date(),
          };
          rows.set(key, next);
          return { ...next };
        },
      },
      auditLog: {
        create: async (args: {
          data: Omit<FakeAudit, "id" | "createdAt">;
        }) => {
          auditSeq += 1;
          const log: FakeAudit = {
            ...args.data,
            id: `audit-${auditSeq}`,
            metadata: { ...args.data.metadata },
            createdAt: new Date(),
          };
          auditLogs.push(log);
          return log;
        },
      },
    };
    try {
      return await fn(tx);
    } finally {
      for (const release of releases.reverse()) release();
    }
  };

  return {
    prisma: { $transaction } as unknown as PrismaClient,
    auditLogs,
    getTransactionCount: () => txCount,
    getPo: (id: string, organizationId = "org-a") => rows.get(`${organizationId}::${id}`),
  };
}

describe("transitionPurchaseOrder", () => {
  it("persists DRAFT -> SUBMITTED -> APPROVED -> SENT_TO_SUPPLIER with actor and audit history", async () => {
    const db = createFakePrisma([makePo("po-1")]);
    const writer = makeActor();
    const approver = makeActor({
      userId: "user-approver",
      name: "Finance Approver",
      roleKeys: ["OWNER"],
      permissions: new Set(["PURCHASE_ORDER_WRITE", "PURCHASE_ORDER_APPROVE"]),
    });

    const submitted = await transitionPurchaseOrder(db.prisma, writer, "po-1", {
      action: "SUBMIT_FOR_APPROVAL",
    });
    expect(submitted.purchaseOrder.status).toBe("SUBMITTED");

    const approved = await transitionPurchaseOrder(db.prisma, approver, "po-1", {
      action: "APPROVE",
    });
    expect(approved.purchaseOrder.status).toBe("APPROVED");
    expect(approved.purchaseOrder.approvedByUserId).toBe("user-approver");
    expect(approved.purchaseOrder.approvedAt).toBeInstanceOf(Date);

    const sent = await transitionPurchaseOrder(db.prisma, writer, "po-1", {
      action: "SEND_TO_SUPPLIER",
    });
    expect(sent.purchaseOrder.status).toBe("SENT_TO_SUPPLIER");
    expect(sent.purchaseOrder.approvedByUserId).toBe("user-approver");

    expect(db.auditLogs.map((log) => [log.action, log.actorUserId, log.resourceId])).toEqual([
      ["SUBMIT_PURCHASE_ORDER_FOR_APPROVAL", "user-writer", "po-1"],
      ["APPROVE_PURCHASE_ORDER", "user-approver", "po-1"],
      ["SEND_PURCHASE_ORDER_TO_SUPPLIER", "user-writer", "po-1"],
    ]);
    expect(db.auditLogs[1].metadata).toMatchObject({
      poNumber: "PO-po-1",
      fromStatus: "SUBMITTED",
      toStatus: "APPROVED",
    });
    expect(db.auditLogs[1].createdAt).toBeInstanceOf(Date);
  });

  it("rejects back to DRAFT only with a non-empty reason and clears approver fields", async () => {
    const db = createFakePrisma([makePo("po-1", "SUBMITTED")]);
    const approver = makeActor({
      userId: "user-approver",
      permissions: new Set(["PURCHASE_ORDER_APPROVE"]),
    });

    await expect(
      transitionPurchaseOrder(db.prisma, approver, "po-1", { action: "REJECT", reason: "   " }),
    ).rejects.toMatchObject({ status: 400, code: "REJECTION_REASON_REQUIRED" });
    expect(db.getTransactionCount()).toBe(0);

    const rejected = await transitionPurchaseOrder(db.prisma, approver, "po-1", {
      action: "REJECT",
      reason: "  Missing delivery schedule  ",
    });
    expect(rejected.purchaseOrder.status).toBe("DRAFT");
    expect(rejected.purchaseOrder.approvedByUserId).toBeNull();
    expect(rejected.purchaseOrder.approvedAt).toBeNull();
    expect(db.auditLogs).toHaveLength(1);
    expect(db.auditLogs[0]).toMatchObject({
      action: "REJECT_PURCHASE_ORDER",
      reason: "Missing delivery schedule",
      actorUserId: "user-approver",
    });
    expect(db.auditLogs[0].metadata).toMatchObject({ fromStatus: "SUBMITTED", toStatus: "DRAFT" });
  });

  it("cancels only DRAFT or SUBMITTED purchase orders and treats CANCELLED as terminal", async () => {
    const db = createFakePrisma([
      makePo("draft-1", "DRAFT"),
      makePo("sub-1", "SUBMITTED"),
      makePo("app-1", "APPROVED"),
      makePo("sent-1", "SENT_TO_SUPPLIER"),
    ]);
    const writer = makeActor();

    await expect(
      transitionPurchaseOrder(db.prisma, writer, "draft-1", { action: "CANCEL" }),
    ).resolves.toMatchObject({ purchaseOrder: { status: "CANCELLED" } });
    await expect(
      transitionPurchaseOrder(db.prisma, writer, "sub-1", { action: "CANCEL" }),
    ).resolves.toMatchObject({ purchaseOrder: { status: "CANCELLED" } });

    for (const id of ["app-1", "sent-1"]) {
      await expect(
        transitionPurchaseOrder(db.prisma, writer, id, { action: "CANCEL" }),
      ).rejects.toMatchObject({ status: 409, code: "INVALID_PURCHASE_ORDER_TRANSITION" });
    }

    const actions: PurchaseOrderTransitionAction[] = [
      "SUBMIT_FOR_APPROVAL",
      "APPROVE",
      "REJECT",
      "SEND_TO_SUPPLIER",
      "CANCEL",
    ];
    for (const action of actions) {
      await expect(
        transitionPurchaseOrder(db.prisma, writer, "draft-1", { action, reason: "r" }),
      ).rejects.toMatchObject({ status: action === "REJECT" || action === "APPROVE" ? 403 : 409 });
    }
    expect(db.getPo("draft-1")?.status).toBe("CANCELLED");
  });

  it("enforces discrete write/approve permissions and blocks read-only roles before opening a transaction", async () => {
    const db = createFakePrisma([
      makePo("p1", "DRAFT"),
      makePo("p2", "SUBMITTED"),
      makePo("p3", "APPROVED"),
      makePo("p4", "DRAFT"),
      makePo("p5", "SUBMITTED"),
    ]);
    const writer = makeActor({ permissions: new Set(["PURCHASE_ORDER_WRITE"]) });
    const approver = makeActor({ permissions: new Set(["PURCHASE_ORDER_APPROVE"]) });

    await expect(
      transitionPurchaseOrder(db.prisma, writer, "p2", { action: "APPROVE" }),
    ).rejects.toMatchObject({ status: 403, code: "PERMISSION_DENIED" });
    await expect(
      transitionPurchaseOrder(db.prisma, writer, "p2", { action: "REJECT", reason: "no" }),
    ).rejects.toMatchObject({ status: 403, code: "PERMISSION_DENIED" });
    await expect(
      transitionPurchaseOrder(db.prisma, approver, "p1", { action: "SUBMIT_FOR_APPROVAL" }),
    ).rejects.toMatchObject({ status: 403, code: "PERMISSION_DENIED" });
    await expect(
      transitionPurchaseOrder(db.prisma, approver, "p3", { action: "SEND_TO_SUPPLIER" }),
    ).rejects.toMatchObject({ status: 403, code: "PERMISSION_DENIED" });
    await expect(
      transitionPurchaseOrder(db.prisma, approver, "p4", { action: "CANCEL" }),
    ).rejects.toMatchObject({ status: 403, code: "PERMISSION_DENIED" });

    for (const role of ["VIEWER", "AUDITOR"]) {
      const misconfigured = makeActor({
        roleKeys: [role],
        isReadOnly: true,
        permissions: new Set(["PURCHASE_ORDER_WRITE", "PURCHASE_ORDER_APPROVE"]),
      });
      for (const action of [
        "SUBMIT_FOR_APPROVAL",
        "APPROVE",
        "SEND_TO_SUPPLIER",
        "CANCEL",
      ] as const) {
        await expect(
          transitionPurchaseOrder(db.prisma, misconfigured, "p5", { action }),
        ).rejects.toMatchObject({ status: 403, code: "READ_ONLY_ROLE_FORBIDDEN" });
      }
      await expect(
        transitionPurchaseOrder(db.prisma, misconfigured, "p5", { action: "REJECT", reason: "x" }),
      ).rejects.toMatchObject({ status: 403, code: "READ_ONLY_ROLE_FORBIDDEN" });
    }

    expect(db.getTransactionCount()).toBe(0);
    expect(db.auditLogs).toHaveLength(0);
  });

  it("rejects cross-tenant access with 404 without writing updates or audit rows", async () => {
    const db = createFakePrisma([makePo("po-1", "DRAFT", "org-b")]);
    const writer = makeActor({ organizationId: "org-a" });

    await expect(
      transitionPurchaseOrder(db.prisma, writer, "po-1", { action: "SUBMIT_FOR_APPROVAL" }),
    ).rejects.toMatchObject({ status: 404, code: "PURCHASE_ORDER_NOT_FOUND" });
    await expect(
      transitionPurchaseOrder(db.prisma, writer, "missing-po", { action: "CANCEL" }),
    ).rejects.toMatchObject({ status: 404, code: "PURCHASE_ORDER_NOT_FOUND" });
    expect(db.getPo("po-1", "org-b")?.status).toBe("DRAFT");
    expect(db.auditLogs).toHaveLength(0);
  });

  it("serializes concurrent approve/reject decisions so exactly one commits with one audit entry", async () => {
    const db = createFakePrisma([makePo("po-race", "SUBMITTED")]);
    const approver = makeActor({
      userId: "approver-1",
      permissions: new Set(["PURCHASE_ORDER_APPROVE"]),
    });

    const results = await Promise.allSettled([
      transitionPurchaseOrder(db.prisma, approver, "po-race", { action: "APPROVE" }),
      transitionPurchaseOrder(db.prisma, approver, "po-race", { action: "REJECT", reason: "Race reject" }),
      transitionPurchaseOrder(db.prisma, approver, "po-race", { action: "APPROVE" }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(2);
    for (const failure of rejected) {
      if (failure.status === "rejected") {
        expect(failure.reason).toMatchObject({ status: 409, code: "INVALID_PURCHASE_ORDER_TRANSITION" });
      }
    }
    expect(db.auditLogs).toHaveLength(1);
    expect(["APPROVE_PURCHASE_ORDER", "REJECT_PURCHASE_ORDER"]).toContain(db.auditLogs[0].action);
  });
});
