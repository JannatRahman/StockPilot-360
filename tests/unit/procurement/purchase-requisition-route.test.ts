import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";

const authMock = vi.hoisted(() => ({ requireVerifiedOrgMember: vi.fn() }));
vi.mock("@/server/modules/core/auth-session", () => ({
  requireVerifiedOrgMember: authMock.requireVerifiedOrgMember,
  coreApiErrorResponse: (error: unknown) => Response.json({ error: error instanceof Error ? error.message : "Unauthorized" }, { status: 401 }),
}));

import { POST } from "@/app/api/v1/purchase-requisitions/route";

const actor: VerifiedFinanceActor = {
  userId: "user-a", email: "user@example.invalid", name: "User", organizationId: "org-a", membershipId: "member-a",
  roleKeys: ["PROCUREMENT_OFFICER"], permissions: new Set(["PURCHASE_REQUISITION_WRITE"]), isReadOnly: false,
};

function request() {
  return new Request("http://local/api/v1/purchase-requisitions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "CREATE", organizationId: "org-a" }),
  });
}

describe("purchase requisition deployment gate", () => {
  beforeEach(() => authMock.requireVerifiedOrgMember.mockReset());

  it("returns 503 after verified membership and required permission, without writes", async () => {
    authMock.requireVerifiedOrgMember.mockResolvedValue(actor);
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(authMock.requireVerifiedOrgMember).toHaveBeenCalledWith(expect.any(Headers), "org-a");
  });

  it("preserves RBAC denial before the unavailable response", async () => {
    authMock.requireVerifiedOrgMember.mockResolvedValue({ ...actor, permissions: new Set() });
    const response = await POST(request());
    expect(response.status).toBe(403);
  });
});
