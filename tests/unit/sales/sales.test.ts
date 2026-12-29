import { describe, expect, it } from "vitest";
import {
  bucketKeyForDaysOverdue,
  computeAsOfInvoiceSnapshot,
  deriveInvoicePaymentStatus,
} from "@/server/modules/finance/ap-math";
import { dispatchFulfillmentCogsSchema } from "@/server/modules/finance/schemas";

describe("Sales Fulfillment Validation & AP Aging Rules", () => {
  it("classifies aging bucket boundaries accurately", () => {
    expect(bucketKeyForDaysOverdue(0)).toBe("CURRENT");
    expect(bucketKeyForDaysOverdue(1)).toBe("DAYS_1_30");
    expect(bucketKeyForDaysOverdue(30)).toBe("DAYS_1_30");
    expect(bucketKeyForDaysOverdue(31)).toBe("DAYS_31_60");
    expect(bucketKeyForDaysOverdue(60)).toBe("DAYS_31_60");
    expect(bucketKeyForDaysOverdue(61)).toBe("DAYS_61_90");
    expect(bucketKeyForDaysOverdue(90)).toBe("DAYS_61_90");
    expect(bucketKeyForDaysOverdue(91)).toBe("DAYS_90_PLUS");
  });

  it("derives UNPAID, PARTIALLY_PAID, and PAID states deterministically", () => {
    const due = new Date("2026-12-10T00:00:00Z");
    const asOf = new Date("2026-12-20T00:00:00Z");
    expect(
      deriveInvoicePaymentStatus({
        settledAmount: "0.0000",
        outstandingAmount: "100.0000",
        dueDate: due,
        asOfDate: asOf,
      }),
    ).toMatchObject({ paymentStatus: "UNPAID", isOverdue: true, daysOverdue: 10 });

    expect(
      deriveInvoicePaymentStatus({
        settledAmount: "40.0000",
        outstandingAmount: "60.0000",
        dueDate: due,
        asOfDate: asOf,
      }),
    ).toMatchObject({ paymentStatus: "PARTIALLY_PAID", isOverdue: true });

    expect(
      deriveInvoicePaymentStatus({
        settledAmount: "100.0000",
        outstandingAmount: "0.0000",
        dueDate: due,
        asOfDate: asOf,
      }),
    ).toMatchObject({ paymentStatus: "PAID", isOverdue: false, agingBucket: null });
  });

  it("ignores payment reversals occurring after the historical asOfDate", () => {
    const snap = computeAsOfInvoiceSnapshot({
      asOfDate: new Date("2026-12-16T00:00:00Z"),
      dueDate: new Date("2026-12-10T00:00:00Z"),
      totalAmount: "500.0000",
      fxRate: "120.00000000",
      adjustments: [],
      allocations: [
        {
          invoiceCurrencyAmount: "500.0000",
          realizedFxGainLossBase: "1000.0000",
          paymentDate: new Date("2026-12-15T00:00:00Z"),
          reversalDate: new Date("2026-12-22T00:00:00Z"),
        },
      ],
    });
    expect(snap.outstandingAmount).toBe("0.0000");
    expect(snap.paymentStatus).toBe("PAID");
    expect(snap.realizedFxGainLossBase).toBe("1000.0000");
  });

  it("rejects zero or empty fulfillment dispatch payloads", () => {
    const bad = dispatchFulfillmentCogsSchema.safeParse({
      organizationId: "org-1",
      salesOrderId: "so-1",
      fulfillmentNo: "FUL-1",
      dispatchDate: "2026-12-20",
      items: [{ salesOrderItemId: "soi-1", quantity: "0" }],
    });
    expect(bad.success).toBe(false);
  });
});
