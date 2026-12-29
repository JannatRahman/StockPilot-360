import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { resolveFinanceActor } from "@/server/modules/finance/auth";

function makeFakePrisma(membership: unknown): PrismaClient {
  return {
    membership: {
      findUnique: vi.fn().mockResolvedValue(membership),
    },
  } as unknown as PrismaClient;
}

describe("Authentication & Tenant Context (resolveFinanceActor)", () => {
  it("rejects blank organizationId with 403", async () => {
    await expect(
      resolveFinanceActor(new Headers(), "   ", {
        prisma: makeFakePrisma(null),
        getSessionUser: async () => ({ id: "u1", email: "a@b.com", name: "A" }),
      }),
    ).rejects.toMatchObject({ status: 403, code: "MISSING_ORGANIZATION_CONTEXT" });
  });

  it("rejects unauthenticated requests with 401 even when spoofed headers are sent", async () => {
    const spoofed = new Headers({
      "x-user-id": "admin-spoof",
      "x-user-role": "OWNER",
      "x-organization-id": "org-spoof",
    });

    await expect(
      resolveFinanceActor(spoofed, "org-1", {
        prisma: makeFakePrisma(null),
        getSessionUser: async () => null,
      }),
    ).rejects.toMatchObject({ status: 401, code: "UNAUTHORIZED" });
  });

  it("rejects suspended or missing organization memberships with 403", async () => {
    const baseDeps = {
      getSessionUser: async () => ({ id: "u1", email: "u1@example.com", name: "U1" }),
    };

    await expect(
      resolveFinanceActor(new Headers(), "org-other", {
        ...baseDeps,
        prisma: makeFakePrisma(null),
      }),
    ).rejects.toMatchObject({ status: 403, code: "MEMBERSHIP_REQUIRED" });

    await expect(
      resolveFinanceActor(new Headers(), "org-other", {
        ...baseDeps,
        prisma: makeFakePrisma({ id: "m1", organizationId: "org-other", status: "SUSPENDED", roles: [] }),
      }),
    ).rejects.toMatchObject({ status: 403, code: "MEMBERSHIP_REQUIRED" });
  });

  it("resolves active membership, marks AUDITOR read-only, and aggregates permissions", async () => {
    const prisma = makeFakePrisma({
      id: "mem-1",
      organizationId: "org-1",
      status: "ACTIVE",
      roles: [
        {
          role: {
            key: "auditor",
            permissions: [
              { permission: { key: "FINANCE_REPORT_READ" } },
              { permission: { key: "AP_READ" } },
            ],
          },
        },
      ],
    });

    const actor = await resolveFinanceActor(new Headers(), "org-1", {
      prisma,
      getSessionUser: async () => ({ id: "u1", email: "aud@example.com", name: "Auditor" }),
    });

    expect(actor.organizationId).toBe("org-1");
    expect(actor.roleKeys).toEqual(["AUDITOR"]);
    expect(actor.isReadOnly).toBe(true);
    expect(actor.permissions.has("FINANCE_REPORT_READ")).toBe(true);
    expect(actor.permissions.has("SUPPLIER_INVOICE_WRITE")).toBe(false);
  });
});
