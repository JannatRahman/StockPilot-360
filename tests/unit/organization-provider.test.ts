import { afterEach, describe, expect, it, vi } from "vitest";
import {
  loadOrganizationList,
  parseOrganizationList,
  resolveOrganizationSelection,
} from "@/components/shared/organization-provider";
import type { ActiveOrganizationSummary } from "@/hooks/use-organization";

const organization: ActiveOrganizationSummary = {
  membershipId: "membership-1",
  organizationId: "org-1",
  name: "Northwind",
  slug: "northwind",
  status: "ACTIVE",
  baseCurrencyCode: null,
  timezone: "UTC",
  defaultLandedCostMethod: "FIFO",
  roleKeys: ["OWNER"],
  permissions: ["ORGANIZATION_READ"],
};
const memberships: ActiveOrganizationSummary[] = [
  organization,
  { ...organization, membershipId: "membership-2", organizationId: "org-2", name: "Southwind", slug: "southwind" },
];

describe("organization provider API contract", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("parses the organizations endpoint list without expecting a user/items wrapper", () => {
    expect(parseOrganizationList([organization])).toEqual([organization]);
  });

  it("rejects malformed organization records", () => {
    expect(() => parseOrganizationList([{ organizationId: "org-1" }])).toThrow(
      "The organization response was not in the expected format.",
    );
  });

  it("loads active organization context from the standard success envelope", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, data: [organization] })),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(loadOrganizationList()).resolves.toEqual({
      status: "ready",
      organizations: [organization],
      error: null,
    });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: "include", cache: "no-store" });
  });

  it("returns the empty context state when the authenticated list is empty", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, data: [] }))),
    );
    await expect(loadOrganizationList()).resolves.toEqual({
      status: "empty",
      organizations: [],
      error: null,
    });
  });

  it("returns unauthenticated state for a 401 response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    await expect(loadOrganizationList()).resolves.toMatchObject({
      status: "unauthenticated",
      error: "Sign in to load your organizations.",
    });
  });

  it("preserves backend errors in the organization context error state", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: false, error: { message: "Membership lookup failed." } }), {
          status: 500,
        }),
      ),
    );
    await expect(loadOrganizationList()).resolves.toMatchObject({
      status: "error",
      error: "Membership lookup failed.",
    });
  });

  it("selects only an organization returned by the authenticated endpoint", () => {
    expect(resolveOrganizationSelection([organization], null, "unknown-org")).toBe("org-1");
    expect(resolveOrganizationSelection([organization], null, "org-1")).toBe("org-1");
    expect(resolveOrganizationSelection([], null, "org-1")).toBeNull();
  });

  it("preserves the current selection while it remains an active membership", () => {
    expect(resolveOrganizationSelection(memberships, "org-2", "org-1")).toBe("org-2");
  });

  it("restores a stored selection that belongs to the active membership list", () => {
    expect(resolveOrganizationSelection(memberships, "org-removed", "org-2")).toBe("org-2");
  });

  it("falls back to the first authenticated membership when saved IDs are invalid", () => {
    expect(resolveOrganizationSelection(memberships, "org-removed", "org-other")).toBe("org-1");
  });
});
