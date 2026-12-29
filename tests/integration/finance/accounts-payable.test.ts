import { describe, expect, it } from "vitest";
import { getUnallocatedSupplierCredits } from "@/server/modules/finance/supplier-payment.service";
import { expectUnavailable, financeActor, noWritePrismaProbe } from "./unavailable-test-helpers";

describe("accounts payable deployment gate", () => {
  it("returns unavailable after permission checks without writing", async () => {
    const probe = noWritePrismaProbe();
    await expectUnavailable(getUnallocatedSupplierCredits(probe.prisma, financeActor(["SUPPLIER_PAYMENT_READ"])), probe.writes);
  });

  it("keeps the permission check ahead of the unavailable response", async () => {
    const probe = noWritePrismaProbe();
    await expect(getUnallocatedSupplierCredits(probe.prisma, financeActor([]))).rejects.toMatchObject({ status: 403, code: "PERMISSION_DENIED" });
    expect(probe.writes()).toBe(0);
  });
});
