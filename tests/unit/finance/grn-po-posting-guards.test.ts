import { describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import { postGrnToCostLayers } from "@/server/modules/finance/inventory-costing.service";

const actor: VerifiedFinanceActor = {
  userId: "owner-a",
  email: "owner@example.invalid",
  name: "Owner",
  organizationId: "org-a",
  membershipId: "membership-a",
  roleKeys: ["OWNER"],
  permissions: new Set(["INVENTORY_COST_WRITE"]),
  isReadOnly: false,
};

describe("GRN costing deployment gate", () => {
  it("returns unavailable without changing GRN or inventory records", async () => {
    let writes = 0;
    const prisma = { $transaction: () => { writes += 1; }, $executeRaw: () => { writes += 1; } } as unknown as PrismaClient;
    await expect(postGrnToCostLayers(prisma, actor, "grn-a")).rejects.toMatchObject({ status: 503, code: "SERVICE_UNAVAILABLE" });
    expect(writes).toBe(0);
  });

  it("preserves inventory-cost write authorization", async () => {
    const prisma = {} as unknown as PrismaClient;
    await expect(postGrnToCostLayers(prisma, { ...actor, permissions: new Set() }, "grn-a")).rejects.toMatchObject({ status: 403 });
  });
});
