import { describe, expect, it } from "vitest";
import { createStockTransfer } from "@/server/modules/finance/inventory-costing.service";
import { expectUnavailable, financeActor, noWritePrismaProbe } from "./unavailable-test-helpers";

describe("finance precheck deployment gate", () => {
  it("does not create a transfer while the costing-backed workflow is unavailable", async () => {
    const probe = noWritePrismaProbe();
    const actor = financeActor(["STOCK_TRANSFER_WRITE"]);
    await expectUnavailable(createStockTransfer(probe.prisma, actor, {}), probe.writes);
  });

  it("does not allow a read-only actor to reach the unavailable operation", async () => {
    const probe = noWritePrismaProbe();
    const actor = { ...financeActor(["STOCK_TRANSFER_WRITE"]), isReadOnly: true };
    await expect(createStockTransfer(probe.prisma, actor, {})).rejects.toMatchObject({ status: 403 });
    expect(probe.writes()).toBe(0);
  });
});
