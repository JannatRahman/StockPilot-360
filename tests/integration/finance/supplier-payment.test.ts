import { describe, expect, it } from "vitest";
import { createSupplierPaymentDraft, listSupplierPayments } from "@/server/modules/finance/supplier-payment.service";
import { expectUnavailable, financeActor, noWritePrismaProbe } from "./unavailable-test-helpers";

describe("supplier payment deployment gate", () => {
  it("does not return payment data or write while unavailable", async () => {
    const probe = noWritePrismaProbe();
    await expectUnavailable(listSupplierPayments(probe.prisma, financeActor(["SUPPLIER_PAYMENT_READ"])), probe.writes);
  });

  it("checks mutation permission before returning unavailable", async () => {
    const probe = noWritePrismaProbe();
    await expect(createSupplierPaymentDraft(probe.prisma, financeActor([]), {})).rejects.toMatchObject({ status: 403 });
    await expectUnavailable(createSupplierPaymentDraft(probe.prisma, financeActor(["SUPPLIER_PAYMENT_WRITE"]), {}), probe.writes);
  });
});
