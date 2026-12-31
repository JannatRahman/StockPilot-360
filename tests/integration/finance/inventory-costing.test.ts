import { describe, expect, it } from "vitest";
import { listInventoryCostLayers } from "@/server/modules/finance/inventory-costing.service";
import { expectUnavailable, financeActor, noWritePrismaProbe } from "./unavailable-test-helpers";

describe("inventory costing deployment gate", () => {
  it("keeps costing reads explicitly unavailable and performs no writes", async () => {
    const probe = noWritePrismaProbe();
    await expectUnavailable(listInventoryCostLayers(probe.prisma, financeActor(["INVENTORY_COST_READ"])), probe.writes);
  });

  it("keeps costing read authorization enforced", async () => {
    const probe = noWritePrismaProbe();
    await expect(listInventoryCostLayers(probe.prisma, financeActor([]))).rejects.toMatchObject({ status: 403 });
    expect(probe.writes()).toBe(0);
  });
});
