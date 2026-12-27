import {
  formatScaledDecimal,
  parseScaledDecimal,
} from "./decimal";

export type TaxModeInput = "TAX_EXCLUSIVE" | "TAX_INCLUSIVE";
export type DiscountTypeInput = "FIXED" | "PERCENTAGE";

export interface InvoiceLineCalculationInput {
  quantity: string;
  unitPrice: string;
  discountType?: DiscountTypeInput | null;
  discountValue?: string | null;
  taxRate?: string;
}

export interface CalculatedInvoiceLine {
  grossAmount: string;
  lineDiscountAmount: string;
  allocatedInvoiceDiscount: string;
  taxableAmount: string;
  taxAmount: string;
  lineTotal: string;
}

export interface CalculatedInvoiceTotals {
  subtotal: string;
  lineDiscountTotal: string;
  invoiceDiscountTotal: string;
  taxTotal: string;
  totalAmount: string;
  lines: CalculatedInvoiceLine[];
}

/**
 * Normalizes supplier invoice numbers for duplicate detection ONLY.
 * Preserves the original display string separately on SupplierInvoice.invoiceNumber.
 * Example: " inv-2026 / 001 " -> "INV2026001"
 */
export function normalizeInvoiceNumber(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator === BigInt(0)) return BigInt(0);
  const negative = (numerator < BigInt(0)) !== (denominator < BigInt(0));
  const absN = numerator < BigInt(0) ? -numerator : numerator;
  const absD = denominator < BigInt(0) ? -denominator : denominator;
  let q = absN / absD;
  const r = absN % absD;
  if (r * BigInt(2) >= absD) q += BigInt(1);
  return negative ? -q : q;
}

function roundToMinorScale(valueScale4: bigint, minorUnits: number): bigint {
  if (minorUnits >= 4) return valueScale4;
  const factor = BigInt(10) ** BigInt(4 - minorUnits);
  return roundHalfUpDiv(valueScale4, factor) * factor;
}

/**
 * Decimal-safe supplier invoice calculation engine:
 * - Zero JS floating point arithmetic (uses BigInt fixed-point scale=4).
 * - Supports line-level discounts (FIXED / PERCENTAGE).
 * - Prorates invoice-level discount proportionally across lines AFTER line discounts,
 *   assigning any residual unit deterministically to the largest eligible line.
 * - Calculates tax AFTER discount allocation (TAX_EXCLUSIVE or TAX_INCLUSIVE).
 */
export function calculateSupplierInvoiceTotals(input: {
  taxMode: TaxModeInput;
  minorUnits?: number;
  invoiceDiscountType?: DiscountTypeInput | null;
  invoiceDiscountValue?: string | null;
  lines: InvoiceLineCalculationInput[];
}): CalculatedInvoiceTotals {
  const MONEY_SCALE = 4;
  const minorUnits = Math.min(4, Math.max(0, input.minorUnits ?? 2));
  const zero = BigInt(0);
  const hundredPct = BigInt(1000000); // 100.0000 scaled by 1e4

  // Step 1: Gross amounts & line-level discounts
  const grossList: bigint[] = [];
  const lineDiscList: bigint[] = [];
  const afterLineDiscList: bigint[] = [];

  for (const line of input.lines) {
    const qty = parseScaledDecimal(line.quantity, 4); // scale 4
    const price = parseScaledDecimal(line.unitPrice, 6); // scale 6
    const gross = roundToMinorScale(
      roundHalfUpDiv(qty * price, BigInt(1_000_000)),
      minorUnits,
    );

    let lineDisc = zero;
    if (line.discountType && line.discountValue) {
      if (line.discountType === "PERCENTAGE") {
        const pct = parseScaledDecimal(line.discountValue, 4);
        if (pct < zero || pct > hundredPct) {
          throw new Error("Line discount percentage must be between 0 and 100.");
        }
        lineDisc = roundToMinorScale(
          roundHalfUpDiv(gross * pct, hundredPct),
          minorUnits,
        );
      } else {
        lineDisc = roundToMinorScale(
          parseScaledDecimal(line.discountValue, MONEY_SCALE),
          minorUnits,
        );
      }
      if (lineDisc > gross) lineDisc = gross;
    }

    grossList.push(gross);
    lineDiscList.push(lineDisc);
    afterLineDiscList.push(gross - lineDisc);
  }

  const subtotal = grossList.reduce((s, v) => s + v, zero);
  const lineDiscountTotal = lineDiscList.reduce((s, v) => s + v, zero);
  const poolAfterLineDisc = afterLineDiscList.reduce((s, v) => s + v, zero);

  // Step 2: Invoice-level discount total & proportional proration
  let invoiceDiscountTotal = zero;
  if (
    input.invoiceDiscountType &&
    input.invoiceDiscountValue &&
    poolAfterLineDisc > zero
  ) {
    if (input.invoiceDiscountType === "PERCENTAGE") {
      const pct = parseScaledDecimal(input.invoiceDiscountValue, 4);
      if (pct < zero || pct > hundredPct) {
        throw new Error("Invoice discount percentage must be between 0 and 100.");
      }
      invoiceDiscountTotal = roundToMinorScale(
        roundHalfUpDiv(poolAfterLineDisc * pct, hundredPct),
        minorUnits,
      );
    } else {
      invoiceDiscountTotal = roundToMinorScale(
        parseScaledDecimal(input.invoiceDiscountValue, MONEY_SCALE),
        minorUnits,
      );
    }
    if (invoiceDiscountTotal > poolAfterLineDisc) {
      invoiceDiscountTotal = poolAfterLineDisc;
    }
  }

  const allocatedInvDisc: bigint[] = new Array(input.lines.length).fill(zero);
  if (invoiceDiscountTotal > zero && poolAfterLineDisc > zero) {
    let assigned = zero;
    let largestIdx = 0;
    for (let i = 0; i < afterLineDiscList.length; i++) {
      if (afterLineDiscList[i] > afterLineDiscList[largestIdx]) {
        largestIdx = i;
      }
      const share = roundToMinorScale(
        roundHalfUpDiv(
          invoiceDiscountTotal * afterLineDiscList[i],
          poolAfterLineDisc,
        ),
        minorUnits,
      );
      allocatedInvDisc[i] = share;
      assigned += share;
    }
    const residual = invoiceDiscountTotal - assigned;
    if (residual !== zero) {
      allocatedInvDisc[largestIdx] += residual;
    }
  }

  // Step 3: Tax calculation AFTER discounts
  let taxTotal = zero;
  let totalAmount = zero;
  const calculatedLines: CalculatedInvoiceLine[] = [];

  for (let i = 0; i < input.lines.length; i++) {
    const netAfterAllDiscounts = afterLineDiscList[i] - allocatedInvDisc[i];
    const taxRateScaled = parseScaledDecimal(input.lines[i].taxRate ?? "0", 4); // 15% => 150000

    let taxableAmount = zero;
    let taxAmount = zero;
    let lineTotal = zero;

    if (input.taxMode === "TAX_INCLUSIVE") {
      lineTotal = netAfterAllDiscounts;
      if (taxRateScaled > zero) {
        taxableAmount = roundToMinorScale(
          roundHalfUpDiv(
            netAfterAllDiscounts * hundredPct,
            hundredPct + taxRateScaled,
          ),
          minorUnits,
        );
        taxAmount = lineTotal - taxableAmount;
      } else {
        taxableAmount = lineTotal;
        taxAmount = zero;
      }
    } else {
      taxableAmount = netAfterAllDiscounts;
      if (taxRateScaled > zero) {
        taxAmount = roundToMinorScale(
          roundHalfUpDiv(taxableAmount * taxRateScaled, hundredPct),
          minorUnits,
        );
      }
      lineTotal = taxableAmount + taxAmount;
    }

    taxTotal += taxAmount;
    totalAmount += lineTotal;

    calculatedLines.push({
      grossAmount: formatScaledDecimal(grossList[i], MONEY_SCALE),
      lineDiscountAmount: formatScaledDecimal(lineDiscList[i], MONEY_SCALE),
      allocatedInvoiceDiscount: formatScaledDecimal(
        allocatedInvDisc[i],
        MONEY_SCALE,
      ),
      taxableAmount: formatScaledDecimal(taxableAmount, MONEY_SCALE),
      taxAmount: formatScaledDecimal(taxAmount, MONEY_SCALE),
      lineTotal: formatScaledDecimal(lineTotal, MONEY_SCALE),
    });
  }

  return {
    subtotal: formatScaledDecimal(subtotal, MONEY_SCALE),
    lineDiscountTotal: formatScaledDecimal(lineDiscountTotal, MONEY_SCALE),
    invoiceDiscountTotal: formatScaledDecimal(invoiceDiscountTotal, MONEY_SCALE),
    taxTotal: formatScaledDecimal(taxTotal, MONEY_SCALE),
    totalAmount: formatScaledDecimal(totalAmount, MONEY_SCALE),
    lines: calculatedLines,
  };
}

/**
 * Computes exact absolute percentage variance: |(actual - reference) / reference| * 100
 */
export function computeVariancePercent(
  actual: string,
  reference: string,
): string {
  const act = parseScaledDecimal(actual, 6);
  const ref = parseScaledDecimal(reference, 6);
  if (ref === BigInt(0)) {
    return act === BigInt(0) ? "0.0000" : "100.0000";
  }
  const diff = act >= ref ? act - ref : ref - act;
  const pctScale4 = roundHalfUpDiv(diff * BigInt(1_000_000), ref);
  return formatScaledDecimal(pctScale4, 4);
}
