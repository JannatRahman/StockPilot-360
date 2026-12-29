import { describe, expect, it } from "vitest";
import {
  getDashboardPath,
  getMembershipDashboardPath,
} from "@/lib/auth/role-redirect";

describe("getDashboardPath", () => {
  it.each([
    ["OWNER", "/dashboard/owner"],
    ["Organization Owner", "/dashboard/owner"],
    ["ADMIN", "/dashboard/admin"],
    ["INVENTORY_MANAGER", "/dashboard/inventory-manager"],
    ["WAREHOUSE_MANAGER", "/dashboard/warehouse-manager"],
    ["PROCUREMENT_OFFICER", "/dashboard/procurement-officer"],
    ["SALES_MANAGER", "/dashboard/sales-manager"],
    ["FINANCE_OFFICER", "/dashboard/finance-officer"],
    ["VIEWER", "/dashboard/viewer-auditor"],
    ["AUDITOR", "/dashboard/viewer-auditor"],
  ])("maps %s to %s", (role, path) => {
    expect(getDashboardPath(role)).toBe(path);
  });

  it("keeps Super Admin routing separate", () => {
    expect(getDashboardPath("SUPER_ADMIN")).toBe("/dashboard/super-admin");
  });

  it("rejects unknown roles", () => {
    expect(getDashboardPath("UNKNOWN_ROLE")).toBe("/unauthorized");
    expect(getDashboardPath("toString")).toBe("/unauthorized");
  });

  it("uses the first organization returned by the existing sorted membership API", () => {
    expect(
      getMembershipDashboardPath([
        { roleKeys: ["FINANCE_OFFICER"] },
        { roleKeys: ["OWNER"] },
      ]),
    ).toBe("/dashboard/finance-officer");
  });

  it("sends users without active memberships to onboarding", () => {
    expect(getMembershipDashboardPath([])).toBeNull();
  });

  it("fails closed when one organization has conflicting dashboard roles", () => {
    expect(
      getMembershipDashboardPath([
        { roleKeys: ["OWNER", "FINANCE_OFFICER"] },
      ]),
    ).toBe("/unauthorized");
  });
});
