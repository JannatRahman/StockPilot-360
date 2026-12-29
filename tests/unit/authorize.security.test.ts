import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/modules/core/auth-session", () => ({
  requireVerifiedOrgMember: vi.fn(),
}));

vi.mock("@/server/modules/finance/auth", () => ({
  FinanceAuthError: class FinanceAuthError extends Error {
    constructor(
      readonly status: 401 | 403,
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

import {
  assertCanMutate,
  requireTenantSession,
  SecurityError,
} from "@/server/middleware/authorize";
import { ensurePayloadTenant } from "@/server/middleware/tenant-context";
import { FinanceAuthError, type VerifiedFinanceActor } from "@/server/modules/finance/auth";
import type { RoleKey } from "@/types/role";

const verifiedActor = (roleKeys: string[]): VerifiedFinanceActor => ({
  userId: "verified-user",
  email: "verified@example.test",
  name: "Verified User",
  organizationId: "org-a",
  membershipId: "membership-a",
  roleKeys,
  permissions: new Set(),
  isReadOnly: roleKeys.every((role) => role === "VIEWER" || role === "AUDITOR"),
});

const makeRequest = (headers: Record<string, string> = {}) =>
  new Request("https://stockpilot.test/api/v1/sales-orders", { headers });

describe("verified tenant authorization", () => {
  it("uses the verified session and database role despite forged identity headers", async () => {
    const resolveMember = vi.fn(
      async (_headers: Headers, _organizationId: string) => verifiedActor(["VIEWER"]),
    );
    const session = await requireTenantSession(
      makeRequest({
        "x-organization-id": "org-a",
        "x-user-id": "attacker",
        "x-user-role": "OWNER",
      }),
      resolveMember,
    );

    expect(session).toMatchObject({
      userId: "verified-user",
      userName: "Verified User",
      organizationId: "org-a",
      role: "VIEWER",
    });
    expect(resolveMember).toHaveBeenCalledOnce();
    expect(resolveMember.mock.calls[0][1]).toBe("org-a");
    expect(() => assertCanMutate(session, new Set<RoleKey>(["OWNER"]))).toThrow(
      SecurityError,
    );
  });

  it("rejects missing organization context even when forged identity headers exist", async () => {
    const resolveMember = vi.fn();
    await expect(
      requireTenantSession(
        makeRequest({ "x-user-id": "attacker", "x-user-role": "OWNER" }),
        resolveMember,
      ),
    ).rejects.toMatchObject({ status: 401, code: "UNAUTHORIZED" });
    expect(resolveMember).not.toHaveBeenCalled();
  });

  it("rejects a requested organization when membership verification fails", async () => {
    const resolveMember = vi.fn(async () => {
      throw new FinanceAuthError(
        403,
        "MEMBERSHIP_REQUIRED",
        "Active organization membership is required.",
      );
    });

    await expect(
      requireTenantSession(
        makeRequest({ "x-organization-id": "org-b", "x-user-id": "verified-user" }),
        resolveMember,
      ),
    ).rejects.toMatchObject({ status: 403, code: "MEMBERSHIP_REQUIRED" });
  });

  it("rejects payloads that try to switch to another tenant", () => {
    const session = {
      userId: "verified-user",
      userName: "Verified User",
      organizationId: "org-a",
      role: "OWNER" as const,
    };
    expect(() => ensurePayloadTenant(session, "org-b")).toThrow(
      "Cross-tenant access denied",
    );
  });
});
