import assert from "node:assert/strict";
import test from "node:test";
import type {
  InvitationStatus,
  MembershipStatus,
  OrganizationStatus,
} from "../../../src/generated/prisma-client/enums.ts";
import {
  resolveTenantContextWithDeps,
  type TenantMembershipRecord,
} from "../../../src/server/middleware/tenant-context.ts";
import {
  acceptInvitationWithTx,
  createInvitationWithTx,
  revokeInvitationWithTx,
  type InvitationRecord,
  type InvitationTx,
} from "../../../src/server/modules/invitations/invitations.service.ts";
import {
  assignMembershipRolesWithTx,
  removeMembershipWithTx,
  updateMembershipStatusWithTx,
  type MembershipMutationTx,
  type MembershipSummaryRecord,
} from "../../../src/server/modules/memberships/memberships.service.ts";
import {
  createOrganizationWithTx,
  type OrganizationTx,
} from "../../../src/server/modules/organizations/organizations.service.ts";
import {
  CANONICAL_PERMISSION_CATALOG,
  DEFAULT_TENANT_ROLE_TEMPLATES,
  OWNER_ROLE_KEY,
} from "../../../src/server/modules/permissions/permissions.service.ts";
import {
  createOrganizationRoleWithTx,
  deleteOrganizationRoleWithTx,
  type RolesTx,
} from "../../../src/server/modules/roles/roles.service.ts";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../../src/server/shared/errors/app-error.ts";
import type { AuthenticatedSession } from "../../../src/types/auth.ts";

interface InMemoryStore {
  seq: number;
  users: Map<string, { id: string; email: string; name: string | null }>;
  organizations: Map<
    string,
    {
      id: string;
      name: string;
      slug: string;
      status: OrganizationStatus;
      createdAt: Date;
      updatedAt: Date;
    }
  >;
  permissions: Map<string, { id: string; key: string; description: string }>;
  roles: Map<
    string,
    {
      id: string;
      organizationId: string;
      key: string;
      name: string;
      description: string | null;
      isSystem: boolean;
      createdAt: Date;
    }
  >;
  rolePermissions: Array<{ roleId: string; permissionId: string }>;
  memberships: Map<
    string,
    {
      id: string;
      organizationId: string;
      userId: string;
      status: MembershipStatus;
      createdAt: Date;
      updatedAt: Date;
    }
  >;
  membershipRoles: Array<{
    organizationId: string;
    membershipId: string;
    roleId: string;
  }>;
  invitations: Map<string, InvitationRecord>;
  auditLogs: Array<{
    id: string;
    organizationId: string;
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadata?: unknown;
  }>;
}

function createStore(): InMemoryStore {
  return {
    seq: 0,
    users: new Map([
      ["user-owner", { id: "user-owner", email: "owner@acme.test", name: "Owner One" }],
      ["user-invitee", { id: "user-invitee", email: "alice@acme.test", name: "Alice" }],
      ["user-other", { id: "user-other", email: "bob@other.test", name: "Bob" }],
    ]),
    organizations: new Map(),
    permissions: new Map(),
    roles: new Map(),
    rolePermissions: [],
    memberships: new Map(),
    membershipRoles: [],
    invitations: new Map(),
    auditLogs: [],
  };
}

function createTx(store: InMemoryStore) {
  const nextId = (prefix: string) => {
    store.seq += 1;
    return `${prefix}-${store.seq}`;
  };

  const buildMembershipSummary = (
    membershipId: string,
  ): MembershipSummaryRecord | null => {
    const mem = store.memberships.get(membershipId);
    if (!mem) return null;
    const user = store.users.get(mem.userId) ?? {
      id: mem.userId,
      email: "unknown@test",
      name: null,
    };
    const roleIds = store.membershipRoles
      .filter((mr) => mr.membershipId === mem.id)
      .map((mr) => mr.roleId);
    const roles = roleIds
      .map((roleId) => store.roles.get(roleId))
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .map((r) => ({ role: { id: r.id, key: r.key, name: r.name } }));

    return {
      ...mem,
      user: { ...user, image: null },
      roles,
    };
  };

  const tx = {
    organization: {
      async create({
        data,
      }: {
        data: { name: string; slug: string; status: OrganizationStatus };
      }) {
        for (const existing of store.organizations.values()) {
          if (existing.slug === data.slug) {
            throw Object.assign(new Error("Unique violation"), { code: "P2002" });
          }
        }
        const now = new Date();
        const org = { id: nextId("org"), ...data, createdAt: now, updatedAt: now };
        store.organizations.set(org.id, org);
        return org;
      },
      async findUnique({ where }: { where: { id: string } }) {
        return store.organizations.get(where.id) ?? null;
      },
      async update({
        where,
        data,
      }: {
        where: { id: string };
        data: { name?: string; slug?: string; status?: OrganizationStatus };
      }) {
        const existing = store.organizations.get(where.id);
        if (!existing) throw Object.assign(new Error("Not found"), { code: "P2025" });
        const updated = { ...existing, ...data, updatedAt: new Date() };
        store.organizations.set(where.id, updated);
        return updated;
      },
    },
    permission: {
      async createMany({
        data,
      }: {
        data: { key: string; description: string }[];
      }) {
        for (const item of data) {
          const exists = [...store.permissions.values()].some(
            (p) => p.key === item.key,
          );
          if (!exists) {
            const perm = { id: nextId("perm"), ...item };
            store.permissions.set(perm.id, perm);
          }
        }
      },
      async findMany() {
        return [...store.permissions.values()].sort((a, b) =>
          a.key.localeCompare(b.key),
        );
      },
    },
    role: {
      async create({
        data,
      }: {
        data: {
          organizationId: string;
          key: string;
          name: string;
          description: string | null;
          isSystem: boolean;
        };
      }) {
        const role = { id: nextId("role"), ...data, createdAt: new Date() };
        store.roles.set(role.id, role);
        return role;
      },
      async findFirst({
        where,
      }: {
        where: { id: string; organizationId: string };
      }) {
        const role = store.roles.get(where.id);
        if (!role || role.organizationId !== where.organizationId) return null;
        return {
          ...role,
          permissions: store.rolePermissions
            .filter((rp) => rp.roleId === role.id)
            .map((rp) => ({
              permission: store.permissions.get(rp.permissionId)!,
            })),
        };
      },
      async findMany({
        where,
      }: {
        where: { organizationId: string; id: { in: string[] } };
      }) {
        return [...store.roles.values()]
          .filter(
            (r) =>
              r.organizationId === where.organizationId &&
              where.id.in.includes(r.id),
          )
          .map((r) => ({ id: r.id, key: r.key, name: r.name }));
      },
      async update({
        where,
        data,
      }: {
        where: { id: string };
        data: { name?: string; description?: string | null };
      }) {
        const existing = store.roles.get(where.id)!;
        store.roles.set(where.id, { ...existing, ...data });
      },
      async delete({ where }: { where: { id: string } }) {
        store.roles.delete(where.id);
      },
    },
    rolePermission: {
      async createMany({
        data,
      }: {
        data: Array<{ roleId: string; permissionId: string }>;
      }) {
        for (const item of data) {
          const exists = store.rolePermissions.some(
            (rp) =>
              rp.roleId === item.roleId && rp.permissionId === item.permissionId,
          );
          if (!exists) store.rolePermissions.push(item);
        }
      },
      async deleteMany({ where }: { where: { roleId: string } }) {
        store.rolePermissions = store.rolePermissions.filter(
          (rp) => rp.roleId !== where.roleId,
        );
      },
    },
    membership: {
      async create({
        data,
      }: {
        data: { organizationId: string; userId: string; status: MembershipStatus };
      }) {
        const now = new Date();
        const mem = {
          id: nextId("mem"),
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        store.memberships.set(mem.id, mem);
        return mem;
      },
      async findFirst({
        where,
      }: {
        where: {
          id?: string;
          organizationId: string;
          user?: { email: string };
          userId?: string;
        };
      }) {
        for (const mem of store.memberships.values()) {
          if (mem.organizationId !== where.organizationId) continue;
          if (where.id && mem.id !== where.id) continue;
          if (where.userId && mem.userId !== where.userId) continue;
          if (where.user?.email) {
            const u = store.users.get(mem.userId);
            if (!u || u.email.toLowerCase() !== where.user.email.toLowerCase()) {
              continue;
            }
          }
          return buildMembershipSummary(mem.id);
        }
        return null;
      },
      async count({
        where,
      }: {
        where: {
          organizationId: string;
          status: "ACTIVE";
          id: { not: string };
          roles: { some: { role: { key: string } } };
        };
      }) {
        let count = 0;
        for (const mem of store.memberships.values()) {
          if (
            mem.organizationId !== where.organizationId ||
            mem.status !== where.status ||
            mem.id === where.id.not
          ) {
            continue;
          }
          const hasRoleKey = store.membershipRoles.some((mr) => {
            if (mr.membershipId !== mem.id) return false;
            const role = store.roles.get(mr.roleId);
            return role?.key === where.roles.some.role.key;
          });
          if (hasRoleKey) count += 1;
        }
        return count;
      },
      async update({
        where,
        data,
      }: {
        where: { id: string };
        data: { status: MembershipStatus };
      }) {
        const existing = store.memberships.get(where.id)!;
        const updated = { ...existing, ...data, updatedAt: new Date() };
        store.memberships.set(where.id, updated);
        return updated;
      },
      async delete({ where }: { where: { id: string } }) {
        store.memberships.delete(where.id);
        store.membershipRoles = store.membershipRoles.filter(
          (mr) => mr.membershipId !== where.id,
        );
      },
    },
    membershipRole: {
      async create(args: {
        data: { organizationId: string; membershipId: string; roleId: string };
      }) {
        store.membershipRoles.push(args.data);
      },
      async createMany({
        data,
      }: {
        data: Array<{
          organizationId: string;
          membershipId: string;
          roleId: string;
        }>;
      }) {
        for (const item of data) {
          const exists = store.membershipRoles.some(
            (mr) =>
              mr.membershipId === item.membershipId && mr.roleId === item.roleId,
          );
          if (!exists) store.membershipRoles.push(item);
        }
      },
      async deleteMany({
        where,
      }: {
        where: { organizationId: string; membershipId: string };
      }) {
        store.membershipRoles = store.membershipRoles.filter(
          (mr) =>
            !(
              mr.organizationId === where.organizationId &&
              mr.membershipId === where.membershipId
            ),
        );
      },
      async count({
        where,
      }: {
        where: { organizationId: string; roleId: string };
      }) {
        return store.membershipRoles.filter(
          (mr) =>
            mr.organizationId === where.organizationId &&
            mr.roleId === where.roleId,
        ).length;
      },
    },
    invitation: {
      async findFirst({
        where,
      }: {
        where: {
          id?: string;
          organizationId?: string;
          email?: string;
          status?: InvitationStatus;
        };
      }) {
        for (const inv of store.invitations.values()) {
          if (where.id && inv.id !== where.id) continue;
          if (where.organizationId && inv.organizationId !== where.organizationId) {
            continue;
          }
          if (where.email && inv.email !== where.email) continue;
          if (where.status && inv.status !== where.status) continue;
          return inv;
        }
        return null;
      },
      async findUnique({ where }: { where: { id: string } }) {
        const inv = store.invitations.get(where.id);
        if (!inv) return null;
        const org = store.organizations.get(inv.organizationId)!;
        const role = store.roles.get(inv.roleId)!;
        return {
          ...inv,
          organization: {
            id: org.id,
            name: org.name,
            slug: org.slug,
            status: org.status,
          },
          role: { id: role.id, key: role.key, name: role.name },
        };
      },
      async create({
        data,
      }: {
        data: {
          organizationId: string;
          email: string;
          roleId: string;
          tokenHash: string;
          status: "PENDING";
          invitedByUserId: string;
          expiresAt: Date;
        };
      }) {
        const now = new Date();
        const inv: InvitationRecord = {
          id: nextId("inv"),
          ...data,
          acceptedByUserId: null,
          acceptedAt: null,
          revokedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        store.invitations.set(inv.id, inv);
        return inv;
      },
      async update({
        where,
        data,
      }: {
        where: { id: string };
        data: {
          status: InvitationStatus;
          acceptedByUserId?: string;
          acceptedAt?: Date;
          revokedAt?: Date;
        };
      }) {
        const existing = store.invitations.get(where.id)!;
        const updated: InvitationRecord = {
          ...existing,
          ...data,
          updatedAt: new Date(),
        };
        store.invitations.set(where.id, updated);
        return updated;
      },
      async updateMany({
        where,
        data,
      }: {
        where: {
          organizationId?: string;
          email?: string;
          status: "PENDING";
          expiresAt: { lte: Date };
        };
        data: { status: "EXPIRED" };
      }) {
        for (const inv of store.invitations.values()) {
          if (where.organizationId && inv.organizationId !== where.organizationId) {
            continue;
          }
          if (
            inv.status === where.status &&
            inv.expiresAt.getTime() <= where.expiresAt.lte.getTime()
          ) {
            inv.status = data.status;
          }
        }
      },
      async count({
        where,
      }: {
        where: { organizationId: string; roleId: string; status: "PENDING" };
      }) {
        return [...store.invitations.values()].filter(
          (inv) =>
            inv.organizationId === where.organizationId &&
            inv.roleId === where.roleId &&
            inv.status === where.status,
        ).length;
      },
    },
    auditLog: {
      async create({
        data,
      }: {
        data: {
          organizationId: string;
          actorUserId: string | null;
          action: string;
          entityType: string;
          entityId: string;
          metadata?: unknown;
        };
      }) {
        const entry = { id: nextId("audit"), ...data };
        store.auditLogs.push(entry);
        return entry;
      },
    },
  };

  return tx;
}

function makeTenantRepo(store: InMemoryStore) {
  const buildTenantMembership = (memId: string): TenantMembershipRecord => {
    const mem = store.memberships.get(memId)!;
    const org = store.organizations.get(mem.organizationId)!;
    const roles = store.membershipRoles
      .filter((mr) => mr.membershipId === mem.id)
      .map((mr) => store.roles.get(mr.roleId)!)
      .map((role) => ({
        role: {
          id: role.id,
          key: role.key,
          name: role.name,
          permissions: store.rolePermissions
            .filter((rp) => rp.roleId === role.id)
            .map((rp) => ({
              permission: { key: store.permissions.get(rp.permissionId)!.key },
            })),
        },
      }));

    return {
      id: mem.id,
      organizationId: mem.organizationId,
      userId: mem.userId,
      status: mem.status,
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        status: org.status,
      },
      roles,
    };
  };

  return {
    async findUnique({
      where,
    }: {
      where: { organizationId_userId: { organizationId: string; userId: string } };
    }) {
      for (const mem of store.memberships.values()) {
        if (
          mem.organizationId === where.organizationId_userId.organizationId &&
          mem.userId === where.organizationId_userId.userId
        ) {
          return buildTenantMembership(mem.id);
        }
      }
      return null;
    },
    async findMany({
      where,
    }: {
      where: {
        userId: string;
        status: "ACTIVE";
        organization: { status: "ACTIVE" };
      };
    }) {
      const results: TenantMembershipRecord[] = [];
      for (const mem of store.memberships.values()) {
        const org = store.organizations.get(mem.organizationId);
        if (
          mem.userId === where.userId &&
          mem.status === where.status &&
          org?.status === where.organization.status
        ) {
          results.push(buildTenantMembership(mem.id));
        }
      }
      return results;
    },
  };
}

function makeAuthSession(user: { id: string; email: string; name: string | null }): AuthenticatedSession {
  return {
    user: { ...user, emailVerified: true, image: null },
    session: {
      id: `sess-${user.id}`,
      token: `tok-${user.id}`,
      expiresAt: new Date(Date.now() + 60_000),
      userId: user.id,
    },
  };
}

test("organization creation seeds default roles, assigns creator as ACTIVE Owner, and records audit log", async () => {
  const store = createStore();
  const tx = createTx(store);

  const created = await createOrganizationWithTx(
    tx as unknown as OrganizationTx,
    "user-owner",
    { name: "Acme Inventory Co." },
  );

  assert.equal(created.organization.slug, "acme-inventory-co");
  assert.equal(created.organization.status, "ACTIVE");
  assert.equal(created.membership.status, "ACTIVE");
  assert.equal(created.roles.length, DEFAULT_TENANT_ROLE_TEMPLATES.length);
  assert.equal(
    created.roles.some((r) => r.key === "super_admin" || r.key === "SUPER_ADMIN"),
    false,
  );
  assert.equal(store.permissions.size, CANONICAL_PERMISSION_CATALOG.length);
  assert.equal(store.auditLogs.some((a) => a.action === "organization.created"), true);

  const tenantCtx = await resolveTenantContextWithDeps({
    authenticate: async () =>
      makeAuthSession(store.users.get("user-owner")!),
    membershipRepo: makeTenantRepo(store),
  });

  assert.equal(tenantCtx.roles[0]?.key, OWNER_ROLE_KEY);
  assert.equal(tenantCtx.permissions.size, CANONICAL_PERMISSION_CATALOG.length);
});

test("invitation lifecycle handles creation, duplicate rejection, wrong-user rejection, acceptance, revocation, and expiration", async () => {
  const store = createStore();
  const tx = createTx(store);
  const { organization, roles } = await createOrganizationWithTx(
    tx as unknown as OrganizationTx,
    "user-owner",
    { name: "Acme" },
  );
  const managerRole = roles.find((r) => r.key === "inventory_manager")!;

  const { invitation, acceptToken } = await createInvitationWithTx(
    tx as unknown as InvitationTx,
    organization.id,
    "user-owner",
    { email: "Alice@Acme.test", roleId: managerRole.id },
  );
  assert.equal(invitation.email, "alice@acme.test");
  assert.equal(invitation.status, "PENDING");

  // Duplicate pending invitation blocked
  await assert.rejects(
    createInvitationWithTx(
      tx as unknown as InvitationTx,
      organization.id,
      "user-owner",
      { email: "alice@acme.test", roleId: managerRole.id },
    ),
    (error: unknown) => error instanceof ConflictError && error.statusCode === 409,
  );

  // Different email user cannot accept
  await assert.rejects(
    acceptInvitationWithTx(
      tx as unknown as InvitationTx,
      store.users.get("user-other")!,
      invitation.id,
      { token: acceptToken },
    ),
    (error: unknown) => error instanceof ForbiddenError && error.statusCode === 403,
  );

  // Wrong token rejected
  await assert.rejects(
    acceptInvitationWithTx(
      tx as unknown as InvitationTx,
      store.users.get("user-invitee")!,
      invitation.id,
      { token: "bad-token" },
    ),
    (error: unknown) => error instanceof ForbiddenError && error.statusCode === 403,
  );

  // Matching user + token accepts
  const accepted = await acceptInvitationWithTx(
    tx as unknown as InvitationTx,
    store.users.get("user-invitee")!,
    invitation.id,
    { token: acceptToken },
  );
  assert.equal(accepted.invitation.status, "ACCEPTED");

  // Re-accepting or re-inviting active member rejected
  await assert.rejects(
    acceptInvitationWithTx(
      tx as unknown as InvitationTx,
      store.users.get("user-invitee")!,
      invitation.id,
    ),
    (error: unknown) => error instanceof ConflictError && error.statusCode === 409,
  );
  await assert.rejects(
    createInvitationWithTx(
      tx as unknown as InvitationTx,
      organization.id,
      "user-owner",
      { email: "alice@acme.test", roleId: managerRole.id },
    ),
    (error: unknown) => error instanceof ConflictError && error.statusCode === 409,
  );

  // Revoke and re-invite workflow
  const { invitation: bobInvite } = await createInvitationWithTx(
    tx as unknown as InvitationTx,
    organization.id,
    "user-owner",
    { email: "bob@other.test", roleId: managerRole.id },
  );
  const revoked = await revokeInvitationWithTx(
    tx as unknown as InvitationTx,
    organization.id,
    "user-owner",
    bobInvite.id,
  );
  assert.equal(revoked.status, "REVOKED");

  // Expired invitation cannot be accepted, and new invite supersedes expired one
  const pastNow = new Date(Date.now() - 10 * 3_600_000);
  const { invitation: staleInvite } = await createInvitationWithTx(
    tx as unknown as InvitationTx,
    organization.id,
    "user-owner",
    { email: "bob@other.test", roleId: managerRole.id, expiresInHours: 1 },
    pastNow,
  );
  await assert.rejects(
    acceptInvitationWithTx(
      tx as unknown as InvitationTx,
      store.users.get("user-other")!,
      staleInvite.id,
    ),
    (error: unknown) => error instanceof ConflictError && error.statusCode === 409,
  );

  const { invitation: freshInvite } = await createInvitationWithTx(
    tx as unknown as InvitationTx,
    organization.id,
    "user-owner",
    { email: "bob@other.test", roleId: managerRole.id },
  );
  assert.equal(freshInvite.status, "PENDING");
});

test("last ACTIVE Owner protection blocks suspending, removing, or demoting last owner until a second owner exists", async () => {
  const store = createStore();
  const tx = createTx(store);

  const { organization, membership: ownerMem, roles } =
    await createOrganizationWithTx(
      tx as unknown as OrganizationTx,
      "user-owner",
      { name: "Owner Guard Org" },
    );
  const ownerRole = roles.find((r) => r.key === OWNER_ROLE_KEY)!;
  const viewerRole = roles.find((r) => r.key === "viewer_auditor")!;

  // Cannot suspend, remove, or demote the sole active owner
  await assert.rejects(
    updateMembershipStatusWithTx(
      tx as unknown as MembershipMutationTx,
      organization.id,
      "user-owner",
      ownerMem.id,
      "SUSPENDED",
    ),
    (error: unknown) => error instanceof ConflictError && error.statusCode === 409,
  );

  await assert.rejects(
    removeMembershipWithTx(
      tx as unknown as MembershipMutationTx,
      organization.id,
      "user-owner",
      ownerMem.id,
    ),
    (error: unknown) => error instanceof ConflictError && error.statusCode === 409,
  );

  await assert.rejects(
    assignMembershipRolesWithTx(
      tx as unknown as MembershipMutationTx,
      organization.id,
      "user-owner",
      ownerMem.id,
      [viewerRole.id],
    ),
    (error: unknown) => error instanceof ConflictError && error.statusCode === 409,
  );

  // Add second active member and promote to owner
  const { invitation } = await createInvitationWithTx(
    tx as unknown as InvitationTx,
    organization.id,
    "user-owner",
    { email: "alice@acme.test", roleId: viewerRole.id },
  );
  const accepted = await acceptInvitationWithTx(
    tx as unknown as InvitationTx,
    store.users.get("user-invitee")!,
    invitation.id,
  );

  await assignMembershipRolesWithTx(
    tx as unknown as MembershipMutationTx,
    organization.id,
    "user-owner",
    accepted.membershipId,
    [ownerRole.id],
  );

  // Now first owner can be demoted or suspended safely
  await assignMembershipRolesWithTx(
    tx as unknown as MembershipMutationTx,
    organization.id,
    "user-owner",
    ownerMem.id,
    [viewerRole.id],
  );
  assert.equal(
    store.auditLogs.some((a) => a.action === "membership.roles_assigned"),
    true,
  );
});

test("cross-tenant isolation and custom role protections prevent cross-org access and system role deletion", async () => {
  const store = createStore();
  const tx = createTx(store);

  const org1 = await createOrganizationWithTx(
    tx as unknown as OrganizationTx,
    "user-owner",
    { name: "Org One" },
  );
  const org2 = await createOrganizationWithTx(
    tx as unknown as OrganizationTx,
    "user-other",
    { name: "Org Two" },
  );

  // User-owner cannot resolve tenant context for Org Two
  await assert.rejects(
    resolveTenantContextWithDeps(
      {
        authenticate: async () => makeAuthSession(store.users.get("user-owner")!),
        membershipRepo: makeTenantRepo(store),
      },
      { organizationId: org2.organization.id },
    ),
    (error: unknown) => error instanceof ForbiddenError && error.statusCode === 403,
  );

  // Org One cannot assign an Org Two role to an Org One member
  const org2Viewer = org2.roles.find((r) => r.key === "viewer_auditor")!;
  await assert.rejects(
    assignMembershipRolesWithTx(
      tx as unknown as MembershipMutationTx,
      org1.organization.id,
      "user-owner",
      org1.membership.id,
      [org2Viewer.id],
    ),
    (error: unknown) => error instanceof NotFoundError && error.statusCode === 404,
  );

  // Org One cannot revoke Org Two's invitation
  const org2Invite = await createInvitationWithTx(
    tx as unknown as InvitationTx,
    org2.organization.id,
    "user-other",
    { email: "alice@acme.test", roleId: org2Viewer.id },
  );
  await assert.rejects(
    revokeInvitationWithTx(
      tx as unknown as InvitationTx,
      org1.organization.id,
      "user-owner",
      org2Invite.invitation.id,
    ),
    (error: unknown) => error instanceof NotFoundError && error.statusCode === 404,
  );

  // System role cannot be deleted; custom unassigned role can be deleted
  await assert.rejects(
    deleteOrganizationRoleWithTx(
      tx as unknown as RolesTx,
      org1.organization.id,
      "user-owner",
      org1.roles[0]!.id,
    ),
    (error: unknown) => error instanceof ForbiddenError && error.statusCode === 403,
  );

  const customRole = await createOrganizationRoleWithTx(
    tx as unknown as RolesTx,
    org1.organization.id,
    "user-owner",
    {
      name: "Catalog Editor",
      key: "catalog_editor",
      permissionKeys: ["product:read", "product:write"],
    },
  );
  await deleteOrganizationRoleWithTx(
    tx as unknown as RolesTx,
    org1.organization.id,
    "user-owner",
    customRole.id,
  );
  assert.equal(store.roles.has(customRole.id), false);
});
