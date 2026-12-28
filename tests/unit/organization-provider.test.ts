import { describe, expect, it } from "vitest";
import {
  resolveOrganizationSelection,
} from "@/components/shared/organization-provider";
import type { ActiveOrganizationSummary } from "@/hooks/use-organization";

const memberships: ActiveOrganizationSummary[] = [
  {
    membershipId: "membership-a",
    organizationId: "org-a",
    name: "Alpha",
    slug: "alpha",
    status: "ACTIVE",
    baseCurrencyCode: "USD",
    timezone: "UTC",
    defaultLandedCostMethod: "FIFO",
    roleKeys: ["OWNER"],
    permissions: [],
  },
  {
    membershipId: "membership-b",
    organizationId: "org-b",
    name: "Bravo",
    slug: "bravo",
    status: "ACTIVE",
    baseCurrencyCode: "USD",
    timezone: "UTC",
    defaultLandedCostMethod: "FIFO",
    roleKeys: ["OWNER"],
    permissions: [],
  },
];

describe("resolveOrganizationSelection", () => {
  it("preserves the current selection while it remains an active membership", () => {
    expect(resolveOrganizationSelection(memberships, "org-b", "org-a")).toBe("org-b");
  });

  it("restores a stored selection that belongs to the active membership list", () => {
    expect(resolveOrganizationSelection(memberships, "org-removed", "org-b")).toBe("org-b");
  });

  it("falls back to the first active membership when current and stored IDs are invalid", () => {
    expect(resolveOrganizationSelection(memberships, "org-removed", "org-other")).toBe("org-a");
  });

  it("returns no selection when the user has no active memberships", () => {
    expect(resolveOrganizationSelection([], "org-a", "org-b")).toBeNull();
  });
});
