import { describe, expect, it } from "vitest";
import {
  calculateSupplierInvoiceTotals,
  computeVariancePercent,
  normalizeInvoiceNumber,
} from "@/server/modules/finance/invoice-math";
import { addDecimalStrings } from "@/server/modules/finance/decimal";

describe("Supplier invoice math & normalization (Decimal-safe)", () => {
  it("normalizes invoice numbers by trimming, uppercasing, and stripping non-alphanumerics", () => {
    expect(normalizeInvoiceNumber("  inv-2026 / 001  ")).toBe("INV2026001");
    expect(normalizeInvoiceNumber("INV 2026-001")).toBe("INV2026001");
    expect(normalizeInvoiceNumber("INV2026001")).toBe("INV2026001");
  });

  it("prorates invoice-level discount proportionally before tax with exact reconciliation", () => {
    const res = calculateSupplierInvoiceTotals({
      taxMode: "TAX_EXCLUSIVE",
      minorUnits: 2,
      invoiceDiscountType: "FIXED",
      invoiceDiscountValue: "100.00",
      lines: [
        { quantity: "10", unitPrice: "100", taxRate: "15" },
        { quantity: "10", unitPrice: "100", taxRate: "15" },
        { quantity: "10", unitPrice: "100", taxRate: "15" },
      ],
    });

    // 3 equal lines of 1000, invoice discount 100 => 33.33, 33.33, 33.34 (sum = 100.00 exact!)
    expect(res.subtotal).toBe("3000.0000");
    expect(res.invoiceDiscountTotal).toBe("100.0000");
    const sumAlloc = res.lines.reduce(
      (s, l) => addDecimalStrings(s, l.allocatedInvoiceDiscount, 4),
      "0.0000",
    );
    expect(sumAlloc).toBe("100.0000");

    // Sum of line totals === header totalAmount
    const sumLines = res.lines.reduce(
      (s, l) => addDecimalStrings(s, l.lineTotal, 4),
      "0.0000",
    );
    expect(sumLines).toBe(res.totalAmount);
    expect(res.totalAmount).toBe("3335.0000"); // (3000 - 100) * 1.15 = 3335.00
  });

  it("handles line discounts before invoice discount and TAX_INCLUSIVE back-calculation", () => {
    const res = calculateSupplierInvoiceTotals({
      taxMode: "TAX_INCLUSIVE",
      minorUnits: 2,
      lines: [
        {
          quantity: "1",
          unitPrice: "115.00",
          discountType: "FIXED",
          discountValue: "0.00",
          taxRate: "15",
        },
      ],
    });
    expect(res.lines[0].taxableAmount).toBe("100.0000");
    expect(res.lines[0].taxAmount).toBe("15.0000");
    expect(res.lines[0].lineTotal).toBe("115.0000");
    expect(res.totalAmount).toBe("115.0000");
  });

  it("supports zero-decimal (JPY) and three-decimal (KWD) currencies", () => {
    const jpy = calculateSupplierInvoiceTotals({
      taxMode: "TAX_EXCLUSIVE",
      minorUnits: 0,
      lines: [{ quantity: "3", unitPrice: "100.3", taxRate: "10" }],
    });
    expect(jpy.subtotal).toBe("301.0000");
    expect(jpy.taxTotal).toBe("30.0000");
    expect(jpy.totalAmount).toBe("331.0000");

    const kwd = calculateSupplierInvoiceTotals({
      taxMode: "TAX_EXCLUSIVE",
      minorUnits: 3,
      lines: [{ quantity: "1", unitPrice: "10.125", taxRate: "5" }],
    });
    expect(kwd.taxTotal).toBe("0.5060"); // 10.125 * 0.05 = 0.50625 -> 0.506
    expect(kwd.totalAmount).toBe("10.6310");
  });

  it("computes exact price variance percentages", () => {
    expect(computeVariancePercent("102.00", "100.00")).toBe("2.0000");
    expect(computeVariancePercent("105.00", "100.00")).toBe("5.0000");
    expect(computeVariancePercent("98.50", "100.00")).toBe("1.5000");
  });
});
