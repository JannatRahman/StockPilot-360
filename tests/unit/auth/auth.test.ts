import assert from "node:assert/strict";
import test from "node:test";
import {
  requireSessionFromLookup,
  resolveSessionFromAuthApi,
} from "../../../src/server/auth/session-helpers.ts";
import { createAuthenticator } from "../../../src/server/middleware/authenticate.ts";
import {
  extractRequestedOrganizationId,
  resolveTenantContextWithDeps,
  type TenantMembershipRecord,
  type TenantMembershipRepository,
} from "../../../src/server/middleware/tenant-context.ts";
import {
  BadRequestError,
  ForbiddenError,
  UnauthorizedError,
} from "../../../src/server/shared/errors/app-error.ts";

import type { AuthenticatedSession } from "../../../src/types/auth.ts";

function makeSession(overrides?: {
  name?: string | null;
  expiresAt?: Date;
}): AuthenticatedSession {
  return {
    user: {
      id: "user-1",
      email: "ada@example.com",
      name: overrides?.name !== undefined ? overrides.name : "Ada Lovelace",
      emailVerified: true,
      image: null,
    },
    session: {
      id: "session-1",
      token: "tok-1",
      expiresAt: overrides?.expiresAt ?? new Date(Date.now() + 60_000),
      userId: "user-1",
    },
  };
}

function makeMembership(
  overrides?: Partial<TenantMembershipRecord>,
): TenantMembershipRecord {
  return {
    id: overrides?.id ?? "mem-1",
    organizationId: overrides?.organizationId ?? "org-1",
    userId: overrides?.userId ?? "user-1",
    status: overrides?.status ?? "ACTIVE",
    organization: overrides?.organization ?? {
      id: overrides?.organizationId ?? "org-1",
      name: "Acme Corp",
      slug: "acme-corp",
      status: "ACTIVE",
    },
    roles: overrides?.roles ?? [
      {
        role: {
          id: "role-1",
          key: "owner",
          name: "Organization Owner",
          permissions: [
            { permission: { key: "product:read" } },
            { permission: { key: "inventory:adjust" } },
          ],
        },
      },
    ],
  };
}

function makeRepo(records: TenantMembershipRecord[]): TenantMembershipRepository {
  return {
    async findUnique({ where }) {
      const { organizationId, userId } = where.organizationId_userId;
      return (
        records.find(
          (record) =>
            record.organizationId === organizationId && record.userId === userId,
        ) ?? null
      );
    },
    async findMany({ where }) {
      return records.filter(
        (record) =>
          record.userId === where.userId &&
          record.status === where.status &&
          record.organization.status === where.organization.status,
      );
    },
  };
}

test("resolveSessionFromAuthApi returns null when unauthenticated or expired", async () => {
  const headers = new Headers();

  assert.equal(await resolveSessionFromAuthApi(async () => null, headers), null);
  assert.equal(
    await resolveSessionFromAuthApi(
      async () => makeSession({ expiresAt: new Date(Date.now() - 1_000) }),
      headers,
    ),
    null,
  );
  assert.equal(
    await resolveSessionFromAuthApi(
      async () => ({
        user: { id: "u1", email: "a@b.c" },
        session: { id: "s1", token: "t1", expiresAt: new Date(Date.now() + 10_000), userId: "other-user" },
      }),
      headers,
    ),
    null,
  );
});

test("resolveSessionFromAuthApi preserves nullable User.name", async () => {
  const session = await resolveSessionFromAuthApi(
    async () => makeSession({ name: null }),
    new Headers(),
  );

  assert.ok(session);
  assert.equal(session.user.name, null);
  assert.equal(session.user.id, "user-1");
});

test("requireSessionFromLookup and createAuthenticator throw 401 when unauthenticated", async () => {
  await assert.rejects(
    requireSessionFromLookup(async () => null, new Headers()),
    (error: unknown) =>
      error instanceof UnauthorizedError && error.statusCode === 401,
  );

  const authenticate = createAuthenticator(async () => null);
  await assert.rejects(
    authenticate(new Headers()),
    (error: unknown) =>
      error instanceof UnauthorizedError && error.statusCode === 401,
  );
});

test("extractRequestedOrganizationId rejects blank header values", () => {
  const headers = new Headers({ "x-organization-id": "   " });
  assert.throws(
    () => extractRequestedOrganizationId({ headers }),
    (error: unknown) => error instanceof BadRequestError && error.statusCode === 400,
  );
});

test("resolveTenantContextWithDeps resolves single active organization and permissions", async () => {
  const session = makeSession();
  const membership = makeMembership();

  const ctx = await resolveTenantContextWithDeps({
    authenticate: async () => session,
    membershipRepo: makeRepo([membership]),
  });

  assert.equal(ctx.organization.id, "org-1");
  assert.equal(ctx.membership.id, "mem-1");
  assert.equal(ctx.roles.length, 1);
  assert.equal(ctx.permissions.has("product:read"), true);
  assert.equal(ctx.permissions.has("inventory:adjust"), true);
});

test("resolveTenantContextWithDeps rejects users without active memberships", async () => {
  await assert.rejects(
    resolveTenantContextWithDeps({
      authenticate: async () => makeSession(),
      membershipRepo: makeRepo([]),
    }),
    (error: unknown) => error instanceof ForbiddenError && error.statusCode === 403,
  );
});

test("resolveTenantContextWithDeps requires explicit header when user has multiple active orgs", async () => {
  const records = [
    makeMembership({ id: "mem-1", organizationId: "org-1" }),
    makeMembership({
      id: "mem-2",
      organizationId: "org-2",
      organization: {
        id: "org-2",
        name: "Beta Co",
        slug: "beta-co",
        status: "ACTIVE",
      },
    }),
  ];

  await assert.rejects(
    resolveTenantContextWithDeps({
      authenticate: async () => makeSession(),
      membershipRepo: makeRepo(records),
    }),
    (error: unknown) => error instanceof BadRequestError && error.statusCode === 400,
  );

  const ctx = await resolveTenantContextWithDeps(
    {
      authenticate: async () => makeSession(),
      membershipRepo: makeRepo(records),
    },
    { headers: new Headers({ "x-organization-id": "org-2" }) },
  );

  assert.equal(ctx.organization.id, "org-2");
});

test("resolveTenantContextWithDeps rejects client-supplied organizationId without active membership or active org", async () => {
  const repo = makeRepo([
    makeMembership({ id: "mem-1", organizationId: "org-1", status: "INVITED" }),
    makeMembership({
      id: "mem-2",
      organizationId: "org-suspended",
      status: "ACTIVE",
      organization: {
        id: "org-suspended",
        name: "Suspended Org",
        slug: "suspended-org",
        status: "SUSPENDED",
      },
    }),
  ]);

  await assert.rejects(
    resolveTenantContextWithDeps(
      { authenticate: async () => makeSession(), membershipRepo: repo },
      { organizationId: "org-other" },
    ),
    (error: unknown) => error instanceof ForbiddenError && error.statusCode === 403,
  );

  await assert.rejects(
    resolveTenantContextWithDeps(
      { authenticate: async () => makeSession(), membershipRepo: repo },
      { organizationId: "org-1" },
    ),
    (error: unknown) => error instanceof ForbiddenError && error.statusCode === 403,
  );

  await assert.rejects(
    resolveTenantContextWithDeps(
      { authenticate: async () => makeSession(), membershipRepo: repo },
      { organizationId: "org-suspended" },
    ),
    (error: unknown) => error instanceof ForbiddenError && error.statusCode === 403,
  );
});
