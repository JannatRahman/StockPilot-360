import { describe, expect, it } from "vitest";
import { getUnallocatedSupplierCredits } from "@/server/modules/finance/supplier-payment.service";
import { financeActor, noWritePrismaProbe } from "./unavailable-test-helpers";

describe("accounts payable authorization", () => {
  it("keeps the permission check ahead of database access", async () => {
    const probe = noWritePrismaProbe();
    await expect(getUnallocatedSupplierCredits(probe.prisma, financeActor([]))).rejects.toMatchObject({ status: 403, code: "PERMISSION_DENIED" });
    expect(probe.writes()).toBe(0);
  });
});
