import { describe, expect, it } from "vitest";
import { createSupplierPaymentDraft, listSupplierPayments } from "@/server/modules/finance/supplier-payment.service";
import { financeActor, noWritePrismaProbe } from "./unavailable-test-helpers";

describe("supplier payment authorization", () => {
  it("enforces read and write permissions before database access", async () => {
    const probe = noWritePrismaProbe();
    await expect(listSupplierPayments(probe.prisma, financeActor([]))).rejects.toMatchObject({ status: 403 });
    await expect(createSupplierPaymentDraft(probe.prisma, financeActor([]), {} as never)).rejects.toMatchObject({ status: 403 });
    expect(probe.writes()).toBe(0);
  });
});
