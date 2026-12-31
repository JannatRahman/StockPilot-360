import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assignOwnerMembershipRoles,
  createOwnerInvitation,
  listOwnerInvitations,
  listOwnerMemberships,
  listAllOwnerInvitations,
  listAllOwnerMemberships,
  listOwnerRoles,
  mapOwnerInvitation,
  mapOwnerMembership,
  removeOwnerMembership,
  revokeOwnerInvitation,
  updateOwnerMembershipStatus,
} from "@/lib/owner-members-api";
import type {
  OwnerInvitationApiRecord,
  OwnerMembershipApiRecord,
} from "@/types/owner-api";

const pageMeta = {
  page: 2,
  pageSize: 10,
  total: 21,
  totalPages: 3,
  hasNextPage: true,
  hasPreviousPage: true,
};

const member: OwnerMembershipApiRecord = {
  id: "membership-1",
  organizationId: "org-selected",
  userId: "user-1",
  status: "ACTIVE",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
  user: { id: "user-1", name: "Ari User", email: "ari@example.test", image: null },
  roles: [
    { role: { id: "role-manager", key: "inventory_manager", name: "Inventory Manager" } },
    { role: { id: "role-viewer", key: "viewer_auditor", name: "Viewer / Auditor" } },
  ],
};

const invitation: OwnerInvitationApiRecord = {
  id: "invitation-1",
  organizationId: "org-selected",
  email: "invitee@example.test",
  roleId: "role-manager",
  status: "PENDING",
  invitedByUserId: "user-1",
  acceptedByUserId: null,
  expiresAt: "2027-01-01T00:00:00.000Z",
  acceptedAt: null,
  revokedAt: null,
  createdAt: "2026-12-29T00:00:00.000Z",
  updatedAt: "2026-12-29T00:00:00.000Z",
  role: { id: "role-manager", key: "inventory_manager", name: "Inventory Manager" },
  invitedBy: { id: "user-1", name: null, email: "ari@example.test" },
};

function success(data: unknown, meta?: Record<string, unknown>) {
  return new Response(JSON.stringify({ ok: true, data, ...(meta ? { meta } : {}) }));
}

function callBody(call: readonly unknown[]) {
  return JSON.parse(String((call[1] as RequestInit | undefined)?.body));
}

function expectOrganizationHeader(fetchMock: ReturnType<typeof vi.fn>) {
  for (const call of fetchMock.mock.calls) {
    const headers = new Headers(call[1]?.headers);
    expect(headers.get("x-organization-id")).toBe("org-selected");
    const url = new URL(String(call[0]), "http://localhost");
    expect(url.searchParams.has("organizationId")).toBe(false);
    const body = call[1]?.body;
    if (typeof body === "string") {
      expect(JSON.parse(body)).not.toHaveProperty("organizationId");
    }
  }
}

describe("Owner memberships and invitations API adapter", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists members with filters, pagination metadata, and explicit tenant selection", async () => {
    const fetchMock = vi.fn().mockResolvedValue(success([member], pageMeta));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      listOwnerMemberships("org-selected", {
        page: 2,
        pageSize: 10,
        status: "ACTIVE",
        search: "Ari",
      }),
    ).resolves.toMatchObject({
      ...pageMeta,
      items: [{ id: "membership-1", roles: [{ id: "role-manager" }, { id: "role-viewer" }] }],
    });
    expect(String(fetchMock.mock.calls[0][0])).toContain("page=2&pageSize=10");
    expect(String(fetchMock.mock.calls[0][0])).toContain("status=ACTIVE&search=Ari");
    expectOrganizationHeader(fetchMock);
  });

  it("lists invitations with status filters and pagination metadata", async () => {
    const fetchMock = vi.fn().mockResolvedValue(success([invitation], pageMeta));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      listOwnerInvitations("org-selected", { page: 2, pageSize: 10, status: "PENDING" }),
    ).resolves.toMatchObject({ ...pageMeta, items: [{ id: "invitation-1", status: "pending" }] });
    expect(String(fetchMock.mock.calls[0][0])).toContain("status=PENDING");
    expectOrganizationHeader(fetchMock);
  });

  it("loads every membership page and stops at the returned totalPages", async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const page = Number(new URL(String(input), "http://localhost").searchParams.get("page"));
      const pageItems = [1, 2, 3].includes(page) ? [{ ...member, id: `membership-${page}` }] : [];
      return Promise.resolve(success(pageItems, {
        page,
        pageSize: 100,
        total: 201,
        totalPages: 3,
        hasNextPage: page < 3,
        hasPreviousPage: page > 1,
      }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(listAllOwnerMemberships("org-selected", { search: "Ari" })).resolves.toMatchObject([
      { id: "membership-1" },
      { id: "membership-2" },
      { id: "membership-3" },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls.map(([url]) => new URL(String(url), "http://localhost").searchParams.get("page")).sort()).toEqual(["1", "2", "3"]);
    expectOrganizationHeader(fetchMock);
  });

  it("loads every invitation page and stops at the returned totalPages", async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const page = Number(new URL(String(input), "http://localhost").searchParams.get("page"));
      return Promise.resolve(success([{ ...invitation, id: `invitation-${page}` }], {
        page,
        pageSize: 100,
        total: 101,
        totalPages: 2,
        hasNextPage: page < 2,
        hasPreviousPage: page > 1,
      }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(listAllOwnerInvitations("org-selected", { status: "PENDING" })).resolves.toMatchObject([
      { id: "invitation-1" },
      { id: "invitation-2" },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map(([url]) => new URL(String(url), "http://localhost").searchParams.get("page")).sort()).toEqual(["1", "2"]);
    expectOrganizationHeader(fetchMock);
  });

  it("rejects a full-list request when a later membership page fails", async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const page = new URL(String(input), "http://localhost").searchParams.get("page");
      return Promise.resolve(page === "1"
        ? success([member], { page: 1, pageSize: 100, total: 101, totalPages: 2, hasNextPage: true, hasPreviousPage: false })
        : new Response(JSON.stringify({ ok: false, error: { code: "FORBIDDEN", message: "Membership access denied." } }), { status: 403 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(listAllOwnerMemberships("org-selected")).rejects.toMatchObject({
      name: "ApiError",
      status: 403,
      message: "Membership access denied.",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expectOrganizationHeader(fetchMock);
  });

  it("rejects a full-list request when a later invitation page fails", async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const page = new URL(String(input), "http://localhost").searchParams.get("page");
      return Promise.resolve(page === "1"
        ? success([invitation], { page: 1, pageSize: 100, total: 101, totalPages: 2, hasNextPage: true, hasPreviousPage: false })
        : new Response(JSON.stringify({ ok: false, error: { code: "CONFLICT", message: "Invitation page conflict." } }), { status: 409 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(listAllOwnerInvitations("org-selected")).rejects.toMatchObject({
      name: "ApiError",
      status: 409,
      message: "Invitation page conflict.",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expectOrganizationHeader(fetchMock);
  });

  it("creates an invitation with the exact payload and preserves the returned token", async () => {
    const response = { invitation, acceptToken: "opaque-accept-token" };
    const fetchMock = vi.fn().mockResolvedValue(success(response));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      createOwnerInvitation("org-selected", {
        email: "invitee@example.test",
        roleId: "role-manager",
        expiresInHours: 72,
      }),
    ).resolves.toEqual(response);
    expect(fetchMock.mock.calls[0][1]?.method).toBe("POST");
    expect(callBody(fetchMock.mock.calls[0])).toEqual({
      email: "invitee@example.test",
      roleId: "role-manager",
      expiresInHours: 72,
    });
    expectOrganizationHeader(fetchMock);
  });

  it("looks up the organization role records", async () => {
    const role = {
      id: "role-manager",
      organizationId: "org-selected",
      key: "inventory_manager",
      name: "Inventory Manager",
      description: null,
      isSystem: true,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
      permissions: [],
      _count: { memberships: 1 },
    };
    const fetchMock = vi.fn().mockResolvedValue(success([role]));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listOwnerRoles("org-selected")).resolves.toEqual([role]);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/roles");
    expectOrganizationHeader(fetchMock);
  });

  it("assigns all supplied role IDs with PUT", async () => {
    const fetchMock = vi.fn().mockResolvedValue(success(member));
    vi.stubGlobal("fetch", fetchMock);

    await assignOwnerMembershipRoles("org-selected", "membership/1", ["role-manager", "role-viewer"]);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/memberships/membership%2F1/roles");
    expect(fetchMock.mock.calls[0][1]?.method).toBe("PUT");
    expect(callBody(fetchMock.mock.calls[0])).toEqual({ roleIds: ["role-manager", "role-viewer"] });
    expectOrganizationHeader(fetchMock);
  });

  it("updates membership status with PATCH", async () => {
    const fetchMock = vi.fn().mockResolvedValue(success({ ...member, status: "SUSPENDED" }));
    vi.stubGlobal("fetch", fetchMock);

    await updateOwnerMembershipStatus("org-selected", "membership-1", "SUSPENDED");
    expect(fetchMock.mock.calls[0][1]?.method).toBe("PATCH");
    expect(callBody(fetchMock.mock.calls[0])).toEqual({ status: "SUSPENDED" });
    expectOrganizationHeader(fetchMock);
  });

  it("removes a member with DELETE", async () => {
    const fetchMock = vi.fn().mockResolvedValue(success({ removed: true, membershipId: "membership-1" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(removeOwnerMembership("org-selected", "membership-1")).resolves.toEqual({
      removed: true,
      membershipId: "membership-1",
    });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/memberships/membership-1");
    expect(fetchMock.mock.calls[0][1]?.method).toBe("DELETE");
    expectOrganizationHeader(fetchMock);
  });

  it("revokes an invitation with POST and no request body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(success({ ...invitation, status: "REVOKED" }));
    vi.stubGlobal("fetch", fetchMock);

    await revokeOwnerInvitation("org-selected", "invitation-1");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/invitations/invitation-1/revoke");
    expect(fetchMock.mock.calls[0][1]?.method).toBe("POST");
    expect(fetchMock.mock.calls[0][1]?.body).toBeUndefined();
    expectOrganizationHeader(fetchMock);
  });

  it("preserves backend error messages and status codes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: false, error: { code: "CONFLICT", message: "Cannot suspend the last owner." } }), {
        status: 409,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(updateOwnerMembershipStatus("org-selected", "membership-1", "SUSPENDED"))
      .rejects.toMatchObject({ name: "ApiError", status: 409, message: "Cannot suspend the last owner." });
  });

  it("maps API statuses without discarding the backend value or unavailable fields", () => {
    const mapped = mapOwnerMembership({
      ...member,
      status: "INVITED",
      user: { ...member.user, name: null, image: null },
    });
    expect(mapped).toMatchObject({
      name: null,
      image: null,
      status: "invited",
      apiStatus: "INVITED",
      roles: member.roles.map(({ role }) => role),
    });
    expect(mapped).not.toHaveProperty("lastActiveAt");
    expect(mapped).not.toHaveProperty("department");

    expect(mapOwnerMembership({ ...member, status: "ACTIVE" }).status).toBe("active");
    expect(mapOwnerMembership({ ...member, status: "SUSPENDED" })).toMatchObject({
      status: "inactive",
      apiStatus: "SUSPENDED",
    });
  });

  it("maps invitation statuses and keeps createdAt separate from email delivery", () => {
    expect(mapOwnerInvitation(invitation)).toMatchObject({
      status: "pending",
      apiStatus: "PENDING",
      createdAt: invitation.createdAt,
      expiresAt: invitation.expiresAt,
      invitedBy: { name: null, email: "ari@example.test" },
    });
    for (const [apiStatus, status] of [
      ["ACCEPTED", "accepted"],
      ["REVOKED", "cancelled"],
      ["EXPIRED", "expired"],
    ] as const) {
      expect(mapOwnerInvitation({ ...invitation, status: apiStatus })).toMatchObject({
        status,
        apiStatus,
      });
    }

    const createResponseInvitation = mapOwnerInvitation({
      ...invitation,
      role: undefined,
      invitedBy: undefined,
    });
    expect(createResponseInvitation.role).toBeNull();
    expect(createResponseInvitation.invitedBy).toBeNull();
    expect(createResponseInvitation).not.toHaveProperty("sentAt");
  });

  it("requires a selected organization and never substitutes a hardcoded ID", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(listOwnerMemberships("  ")).rejects.toThrow("Select an organization");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
