import { describe, expect, it } from "vitest";
import { listInventoryCostEvents } from "@/server/modules/finance/inventory-costing.service";
import { expectUnavailable, financeActor, noWritePrismaProbe } from "./unavailable-test-helpers";

describe("financial reports deployment gate", () => {
  it("does not return fabricated costing events", async () => {
    const probe = noWritePrismaProbe();
    await expectUnavailable(listInventoryCostEvents(probe.prisma, financeActor(["INVENTORY_COST_READ"])), probe.writes);
  });

  it("retains read permission enforcement", async () => {
    const probe = noWritePrismaProbe();
    await expect(listInventoryCostEvents(probe.prisma, financeActor([]))).rejects.toMatchObject({ status: 403 });
    expect(probe.writes()).toBe(0);
  });
});
