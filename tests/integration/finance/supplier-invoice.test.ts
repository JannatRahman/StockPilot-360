import { describe, expect, it } from "vitest";
import { createSupplierInvoice, listSupplierInvoices } from "@/server/modules/finance/supplier-invoice.service";
import { expectUnavailable, financeActor, noWritePrismaProbe } from "./unavailable-test-helpers";

describe("supplier invoice deployment gate", () => {
  it("does not return invoice data or write while unavailable", async () => {
    const probe = noWritePrismaProbe();
    await expectUnavailable(listSupplierInvoices(probe.prisma, financeActor(["SUPPLIER_INVOICE_READ"])), probe.writes);
  });

  it("checks mutation permission before returning unavailable", async () => {
    const probe = noWritePrismaProbe();
    await expect(createSupplierInvoice(probe.prisma, financeActor([]), {})).rejects.toMatchObject({ status: 403 });
    await expectUnavailable(createSupplierInvoice(probe.prisma, financeActor(["SUPPLIER_INVOICE_WRITE"]), {}), probe.writes);
  });
});
