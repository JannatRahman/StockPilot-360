import { describe, expect, it } from "vitest";
import {
  addAgingBuckets,
  bucketKeyForDaysOverdue,
  computeAsOfInvoiceSnapshot,
  createEmptyAgingBuckets,
  deriveInvoicePaymentStatus,
  diffUtcDays,
  parseUtcIsoDate,
  sumAgingBuckets,
} from "@/server/modules/finance/ap-math";

describe("Phase 5F-5 Accounts Payable Math", () => {
  it("maps days overdue to exact aging bucket boundaries", () => {
    expect(bucketKeyForDaysOverdue(-5)).toBe("CURRENT");
    expect(bucketKeyForDaysOverdue(0)).toBe("CURRENT");
    expect(bucketKeyForDaysOverdue(1)).toBe("DAYS_1_30");
    expect(bucketKeyForDaysOverdue(30)).toBe("DAYS_1_30");
    expect(bucketKeyForDaysOverdue(31)).toBe("DAYS_31_60");
    expect(bucketKeyForDaysOverdue(60)).toBe("DAYS_31_60");
    expect(bucketKeyForDaysOverdue(61)).toBe("DAYS_61_90");
    expect(bucketKeyForDaysOverdue(90)).toBe("DAYS_61_90");
    expect(bucketKeyForDaysOverdue(91)).toBe("DAYS_90_PLUS");
  });

  it("derives UNPAID, PARTIALLY_PAID, and PAID statuses with overdue flags", () => {
    const due = parseUtcIsoDate("2026-12-01");
    const asOfLate = parseUtcIsoDate("2026-12-16");
    const asOfOnTime = parseUtcIsoDate("2026-12-01");

    expect(
      deriveInvoicePaymentStatus({
        settledAmount: "0.0000",
        outstandingAmount: "500.0000",
        dueDate: due,
        asOfDate: asOfOnTime,
      }),
    ).toEqual({
      paymentStatus: "UNPAID",
      isOverdue: false,
      daysOverdue: 0,
      agingBucket: "CURRENT",
    });

    expect(
      deriveInvoicePaymentStatus({
        settledAmount: "200.0000",
        outstandingAmount: "300.0000",
        dueDate: due,
        asOfDate: asOfLate,
      }),
    ).toEqual({
      paymentStatus: "PARTIALLY_PAID",
      isOverdue: true,
      daysOverdue: 15,
      agingBucket: "DAYS_1_30",
    });

    expect(
      deriveInvoicePaymentStatus({
        settledAmount: "500.0000",
        outstandingAmount: "0.0000",
        dueDate: due,
        asOfDate: asOfLate,
      }),
    ).toEqual({
      paymentStatus: "PAID",
      isOverdue: false,
      daysOverdue: 0,
      agingBucket: null,
    });
  });

  it("validates strict UTC calendar dates and calculates day differences", () => {
    expect(() => parseUtcIsoDate("2026-02-30")).toThrow(/Invalid calendar date/);
    expect(() => parseUtcIsoDate("2026/12/01")).toThrow(/Invalid ISO date/);
    expect(
      diffUtcDays(parseUtcIsoDate("2026-11-01"), parseUtcIsoDate("2026-12-01")),
    ).toBe(30);
  });

  it("sums and adds aging buckets using exact decimal math", () => {
    const b1 = { ...createEmptyAgingBuckets(), CURRENT: "100.1000", DAYS_1_30: "0.2000" };
    const b2 = { ...createEmptyAgingBuckets(), CURRENT: "0.2000", DAYS_90_PLUS: "50.5500" };
    const merged = addAgingBuckets(b1, b2);
    expect(merged.CURRENT).toBe("100.3000");
    expect(sumAgingBuckets(merged)).toBe("151.0500");
  });

  it("reconstructs exact as-of-date snapshot across adjustments, payments, and reversals", () => {
    const dueDate = parseUtcIsoDate("2026-12-10");
    const adjustments = [
      { type: "DEBIT_NOTE" as const, adjustmentDate: parseUtcIsoDate("2026-12-05"), appliedAmount: "100.0000" },
      { type: "CREDIT_NOTE" as const, adjustmentDate: parseUtcIsoDate("2026-12-12"), appliedAmount: "50.0000" },
    ];
    const allocations = [
      {
        invoiceCurrencyAmount: "400.0000",
        realizedFxGainLossBase: "800.0000",
        paymentDate: parseUtcIsoDate("2026-12-15"),
        reversalDate: parseUtcIsoDate("2026-12-20"),
      },
    ];

    // Before adjustments or payment (2026-12-01)
    const s1 = computeAsOfInvoiceSnapshot({
      asOfDate: parseUtcIsoDate("2026-12-01"),
      dueDate,
      totalAmount: "1000.0000",
      fxRate: "120.00000000",
      adjustments,
      allocations,
    });
    expect(s1.outstandingAmount).toBe("1000.0000");
    expect(s1.paymentStatus).toBe("UNPAID");
    expect(s1.isOverdue).toBe(false);

    // After debit (1100), credit (1050), and payment (650), BEFORE reversal (2026-12-16)
    const s2 = computeAsOfInvoiceSnapshot({
      asOfDate: parseUtcIsoDate("2026-12-16"),
      dueDate,
      totalAmount: "1000.0000",
      fxRate: "120.00000000",
      adjustments,
      allocations,
    });
    expect(s2.debitAdjustmentTotal).toBe("100.0000");
    expect(s2.creditAdjustmentTotal).toBe("50.0000");
    expect(s2.settledAmount).toBe("400.0000");
    expect(s2.outstandingAmount).toBe("650.0000");
    expect(s2.baseCarryingAtInvoiceRate).toBe("78000.0000");
    expect(s2.realizedFxGainLossBase).toBe("800.0000");
    expect(s2.paymentStatus).toBe("PARTIALLY_PAID");
    expect(s2.isOverdue).toBe(true);
    expect(s2.daysOverdue).toBe(6);

    // After reversal (2026-12-22) -> settlement restored, FX gain reversed
    const s3 = computeAsOfInvoiceSnapshot({
      asOfDate: parseUtcIsoDate("2026-12-22"),
      dueDate,
      totalAmount: "1000.0000",
      fxRate: "120.00000000",
      adjustments,
      allocations,
    });
    expect(s3.settledAmount).toBe("0.0000");
    expect(s3.outstandingAmount).toBe("1050.0000");
    expect(s3.realizedFxGainLossBase).toBe("0.0000");
    expect(s3.paymentStatus).toBe("UNPAID");
    expect(s3.daysOverdue).toBe(12);
  });
});
