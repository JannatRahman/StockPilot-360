import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: mocks.getSession } },
}));
vi.mock("@/server/shared/database/prisma", () => ({
  getPrisma: () => ({ membership: { findUnique: mocks.findUnique }, auditLog: { create: vi.fn() } }),
  prisma: { membership: { findUnique: mocks.findUnique }, auditLog: { create: vi.fn() } },
}));

import { GET as auditLogsGet, POST as auditLogsPost } from "@/app/api/v1/audit-logs/route";
import { GET as fulfillmentsGet, POST as fulfillmentsPost } from "@/app/api/v1/fulfillments/route";
import { GET as reportsGet, POST as reportsPost } from "@/app/api/v1/reports/route";
import { GET as reservationsGet, POST as reservationsPost } from "@/app/api/v1/reservations/route";
import { GET as salesOrdersGet, POST as salesOrdersPost } from "@/app/api/v1/sales-orders/route";
import { proxy, config as proxyConfig } from "@/proxy";
import { requireTenantSession } from "@/server/middleware/authorize";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";

function session(userId = "session-user") {
  return {
    user: { id: userId, email: "verified@example.test", name: "Verified User" },
    session: {
      id: `session-${userId}`,
      token: `token-${userId}`,
      userId,
      expiresAt: new Date(Date.now() + 60_000),
    },
  };
}

function membership(organizationId: string, roleKeys: string[] = ["VIEWER"]) {
  return {
    id: `membership-${organizationId}`,
    organizationId,
    userId: "session-user",
    status: "ACTIVE",
    organization: { status: "ACTIVE" },
    roles: roleKeys.map((key) => ({
      role: {
        key,
        permissions: key === "VIEWER" ? [{ permission: { key: "audit:read" } }] : [],
      },
    })),
  };
}

function request(
  url: string | undefined = "https://stockpilot.test/api/v1/sales-orders",
  headers: Record<string, string> = {},
  body?: unknown,
) {
  return new NextRequest(url ?? "https://stockpilot.test/api/v1/sales-orders", {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "x-organization-id": "org-a",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function responseStatus(handler: (request: Request) => Promise<Response>, req: Request) {
  return (await handler(req)).status;
}

beforeEach(() => {
  mocks.getSession.mockReset();
  mocks.findUnique.mockReset();
});

describe("default tenant-session authorization wiring", () => {
  it("uses Better Auth identity and database membership, ignoring forged user and role headers", async () => {
    mocks.getSession.mockResolvedValue(session());
    mocks.findUnique.mockResolvedValue(membership("org-a", ["VIEWER"]));

    const tenantSession = await requireTenantSession(
      request(undefined, {
        "x-user-id": "attacker",
        "x-user-role": "OWNER",
      }),
    );

    expect(tenantSession).toMatchObject({
      userId: "session-user",
      organizationId: "org-a",
      role: "VIEWER",
    });
    expect(mocks.getSession).toHaveBeenCalledOnce();
    expect(mocks.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId_userId: {
            organizationId: "org-a",
            userId: "session-user",
          },
        },
      }),
    );
  });

  it("rejects unauthenticated requests even with forged user, role, and organization headers", async () => {
    mocks.getSession.mockResolvedValue(null);

    await expect(
      requireTenantSession(
        request(undefined, {
          "x-organization-id": "org-a",
          "x-user-id": "attacker",
          "x-user-role": "OWNER",
        }),
      ),
    ).rejects.toMatchObject({ status: 401, code: "UNAUTHORIZED" });
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("treats x-organization-id only as a selector and denies non-member organizations", async () => {
    mocks.getSession.mockResolvedValue(session());
    mocks.findUnique.mockResolvedValue(null);

    await expect(
      requireTenantSession(
        request(undefined, {
          "x-organization-id": "org-b",
          "x-user-id": "session-user",
          "x-user-role": "OWNER",
        }),
      ),
    ).rejects.toMatchObject({ status: 403, code: "MEMBERSHIP_REQUIRED" });
    expect(mocks.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId_userId: {
            organizationId: "org-b",
            userId: "session-user",
          },
        },
      }),
    );
  });

  it("supports an explicitly selected second membership only after verifying it", async () => {
    mocks.getSession.mockResolvedValue(session());
    mocks.findUnique.mockResolvedValue(membership("org-b", ["FINANCE_OFFICER"]));

    const tenantSession = await requireTenantSession(
      request(undefined, { "x-organization-id": "org-b" }),
    );

    expect(tenantSession).toMatchObject({
      organizationId: "org-b",
      role: "FINANCE_OFFICER",
    });
  });
});

describe("affected route authorization", () => {
  const getHandlers = [
    ["sales orders", salesOrdersGet],
    ["reservations", reservationsGet],
    ["fulfillments", fulfillmentsGet],
    ["audit logs", auditLogsGet],
    ["reports", reportsGet],
  ] as const;

  it.each(getHandlers)("rejects unauthenticated %s requests", async (_name, handler) => {
    mocks.getSession.mockResolvedValue(null);
    expect(
      await responseStatus(
        handler,
        request(undefined, { "x-user-id": "attacker", "x-user-role": "OWNER" }),
      ),
    ).toBe(401);
  });

  it.each([
    ["sales orders", salesOrdersPost],
    ["reservations", reservationsPost],
    ["fulfillments", fulfillmentsPost],
    ["audit logs", auditLogsPost],
    ["reports", reportsPost],
  ] as const)("does not let forged OWNER role authorize %s mutations", async (_name, handler) => {
    mocks.getSession.mockResolvedValue(session());
    mocks.findUnique.mockResolvedValue(membership("org-a", ["VIEWER"]));

    expect(
      await responseStatus(
        handler,
        request(
          undefined,
          { "x-user-id": "attacker", "x-user-role": "OWNER" },
          {},
        ),
      ),
    ).toBe(403);
  });
});

describe("dashboard Proxy", () => {
  it("redirects anonymous dashboard and onboarding requests to login with a return path", async () => {
    mocks.getSession.mockResolvedValue(null);
    const response = await proxy(
      new NextRequest("https://stockpilot.test/dashboard/owner?tab=activity"),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("/login?");
    expect(response.headers.get("location")).toContain("callbackURL=");
  });

  it("passes verified sessions through and excludes public, auth, callback, and API routes", async () => {
    mocks.getSession.mockResolvedValue(session());
    const response = await proxy(new NextRequest("https://stockpilot.test/dashboard/owner"));
    expect(response.headers.get("x-middleware-next")).toBe("1");

    expect(unstable_doesMiddlewareMatch({ config: proxyConfig, url: "/dashboard/owner" })).toBe(true);
    expect(unstable_doesMiddlewareMatch({ config: proxyConfig, url: "/onboarding" })).toBe(true);
    for (const url of [
      "/",
      "/login",
      "/register",
      "/forgot-password",
      "/api/auth/callback/google",
      "/api/v1/organizations",
    ]) {
      expect(unstable_doesMiddlewareMatch({ config: proxyConfig, url })).toBe(false);
    }
  });
});
