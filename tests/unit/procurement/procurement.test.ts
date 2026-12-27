import { describe, expect, it } from "vitest";
import {
  calculateSupplierInvoiceTotals,
  computeVariancePercent,
  normalizeInvoiceNumber,
} from "@/server/modules/finance/invoice-math";
import {
  createLandedCostDocumentSchema,
  createSupplierInvoiceSchema,
} from "@/server/modules/finance/schemas";

describe("Procurement & Supplier Invoice Math / Validation", () => {
  it("normalizes duplicate invoice numbers consistently", () => {
    expect(normalizeInvoiceNumber("  inv -  001  ")).toBe(
      normalizeInvoiceNumber("INV-001"),
    );
    expect(normalizeInvoiceNumber("abc/12")).toBe("ABC12");
  });

  it("calculates TAX_INCLUSIVE totals so net + tax equals gross exactly", () => {
    const totals = calculateSupplierInvoiceTotals({
      taxMode: "TAX_INCLUSIVE",
      lines: [
        { quantity: "1", unitPrice: "115.000000", taxRate: "15" },
      ],
    });
    expect(totals.totalAmount).toBe("115.0000");
    expect(totals.taxTotal).toBe("15.0000");
    expect(totals.subtotal).toBe("115.0000");
  });

  it("computes price variance percentages deterministically", () => {
    expect(computeVariancePercent("102.000000", "100.000000")).toBe("2.0000");
    expect(computeVariancePercent("98.000000", "100.000000")).toBe("2.0000");
  });

  it("validates invoice and landed-cost payloads strictly via Zod", () => {
    const badInvoice = createSupplierInvoiceSchema.safeParse({
      organizationId: "org-1",
      supplierId: "sup-1",
      invoiceNumber: "INV-1",
      currencyCode: "US", // invalid 2-letter currency
      invoiceDate: "2026-12-01",
      dueDate: "2026-12-15",
      items: [],
    });
    expect(badInvoice.success).toBe(false);

    const goodLanded = createLandedCostDocumentSchema.safeParse({
      organizationId: "org-1",
      documentNumber: "LC-1",
      costType: "CUSTOMS_DUTY",
      allocationMethod: "WEIGHT",
      currencyCode: "bdt",
      totalAmount: "500.00",
      documentDate: "2026-12-01",
    });
    expect(goodLanded.success).toBe(true);
    if (goodLanded.success) {
      expect(goodLanded.data.currencyCode).toBe("BDT");
    }
  });
});
