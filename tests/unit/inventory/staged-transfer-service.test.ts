import { describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import { submitStockTransfer } from "@/server/modules/finance/inventory-costing.service";

const actor: VerifiedFinanceActor = {
  userId: "user-a",
  email: "a@example.invalid",
  name: "A",
  organizationId: "org-a",
  membershipId: "membership-a",
  roleKeys: ["INVENTORY_MANAGER"],
  permissions: new Set(["STOCK_TRANSFER_WRITE"]),
  isReadOnly: false,
};

describe("staged stock transfer deployment gate", () => {
  it("returns 503 after permission checks and makes no database calls", async () => {
    let writes = 0;
    const prisma = { $transaction: () => { writes += 1; } } as unknown as PrismaClient;
    await expect(submitStockTransfer(prisma, actor, "transfer-a")).rejects.toMatchObject({ status: 503, code: "SERVICE_UNAVAILABLE" });
    expect(writes).toBe(0);
  });

  it("keeps transfer authorization ahead of the unavailable result", async () => {
    const prisma = {} as unknown as PrismaClient;
    await expect(submitStockTransfer(prisma, { ...actor, permissions: new Set() }, "transfer-a")).rejects.toMatchObject({ status: 403 });
  });
});
