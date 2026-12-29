import {
  multiplyDecimalStringsHalfUp,
  subtractDecimalStrings,
} from "./decimal";

export interface SettlementFxResult {
  paymentCurrencyAmount: string;
  invoiceCurrencyAmount: string;
  settlementFxRate: string;
  invoiceBaseAtInvoiceRate: string;
  invoiceBaseAtPaymentRate: string;
  realizedFxGainLossBase: string;
}

/**
 * Computes exact Decimal-safe settlement amounts & realized FX gain/loss.
 * Convention (matches Phase 5F-1 policy):
 *   1 transactionCurrency = fxRate baseCurrency
 *   realizedFxGainLossBase = invoiceBaseAtInvoiceRate - invoiceBaseAtPaymentRate
 *     > 0 => FX Gain (paid less base currency than booked AP liability)
 *     < 0 => FX Loss (paid more base currency than booked AP liability)
 */
export function computeAllocationSettlementFx(input: {
  paymentCurrency: string;
  invoiceCurrency: string;
  paymentFxRate: string; // paymentCurrency -> baseCurrency
  invoiceFxRate: string; // invoiceCurrency -> baseCurrency
  paymentCurrencyAmount: string;
  invoiceCurrencyAmount?: string;
}): SettlementFxResult {
  const payCur = input.paymentCurrency.toUpperCase();
  const invCur = input.invoiceCurrency.toUpperCase();

  let invoiceCurrencyAmount: string;
  let settlementFxRate: string;

  if (payCur === invCur) {
    invoiceCurrencyAmount = input.paymentCurrencyAmount;
    settlementFxRate = input.paymentFxRate;
  } else {
    if (!input.invoiceCurrencyAmount) {
      throw new Error(
        `Cross-currency allocation (${payCur}→${invCur}) requires explicit invoiceCurrencyAmount.`,
      );
    }
    invoiceCurrencyAmount = input.invoiceCurrencyAmount;
    settlementFxRate = input.paymentFxRate;
  }

  const invoiceBaseAtInvoiceRate = multiplyDecimalStringsHalfUp(
    invoiceCurrencyAmount,
    input.invoiceFxRate,
    4,
    8,
    4,
  );
  const invoiceBaseAtPaymentRate = multiplyDecimalStringsHalfUp(
    input.paymentCurrencyAmount,
    input.paymentFxRate,
    4,
    8,
    4,
  );
  const realizedFxGainLossBase = subtractDecimalStrings(
    invoiceBaseAtInvoiceRate,
    invoiceBaseAtPaymentRate,
    4,
  );

  return {
    paymentCurrencyAmount: input.paymentCurrencyAmount,
    invoiceCurrencyAmount,
    settlementFxRate,
    invoiceBaseAtInvoiceRate,
    invoiceBaseAtPaymentRate,
    realizedFxGainLossBase,
  };
}
