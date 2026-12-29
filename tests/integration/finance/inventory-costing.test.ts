import { describe, expect, it } from "vitest";
import { createOpeningInventoryCostLayer, listInventoryCostLayers } from "@/server/modules/finance/inventory-costing.service";
import { expectUnavailable, financeActor, noWritePrismaProbe } from "./unavailable-test-helpers";

describe("inventory costing deployment gate", () => {
  it("keeps costing reads explicitly unavailable and performs no writes", async () => {
    const probe = noWritePrismaProbe();
    await expectUnavailable(listInventoryCostLayers(probe.prisma, financeActor(["INVENTORY_COST_READ"])), probe.writes);
  });

  it("keeps opening valuation unavailable and permission protected", async () => {
    const probe = noWritePrismaProbe();
    await expect(createOpeningInventoryCostLayer(probe.prisma, financeActor([]), {})).rejects.toMatchObject({ status: 403 });
    await expectUnavailable(createOpeningInventoryCostLayer(probe.prisma, financeActor(["INVENTORY_COST_WRITE"]), {}), probe.writes);
  });
});
