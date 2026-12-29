import { describe, expect, it } from "vitest";
import { dispatchFulfillmentWithFifoCogs } from "@/server/modules/finance/inventory-costing.service";
import { expectUnavailable, financeActor, noWritePrismaProbe } from "./unavailable-test-helpers";

describe("finance workflow deployment gate", () => {
  it("does not post or fabricate a fulfillment costing result", async () => {
    const probe = noWritePrismaProbe();
    await expectUnavailable(dispatchFulfillmentWithFifoCogs(probe.prisma, financeActor(["SALES_FULFILLMENT_WRITE"]), {}), probe.writes);
  });

  it("preserves the fulfillment permission check", async () => {
    const probe = noWritePrismaProbe();
    await expect(dispatchFulfillmentWithFifoCogs(probe.prisma, financeActor([]), {})).rejects.toMatchObject({ status: 403 });
    expect(probe.writes()).toBe(0);
  });
});
