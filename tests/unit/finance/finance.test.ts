import { describe, expect, it } from "vitest";
import { FinanceAuthError } from "@/server/modules/finance/auth";
import { calculateInvoiceAdjustmentImpact } from "@/server/modules/finance/credit-policy";
import {
  addDecimalStrings,
  compareDecimalStrings,
  divideDecimalStringsHalfUp,
  multiplyDecimalStringsHalfUp,
  parseScaledDecimal,
  subtractDecimalStrings,
} from "@/server/modules/finance/decimal";
import {
  financeErrorResponse,
  FinanceServiceError,
} from "@/server/modules/finance/errors";

describe("Finance Core Arithmetic, Credit Policy & Error Mapping", () => {
  it("performs exact BigInt fixed-point arithmetic without floating-point drift", () => {
    expect(addDecimalStrings("0.1", "0.2", 4)).toBe("0.3000");
    expect(subtractDecimalStrings("100.0000", "33.3333", 4)).toBe("66.6667");
    expect(multiplyDecimalStringsHalfUp("10.0050", "2.000000", 4, 6, 4)).toBe("20.0100");
    expect(divideDecimalStringsHalfUp("1.0000", "3.0000", 4, 4, 4)).toBe("0.3333");
    expect(divideDecimalStringsHalfUp("2.0000", "3.0000", 4, 4, 4)).toBe("0.6667");
    expect(compareDecimalStrings("10.0001", "10.0000", 4)).toBe(1);
    expect(() => divideDecimalStringsHalfUp("10", "0", 4, 4, 4)).toThrow(RangeError);
    expect(() => parseScaledDecimal("not-a-number", 4)).toThrow();
  });

  it("enforces DEBIT_NOTE increase and CREDIT_NOTE non-negative cap policy", () => {
    const debit = calculateInvoiceAdjustmentImpact({
      adjustmentType: "DEBIT_NOTE",
      amount: "50.0000",
      currentOutstanding: "200.0000",
      currentDebitAdjustmentTotal: "0.0000",
      currentCreditAdjustmentTotal: "0.0000",
    });
    expect(debit.newOutstandingAmount).toBe("250.0000");

    expect(() =>
      calculateInvoiceAdjustmentImpact({
        adjustmentType: "CREDIT_NOTE",
        amount: "250.0000",
        currentOutstanding: "200.0000",
        currentDebitAdjustmentTotal: "0.0000",
        currentCreditAdjustmentTotal: "0.0000",
        overCreditPolicy: "REJECT_OVER_CREDIT",
      }),
    ).toThrow("exceeds unpaid invoice balance");

    const capped = calculateInvoiceAdjustmentImpact({
      adjustmentType: "CREDIT_NOTE",
      amount: "250.0000",
      currentOutstanding: "200.0000",
      currentDebitAdjustmentTotal: "0.0000",
      currentCreditAdjustmentTotal: "0.0000",
      overCreditPolicy: "CAP_AND_CREATE_CREDIT",
    });
    expect(capped.appliedToInvoice).toBe("200.0000");
    expect(capped.excessSupplierCredit).toBe("50.0000");
    expect(capped.newOutstandingAmount).toBe("0.0000");
  });

  it("maps auth, service, and Prisma errors cleanly without leaking raw SQL", async () => {
    const r403 = financeErrorResponse(new FinanceAuthError(403, "PERMISSION_DENIED", "No"));
    expect(r403.status).toBe(403);

    const r422 = financeErrorResponse(new FinanceServiceError(422, "FX_RATE_MISSING", "Missing"));
    expect(r422.status).toBe(422);

    const r409 = financeErrorResponse({ code: "P2002" });
    expect(r409.status).toBe(409);

    const r400 = financeErrorResponse({ code: "P2003" });
    expect(r400.status).toBe(400);

    const r500 = financeErrorResponse(new Error("secret db password"));
    expect(r500.status).toBe(500);
    expect(await r500.json()).toEqual({
      error: "Internal server error",
      code: "INTERNAL_ERROR",
    });
  });
});
