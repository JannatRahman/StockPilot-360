import { describe, expect, it } from "vitest";
import { createSupplierInvoice, listSupplierInvoices } from "@/server/modules/finance/supplier-invoice.service";
import { financeActor, noWritePrismaProbe } from "./unavailable-test-helpers";

describe("supplier invoice authorization", () => {
  it("enforces read and write permissions before database access", async () => {
    const probe = noWritePrismaProbe();
    await expect(listSupplierInvoices(probe.prisma, financeActor([]))).rejects.toMatchObject({ status: 403 });
    await expect(createSupplierInvoice(probe.prisma, financeActor([]), {} as never)).rejects.toMatchObject({ status: 403 });
    expect(probe.writes()).toBe(0);
  });
});
