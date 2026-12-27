import {
  addDecimalStrings,
  compareDecimalStrings,
  multiplyDecimalStringsHalfUp,
  subtractDecimalStrings,
} from "./decimal";

export type InvoicePaymentStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID";

export type ApAgingBucketKey =
  | "CURRENT"
  | "DAYS_1_30"
  | "DAYS_31_60"
  | "DAYS_61_90"
  | "DAYS_90_PLUS";

export const AP_AGING_BUCKET_KEYS: readonly ApAgingBucketKey[] = [
  "CURRENT",
  "DAYS_1_30",
  "DAYS_31_60",
  "DAYS_61_90",
  "DAYS_90_PLUS",
] as const;

export type ApAgingBuckets = Record<ApAgingBucketKey, string>;

const MS_PER_UTC_DAY = 86_400_000;

export function toUtcDateOnly(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function formatUtcIsoDate(date: Date): string {
  return toUtcDateOnly(date).toISOString().slice(0, 10);
}

export function parseUtcIsoDate(isoDate: string): Date {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) {
    throw new Error(`Invalid ISO date string: "${isoDate}"`);
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: "${isoDate}"`);
  }
  return dt;
}

/**
 * Computes exact UTC calendar day difference: (laterDate - earlierDate).
 */
export function diffUtcDays(earlierDate: Date, laterDate: Date): number {
  const a = toUtcDateOnly(earlierDate).getTime();
  const b = toUtcDateOnly(laterDate).getTime();
  return Math.round((b - a) / MS_PER_UTC_DAY);
}

export function createEmptyAgingBuckets(): ApAgingBuckets {
  return {
    CURRENT: "0.0000",
    DAYS_1_30: "0.0000",
    DAYS_31_60: "0.0000",
    DAYS_61_90: "0.0000",
    DAYS_90_PLUS: "0.0000",
  };
}

export function addAgingBuckets(
  target: ApAgingBuckets,
  source: ApAgingBuckets,
): ApAgingBuckets {
  return {
    CURRENT: addDecimalStrings(target.CURRENT, source.CURRENT, 4),
    DAYS_1_30: addDecimalStrings(target.DAYS_1_30, source.DAYS_1_30, 4),
    DAYS_31_60: addDecimalStrings(target.DAYS_31_60, source.DAYS_31_60, 4),
    DAYS_61_90: addDecimalStrings(target.DAYS_61_90, source.DAYS_61_90, 4),
    DAYS_90_PLUS: addDecimalStrings(target.DAYS_90_PLUS, source.DAYS_90_PLUS, 4),
  };
}

export function sumAgingBuckets(buckets: ApAgingBuckets): string {
  return AP_AGING_BUCKET_KEYS.reduce(
    (sum, key) => addDecimalStrings(sum, buckets[key], 4),
    "0.0000",
  );
}

export function bucketKeyForDaysOverdue(daysOverdue: number): ApAgingBucketKey {
  if (daysOverdue <= 0) return "CURRENT";
  if (daysOverdue <= 30) return "DAYS_1_30";
  if (daysOverdue <= 60) return "DAYS_31_60";
  if (daysOverdue <= 90) return "DAYS_61_90";
  return "DAYS_90_PLUS";
}

export function deriveInvoicePaymentStatus(input: {
  settledAmount: string;
  outstandingAmount: string;
  dueDate: Date;
  asOfDate: Date;
}): {
  paymentStatus: InvoicePaymentStatus;
  isOverdue: boolean;
  daysOverdue: number;
  agingBucket: ApAgingBucketKey | null;
} {
  const outCmp = compareDecimalStrings(input.outstandingAmount, "0.0000", 4);
  const settledCmp = compareDecimalStrings(input.settledAmount, "0.0000", 4);

  if (outCmp <= 0) {
    return {
      paymentStatus: "PAID",
      isOverdue: false,
      daysOverdue: 0,
      agingBucket: null,
    };
  }

  const paymentStatus: InvoicePaymentStatus =
    settledCmp > 0 ? "PARTIALLY_PAID" : "UNPAID";
  const rawDays = diffUtcDays(input.dueDate, input.asOfDate);
  const daysOverdue = rawDays > 0 ? rawDays : 0;

  return {
    paymentStatus,
    isOverdue: daysOverdue > 0,
    daysOverdue,
    agingBucket: bucketKeyForDaysOverdue(daysOverdue),
  };
}

export interface AsOfAdjustmentInput {
  type: "DEBIT_NOTE" | "CREDIT_NOTE";
  adjustmentDate: Date;
  /** Effective applied amount from ApLedgerEntry (handles capped CREDIT_NOTE accurately). */
  appliedAmount: string;
}

export interface AsOfAllocationInput {
  invoiceCurrencyAmount: string;
  realizedFxGainLossBase: string;
  paymentDate: Date;
  reversalDate: Date | null;
}

export interface AsOfInvoiceSnapshot {
  totalAmount: string;
  debitAdjustmentTotal: string;
  creditAdjustmentTotal: string;
  settledAmount: string;
  outstandingAmount: string;
  baseCarryingAtInvoiceRate: string;
  realizedFxGainLossBase: string;
  paymentStatus: InvoicePaymentStatus;
  isOverdue: boolean;
  daysOverdue: number;
  agingBucket: ApAgingBucketKey | null;
}

/**
 * Reconstructs exact Decimal-safe invoice AP balances as of a given UTC business date
 * using immutable transaction dates (invoiceDate, adjustmentDate, paymentDate, reversalDate).
 */
export function computeAsOfInvoiceSnapshot(input: {
  asOfDate: Date;
  dueDate: Date;
  totalAmount: string;
  fxRate: string;
  adjustments: AsOfAdjustmentInput[];
  allocations: AsOfAllocationInput[];
}): AsOfInvoiceSnapshot {
  const asOfMs = toUtcDateOnly(input.asOfDate).getTime();

  let debitAdjustmentTotal = "0.0000";
  let creditAdjustmentTotal = "0.0000";
  for (const adj of input.adjustments) {
    if (toUtcDateOnly(adj.adjustmentDate).getTime() > asOfMs) continue;
    if (adj.type === "DEBIT_NOTE") {
      debitAdjustmentTotal = addDecimalStrings(
        debitAdjustmentTotal,
        adj.appliedAmount,
        4,
      );
    } else {
      creditAdjustmentTotal = addDecimalStrings(
        creditAdjustmentTotal,
        adj.appliedAmount,
        4,
      );
    }
  }

  let settledAmount = "0.0000";
  let realizedFxGainLossBase = "0.0000";
  for (const alloc of input.allocations) {
    if (toUtcDateOnly(alloc.paymentDate).getTime() > asOfMs) continue;
    const isReversedAsOf =
      alloc.reversalDate !== null &&
      toUtcDateOnly(alloc.reversalDate).getTime() <= asOfMs;
    if (isReversedAsOf) continue;

    settledAmount = addDecimalStrings(
      settledAmount,
      alloc.invoiceCurrencyAmount,
      4,
    );
    realizedFxGainLossBase = addDecimalStrings(
      realizedFxGainLossBase,
      alloc.realizedFxGainLossBase,
      4,
    );
  }

  const normalizedTotal = addDecimalStrings("0.0000", input.totalAmount, 4);
  const outstandingAmount = subtractDecimalStrings(
    subtractDecimalStrings(
      addDecimalStrings(normalizedTotal, debitAdjustmentTotal, 4),
      creditAdjustmentTotal,
      4,
    ),
    settledAmount,
    4,
  );

  const baseCarryingAtInvoiceRate = multiplyDecimalStringsHalfUp(
    outstandingAmount,
    input.fxRate,
    4,
    8,
    4,
  );

  const statusInfo = deriveInvoicePaymentStatus({
    settledAmount,
    outstandingAmount,
    dueDate: input.dueDate,
    asOfDate: input.asOfDate,
  });

  return {
    totalAmount: normalizedTotal,
    debitAdjustmentTotal,
    creditAdjustmentTotal,
    settledAmount,
    outstandingAmount,
    baseCarryingAtInvoiceRate,
    realizedFxGainLossBase,
    ...statusInfo,
  };
}
