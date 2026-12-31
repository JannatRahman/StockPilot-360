import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";

const authMock = vi.hoisted(() => ({ requireVerifiedOrgMember: vi.fn(), getPrisma: vi.fn() }));
vi.mock("@/server/modules/core/auth-session", () => ({
  requireVerifiedOrgMember: authMock.requireVerifiedOrgMember,
  coreApiErrorResponse: (error: unknown) => Response.json({ error: error instanceof Error ? error.message : "Unauthorized" }, { status: 401 }),
}));
vi.mock("@/server/shared/database/prisma", () => ({ getPrisma: authMock.getPrisma }));

import { POST } from "@/app/api/v1/purchase-requisitions/route";

const actor: VerifiedFinanceActor = {
  userId: "user-a", email: "user@example.invalid", name: "User", organizationId: "org-a", membershipId: "member-a",
  roleKeys: ["PROCUREMENT_OFFICER"], permissions: new Set(["PURCHASE_REQUISITION_WRITE"]), isReadOnly: false,
};

function request(body: Record<string, unknown> = { action: "CREATE", organizationId: "org-a" }) {
  return new Request("http://local/api/v1/purchase-requisitions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("purchase requisition route validation and authorization", () => {
  beforeEach(() => authMock.requireVerifiedOrgMember.mockReset());

  it("validates draft fields after verifying the requested organization membership", async () => {
    authMock.requireVerifiedOrgMember.mockResolvedValue(actor);
    const response = await POST(request());
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "VALIDATION_ERROR" });
    expect(authMock.requireVerifiedOrgMember).toHaveBeenCalledWith(expect.any(Headers), "org-a");
  });

  it("denies requisition mutations when the verified membership lacks the write permission", async () => {
    authMock.requireVerifiedOrgMember.mockResolvedValue({ ...actor, permissions: new Set() });
    const response = await POST(request({ action: "CREATE", organizationId: "org-a", title: "Paper", warehouseId: "wh-a", requiredDate: "2026-12-31", items: [{ productId: "p-a", quantity: "1" }] }));
    expect(response.status).toBe(403);
  });
});
