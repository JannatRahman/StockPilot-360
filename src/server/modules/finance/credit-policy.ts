import {
  formatScaledDecimal,
  parseScaledDecimal,
} from "./decimal";

export type OverCreditPolicy = "REJECT_OVER_CREDIT" | "CAP_AND_CREATE_CREDIT";

export class CreditPolicyError extends Error {
  readonly status = 422;
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "CreditPolicyError";
    this.code = code;
  }
}

export interface CreditNoteApplicationResult {
  adjustmentType: "CREDIT_NOTE" | "DEBIT_NOTE";
  requestedAmount: string;
  appliedToInvoice: string;
  excessSupplierCredit: string;
  previousOutstanding: string;
  newOutstandingAmount: string;
  previousDebitAdjustmentTotal: string;
  newDebitAdjustmentTotal: string;
  previousCreditAdjustmentTotal: string;
  newCreditAdjustmentTotal: string;
  policyApplied: OverCreditPolicy | "DEBIT_INCREASES_AP";
}

/**
 * Computes Decimal-safe SupplierInvoiceAdjustment impact while strictly preserving:
 * - DEBIT_NOTE increases AP liability (+amount)
 * - CREDIT_NOTE decreases AP liability (-amount)
 * - outstandingAmount NEVER becomes negative (matches DB chk_invoice_amounts_nonneg)
 * - Any over-credit is either rejected (422) or explicitly split into excessSupplierCredit
 */
export function calculateInvoiceAdjustmentImpact(input: {
  adjustmentType: "DEBIT_NOTE" | "CREDIT_NOTE";
  amount: string;
  currentOutstanding: string;
  currentDebitAdjustmentTotal: string;
  currentCreditAdjustmentTotal: string;
  overCreditPolicy?: OverCreditPolicy;
  scale?: number;
}): CreditNoteApplicationResult {
  const scale = input.scale ?? 4;
  const zero = BigInt(0);
  const amount = parseScaledDecimal(input.amount, scale);
  const outstanding = parseScaledDecimal(input.currentOutstanding, scale);
  const debitTotal = parseScaledDecimal(input.currentDebitAdjustmentTotal, scale);
  const creditTotal = parseScaledDecimal(input.currentCreditAdjustmentTotal, scale);

  if (amount <= zero) {
    throw new CreditPolicyError(
      "INVALID_ADJUSTMENT_AMOUNT",
      "Adjustment amount must be strictly greater than zero.",
    );
  }
  if (outstanding < zero) {
    throw new CreditPolicyError(
      "INVALID_OUTSTANDING_BALANCE",
      "Current invoice outstanding balance cannot be negative.",
    );
  }

  if (input.adjustmentType === "DEBIT_NOTE") {
    return {
      adjustmentType: "DEBIT_NOTE",
      requestedAmount: formatScaledDecimal(amount, scale),
      appliedToInvoice: formatScaledDecimal(amount, scale),
      excessSupplierCredit: formatScaledDecimal(zero, scale),
      previousOutstanding: formatScaledDecimal(outstanding, scale),
      newOutstandingAmount: formatScaledDecimal(outstanding + amount, scale),
      previousDebitAdjustmentTotal: formatScaledDecimal(debitTotal, scale),
      newDebitAdjustmentTotal: formatScaledDecimal(debitTotal + amount, scale),
      previousCreditAdjustmentTotal: formatScaledDecimal(creditTotal, scale),
      newCreditAdjustmentTotal: formatScaledDecimal(creditTotal, scale),
      policyApplied: "DEBIT_INCREASES_AP",
    };
  }

  // CREDIT_NOTE reduces AP liability
  const policy: OverCreditPolicy = input.overCreditPolicy ?? "REJECT_OVER_CREDIT";
  if (amount > outstanding) {
    if (policy === "REJECT_OVER_CREDIT") {
      throw new CreditPolicyError(
        "OVER_CREDIT_NOT_ALLOWED",
        `Credit note amount (${formatScaledDecimal(amount, scale)}) exceeds unpaid invoice balance (${formatScaledDecimal(outstanding, scale)}). Choose CAP_AND_CREATE_CREDIT to record the excess as an unapplied supplier credit.`,
      );
    }

    const applied = outstanding;
    const excess = amount - outstanding;
    return {
      adjustmentType: "CREDIT_NOTE",
      requestedAmount: formatScaledDecimal(amount, scale),
      appliedToInvoice: formatScaledDecimal(applied, scale),
      excessSupplierCredit: formatScaledDecimal(excess, scale),
      previousOutstanding: formatScaledDecimal(outstanding, scale),
      newOutstandingAmount: formatScaledDecimal(zero, scale),
      previousDebitAdjustmentTotal: formatScaledDecimal(debitTotal, scale),
      newDebitAdjustmentTotal: formatScaledDecimal(debitTotal, scale),
      previousCreditAdjustmentTotal: formatScaledDecimal(creditTotal, scale),
      newCreditAdjustmentTotal: formatScaledDecimal(creditTotal + applied, scale),
      policyApplied: "CAP_AND_CREATE_CREDIT",
    };
  }

  return {
    adjustmentType: "CREDIT_NOTE",
    requestedAmount: formatScaledDecimal(amount, scale),
    appliedToInvoice: formatScaledDecimal(amount, scale),
    excessSupplierCredit: formatScaledDecimal(zero, scale),
    previousOutstanding: formatScaledDecimal(outstanding, scale),
    newOutstandingAmount: formatScaledDecimal(outstanding - amount, scale),
    previousDebitAdjustmentTotal: formatScaledDecimal(debitTotal, scale),
    newDebitAdjustmentTotal: formatScaledDecimal(debitTotal, scale),
    previousCreditAdjustmentTotal: formatScaledDecimal(creditTotal, scale),
    newCreditAdjustmentTotal: formatScaledDecimal(creditTotal + amount, scale),
    policyApplied: policy,
  };
}
