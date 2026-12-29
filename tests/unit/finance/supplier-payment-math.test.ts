import { describe, expect, it } from "vitest";
import { computeAllocationSettlementFx } from "@/server/modules/finance/payment-math";

describe("Phase 5F-4 Supplier Payment FX Math", () => {
  it("computes realized FX gain (>0) when payment rate is lower than invoice rate", () => {
    const res = computeAllocationSettlementFx({
      paymentCurrency: "USD",
      invoiceCurrency: "USD",
      invoiceFxRate: "120.50000000",
      paymentFxRate: "118.25000000",
      paymentCurrencyAmount: "100.0000",
    });

    expect(res.paymentCurrencyAmount).toBe("100.0000");
    expect(res.invoiceCurrencyAmount).toBe("100.0000");
    expect(res.settlementFxRate).toBe("118.25000000");
    expect(res.invoiceBaseAtInvoiceRate).toBe("12050.0000");
    expect(res.invoiceBaseAtPaymentRate).toBe("11825.0000");
    // 12050 - 11825 = +225.0000 gain
    expect(res.realizedFxGainLossBase).toBe("225.0000");
  });

  it("computes realized FX loss (<0) when payment rate is higher than invoice rate", () => {
    const res = computeAllocationSettlementFx({
      paymentCurrency: "USD",
      invoiceCurrency: "USD",
      invoiceFxRate: "120.00000000",
      paymentFxRate: "122.75000000",
      paymentCurrencyAmount: "200.0000",
    });

    expect(res.invoiceBaseAtInvoiceRate).toBe("24000.0000");
    expect(res.invoiceBaseAtPaymentRate).toBe("24550.0000");
    // 24000 - 24550 = -550.0000 loss
    expect(res.realizedFxGainLossBase).toBe("-550.0000");
  });

  it("returns zero FX gain/loss for base-currency same-currency settlements", () => {
    const res = computeAllocationSettlementFx({
      paymentCurrency: "BDT",
      invoiceCurrency: "BDT",
      invoiceFxRate: "1.00000000",
      paymentFxRate: "1.00000000",
      paymentCurrencyAmount: "15432.5500",
    });

    expect(res.invoiceBaseAtInvoiceRate).toBe("15432.5500");
    expect(res.invoiceBaseAtPaymentRate).toBe("15432.5500");
    expect(res.realizedFxGainLossBase).toBe("0.0000");
  });

  it("handles cross-currency allocation with explicit invoiceCurrencyAmount", () => {
    const res = computeAllocationSettlementFx({
      paymentCurrency: "EUR",
      invoiceCurrency: "USD",
      paymentFxRate: "130.00000000", // 1 EUR = 130 BDT
      invoiceFxRate: "120.00000000", // 1 USD = 120 BDT
      paymentCurrencyAmount: "90.0000", // 11,700 BDT paid
      invoiceCurrencyAmount: "100.0000", // 12,000 BDT AP settled
    });

    expect(res.paymentCurrencyAmount).toBe("90.0000");
    expect(res.invoiceCurrencyAmount).toBe("100.0000");
    expect(res.settlementFxRate).toBe("130.00000000");
    expect(res.invoiceBaseAtInvoiceRate).toBe("12000.0000");
    expect(res.invoiceBaseAtPaymentRate).toBe("11700.0000");
    expect(res.realizedFxGainLossBase).toBe("300.0000");
  });

  it("rejects cross-currency allocation without explicit invoiceCurrencyAmount", () => {
    expect(() =>
      computeAllocationSettlementFx({
        paymentCurrency: "EUR",
        invoiceCurrency: "USD",
        paymentFxRate: "130.00000000",
        invoiceFxRate: "120.00000000",
        paymentCurrencyAmount: "90.0000",
      }),
    ).toThrow(/invoiceCurrencyAmount/i);
  });

  it("uses exact ROUND_HALF_UP decimal math without floating-point drift", () => {
    // 0.1 + 0.2 style float trap: 1.005 * 1.0001 -> exact Decimal
    const res = computeAllocationSettlementFx({
      paymentCurrency: "USD",
      invoiceCurrency: "USD",
      invoiceFxRate: "1.00005000",
      paymentFxRate: "1.00001000",
      paymentCurrencyAmount: "3.0000",
    });

    // 3 * 1.00005 = 3.00015 -> HALF_UP to 4 dp = 3.0002
    // 3 * 1.00001 = 3.00003 -> HALF_UP to 4 dp = 3.0000
    expect(res.invoiceBaseAtInvoiceRate).toBe("3.0002");
    expect(res.invoiceBaseAtPaymentRate).toBe("3.0000");
    expect(res.realizedFxGainLossBase).toBe("0.0002");
  });
});
