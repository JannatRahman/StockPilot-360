import { describe, expect, it } from "vitest";
import {
  addDecimalStrings,
  compareDecimalStrings,
  multiplyDecimalStringsHalfUp,
  subtractDecimalStrings,
} from "@/server/modules/finance/decimal";
import {
  calculateInvoiceAdjustmentImpact,
  CreditPolicyError,
} from "@/server/modules/finance/credit-policy";
import {
  assertFinancePermission,
  FinanceAuthError,
  type VerifiedFinanceActor,
} from "@/server/modules/finance/auth";
import { ISO_4217_CURRENCIES } from "../../../prisma/seeds/currencies.seed";
import {
  FINANCE_PERMISSION_KEYS,
  ORGANIZATION_PERMISSION_KEYS,
} from "../../../prisma/seeds/permissions.seed";
import { DEFAULT_ORG_ROLE_TEMPLATES } from "../../../prisma/seeds/roles.seed";

describe("Decimal-safe arithmetic (zero floating point drift)", () => {
  it("adds 0.1 + 0.2 exactly", () => {
    expect(addDecimalStrings("0.1", "0.2", 4)).toBe("0.3000");
  });

  it("subtracts and compares fixed-point decimals accurately", () => {
    expect(subtractDecimalStrings("1000.0000", "333.3333", 4)).toBe("666.6667");
    expect(compareDecimalStrings("10.50", "10.5000", 4)).toBe(0);
    expect(compareDecimalStrings("9.9999", "10.0000", 4)).toBe(-1);
  });

  it("multiplies FX with ROUND_HALF_UP", () => {
    expect(multiplyDecimalStringsHalfUp("100.00", "120.55555", 2, 5, 2)).toBe(
      "12055.56",
    );
    expect(multiplyDecimalStringsHalfUp("500.0000", "120.50000000", 4, 8, 4)).toBe(
      "60250.0000",
    );
  });
});

describe("Credit note over-credit policy", () => {
  it("increases AP liability on DEBIT_NOTE", () => {
    const res = calculateInvoiceAdjustmentImpact({
      adjustmentType: "DEBIT_NOTE",
      amount: "150.25",
      currentOutstanding: "500.00",
      currentDebitAdjustmentTotal: "0",
      currentCreditAdjustmentTotal: "0",
    });
    expect(res.newOutstandingAmount).toBe("650.2500");
    expect(res.newDebitAdjustmentTotal).toBe("150.2500");
    expect(res.excessSupplierCredit).toBe("0.0000");
  });

  it("reduces AP liability on partial CREDIT_NOTE", () => {
    const res = calculateInvoiceAdjustmentImpact({
      adjustmentType: "CREDIT_NOTE",
      amount: "200.00",
      currentOutstanding: "500.00",
      currentDebitAdjustmentTotal: "0",
      currentCreditAdjustmentTotal: "0",
    });
    expect(res.newOutstandingAmount).toBe("300.0000");
    expect(res.newCreditAdjustmentTotal).toBe("200.0000");
    expect(res.excessSupplierCredit).toBe("0.0000");
  });

  it("rejects over-credit under REJECT_OVER_CREDIT policy", () => {
    expect(() =>
      calculateInvoiceAdjustmentImpact({
        adjustmentType: "CREDIT_NOTE",
        amount: "650.00",
        currentOutstanding: "500.00",
        currentDebitAdjustmentTotal: "0",
        currentCreditAdjustmentTotal: "0",
        overCreditPolicy: "REJECT_OVER_CREDIT",
      }),
    ).toThrowError(CreditPolicyError);
  });

  it("caps invoice at 0.0000 and outputs exact excessSupplierCredit under CAP_AND_CREATE_CREDIT", () => {
    const res = calculateInvoiceAdjustmentImpact({
      adjustmentType: "CREDIT_NOTE",
      amount: "650.75",
      currentOutstanding: "500.25",
      currentDebitAdjustmentTotal: "0",
      currentCreditAdjustmentTotal: "50.00",
      overCreditPolicy: "CAP_AND_CREATE_CREDIT",
    });
    expect(res.appliedToInvoice).toBe("500.2500");
    expect(res.excessSupplierCredit).toBe("150.5000");
    expect(res.newOutstandingAmount).toBe("0.0000");
    expect(res.newCreditAdjustmentTotal).toBe("550.2500");
  });
});

describe("Currencies & RBAC permission policy definitions", () => {
  it("contains valid unique ISO 4217 currencies including BDT, USD, EUR, JPY, KWD", () => {
    const codes = new Set(ISO_4217_CURRENCIES.map((c) => c.code));
    expect(codes.size).toBe(ISO_4217_CURRENCIES.length);
    for (const req of ["BDT", "USD", "EUR", "JPY", "KWD"]) {
      expect(codes.has(req)).toBe(true);
    }
    expect(ISO_4217_CURRENCIES.find((c) => c.code === "JPY")?.minorUnits).toBe(0);
    expect(ISO_4217_CURRENCIES.find((c) => c.code === "KWD")?.minorUnits).toBe(3);
  });

  it("defines the current finance, procurement, and sales permission catalog without SUPER_ADMIN", () => {
    expect(FINANCE_PERMISSION_KEYS.length).toBe(17);
    expect(ORGANIZATION_PERMISSION_KEYS.length).toBe(34);
    const roleKeys = DEFAULT_ORG_ROLE_TEMPLATES.map((r) => r.key);
    expect(roleKeys).not.toContain("SUPER_ADMIN");
    expect(
      DEFAULT_ORG_ROLE_TEMPLATES.find((r) => r.key === "OWNER")?.defaultPermissions.length,
    ).toBe(ORGANIZATION_PERMISSION_KEYS.length);
    expect(
      DEFAULT_ORG_ROLE_TEMPLATES.find((r) => r.key === "FINANCE_OFFICER")?.defaultPermissions.length,
    ).toBe(0);

    const procurement = DEFAULT_ORG_ROLE_TEMPLATES.find((r) => r.key === "PROCUREMENT_OFFICER");
    expect(procurement?.defaultPermissions).toContain("PURCHASE_ORDER_WRITE");
    expect(procurement?.defaultPermissions).not.toContain("PURCHASE_ORDER_APPROVE");
    for (const readOnlyKey of ["VIEWER", "AUDITOR"]) {
      const template = DEFAULT_ORG_ROLE_TEMPLATES.find((r) => r.key === readOnlyKey);
      expect(template?.defaultPermissions).not.toContain("PURCHASE_ORDER_WRITE");
      expect(template?.defaultPermissions).not.toContain("PURCHASE_ORDER_APPROVE");
    }
  });

  it("blocks mutations for AUDITOR even if write permission is mistakenly present", () => {
    const misconfiguredAuditor: VerifiedFinanceActor = {
      userId: "u-aud",
      email: "aud@example.com",
      name: "Auditor",
      organizationId: "org-1",
      membershipId: "mem-1",
      roleKeys: ["AUDITOR"],
      permissions: new Set(["FINANCE_REPORT_READ", "SUPPLIER_INVOICE_WRITE"]),
      isReadOnly: true,
    };
    expect(() =>
      assertFinancePermission(misconfiguredAuditor, "FINANCE_REPORT_READ", {
        isMutation: false,
      }),
    ).not.toThrow();
    expect(() =>
      assertFinancePermission(misconfiguredAuditor, "SUPPLIER_INVOICE_WRITE", {
        isMutation: true,
      }),
    ).toThrowError(FinanceAuthError);
  });
});
