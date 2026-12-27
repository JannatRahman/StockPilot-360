import { describe, expect, it } from "vitest";
import {
  assertFinancePermission,
  type VerifiedFinanceActor,
} from "@/server/modules/finance/auth";
import { FINANCE_PERMISSION_KEYS } from "../../../prisma/seeds/permissions.seed";
import { DEFAULT_ORG_ROLE_TEMPLATES } from "../../../prisma/seeds/roles.seed";

function makeActor(overrides: Partial<VerifiedFinanceActor> = {}): VerifiedFinanceActor {
  return {
    userId: "user-1",
    email: "user@example.com",
    name: "User",
    organizationId: "org-1",
    membershipId: "mem-1",
    roleKeys: ["FINANCE_OFFICER"],
    permissions: new Set<string>(),
    isReadOnly: false,
    ...overrides,
  };
}

describe("Organization-Scoped RBAC & Permissions", () => {
  it("contains zero global SUPER_ADMIN role templates and grants 17 discrete finance keys", () => {
    expect(FINANCE_PERMISSION_KEYS).toHaveLength(17);
    expect(DEFAULT_ORG_ROLE_TEMPLATES.some((r) => r.key === "SUPER_ADMIN")).toBe(false);

    const financeOfficer = DEFAULT_ORG_ROLE_TEMPLATES.find((r) => r.key === "FINANCE_OFFICER");
    expect(financeOfficer?.defaultPermissions).toEqual([]); // zero implicit wildcard
  });

  it("blocks VIEWER/AUDITOR mutations with 403 even if a write permission is misconfigured", () => {
    const auditor = makeActor({
      roleKeys: ["AUDITOR"],
      permissions: new Set(["SUPPLIER_INVOICE_WRITE", "FINANCE_REPORT_READ"]),
      isReadOnly: true,
    });

    expect(() => assertFinancePermission(auditor, "FINANCE_REPORT_READ")).not.toThrow();
    expect(() =>
      assertFinancePermission(auditor, "SUPPLIER_INVOICE_WRITE", { isMutation: true }),
    ).toThrow("Read-only roles");
  });

  it("rejects missing discrete permissions with 403 PERMISSION_DENIED", () => {
    const actor = makeActor({ permissions: new Set(["SUPPLIER_INVOICE_READ"]) });
    expect(() =>
      assertFinancePermission(actor, "SUPPLIER_PAYMENT_REVERSE", { isMutation: true }),
    ).toThrow("Missing required permission: SUPPLIER_PAYMENT_REVERSE.");
  });
});
