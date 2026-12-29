import type { MembershipStatus } from "../../../generated/prisma-client/enums.ts";
import type { PaginatedResult, PaginationParams } from "../../../types/api.ts";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors/app-error.ts";
import { runInTransaction } from "../../shared/transactions/index.ts";
import { createPaginatedResult } from "../../shared/utils/pagination.ts";
import { recordAuditLog, type AuditLogWriter } from "../audit/audit.service.ts";
import { OWNER_ROLE_KEY } from "../permissions/permissions.service.ts";

export interface MembershipSummaryRecord {
  id: string;
  organizationId: string;
  userId: string;
  status: MembershipStatus;
  createdAt: Date;
  updatedAt: Date;
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  };
  roles: Array<{
    role: {
      id: string;
      key: string;
      name: string;
    };
  }>;
}

export interface MembershipListQuery extends PaginationParams {
  status?: MembershipStatus;
  search?: string;
}

export interface MembershipMutationTx extends AuditLogWriter {
  $queryRaw?: (
    strings: TemplateStringsArray,
    ...values: unknown[]
  ) => Promise<unknown>;
  membership: {
    findFirst(args: {
      where: { id: string; organizationId: string };
      include?: unknown;
    }): Promise<MembershipSummaryRecord | null>;
    count(args: {
      where: {
        organizationId: string;
        status: "ACTIVE";
        id: { not: string };
        roles: { some: { role: { key: string } } };
      };
    }): Promise<number>;
    update(args: {
      where: { id: string };
      data: { status: MembershipStatus };
    }): Promise<unknown>;
    delete(args: { where: { id: string } }): Promise<unknown>;
  };
  role: {
    findMany(args: {
      where: { organizationId: string; id: { in: string[] } };
      select?: { id: true; key: true; name: true };
    }): Promise<Array<{ id: string; key: string; name: string }>>;
  };
  membershipRole: {
    deleteMany(args: {
      where: { organizationId: string; membershipId: string };
    }): Promise<unknown>;
    createMany(args: {
      data: Array<{
        organizationId: string;
        membershipId: string;
        roleId: string;
      }>;
      skipDuplicates: boolean;
    }): Promise<unknown>;
  };
}

function membershipHasOwnerRole(
  membership: Pick<MembershipSummaryRecord, "roles">,
): boolean {
  return membership.roles.some((entry) => entry.role.key === OWNER_ROLE_KEY);
}

/**
 * Prevents removing, suspending, or demoting the last ACTIVE organization owner.
 */
export async function assertNotLastActiveOwner(
  tx: MembershipMutationTx,
  organizationId: string,
  targetMembershipId: string,
): Promise<void> {
  if (typeof tx.$queryRaw === "function") {
    await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${organizationId} FOR UPDATE`;
  }

  const otherActiveOwners = await tx.membership.count({
    where: {
      organizationId,
      status: "ACTIVE",
      id: { not: targetMembershipId },
      roles: {
        some: {
          role: {
            key: OWNER_ROLE_KEY,
          },
        },
      },
    },
  });

  if (otherActiveOwners === 0) {
    throw new ConflictError(
      "Cannot remove, suspend, or demote the last active organization owner.",
    );
  }
}

export async function updateMembershipStatusWithTx(
  tx: MembershipMutationTx,
  organizationId: string,
  actorUserId: string,
  membershipId: string,
  status: MembershipStatus,
) {
  const existing = await tx.membership.findFirst({
    where: { id: membershipId, organizationId },
    include: {
      user: { select: { id: true, name: true, email: true, image: true } },
      roles: {
        include: { role: { select: { id: true, key: true, name: true } } },
      },
    },
  });

  if (!existing) {
    throw new NotFoundError("Membership not found in this organization.");
  }

  if (
    existing.status === "ACTIVE" &&
    status !== "ACTIVE" &&
    membershipHasOwnerRole(existing)
  ) {
    await assertNotLastActiveOwner(tx, organizationId, membershipId);
  }

  await tx.membership.update({
    where: { id: membershipId },
    data: { status },
  });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "membership.status_updated",
    entityType: "Membership",
    entityId: membershipId,
    metadata: {
      targetUserId: existing.userId,
      previousStatus: existing.status,
      newStatus: status,
    },
  });
}

export async function assignMembershipRolesWithTx(
  tx: MembershipMutationTx,
  organizationId: string,
  actorUserId: string,
  membershipId: string,
  roleIds: string[],
) {
  const uniqueRoleIds = [...new Set(roleIds.map((id) => id.trim()))].filter(Boolean);
  if (uniqueRoleIds.length === 0) {
    throw new ValidationError("At least one roleId must be assigned.", [
      { field: "roleIds", message: "Assign at least one role." },
    ]);
  }

  const existing = await tx.membership.findFirst({
    where: { id: membershipId, organizationId },
    include: {
      user: { select: { id: true, name: true, email: true, image: true } },
      roles: {
        include: { role: { select: { id: true, key: true, name: true } } },
      },
    },
  });

  if (!existing) {
    throw new NotFoundError("Membership not found in this organization.");
  }

  const targetRoles = await tx.role.findMany({
    where: {
      organizationId,
      id: { in: uniqueRoleIds },
    },
    select: { id: true, key: true, name: true },
  });

  if (targetRoles.length !== uniqueRoleIds.length) {
    throw new NotFoundError(
      "One or more specified roles do not belong to this organization.",
    );
  }

  const keepsOwnerRole = targetRoles.some((role) => role.key === OWNER_ROLE_KEY);
  if (
    existing.status === "ACTIVE" &&
    membershipHasOwnerRole(existing) &&
    !keepsOwnerRole
  ) {
    await assertNotLastActiveOwner(tx, organizationId, membershipId);
  }

  await tx.membershipRole.deleteMany({
    where: { organizationId, membershipId },
  });

  await tx.membershipRole.createMany({
    data: uniqueRoleIds.map((roleId) => ({
      organizationId,
      membershipId,
      roleId,
    })),
    skipDuplicates: true,
  });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "membership.roles_assigned",
    entityType: "Membership",
    entityId: membershipId,
    metadata: {
      targetUserId: existing.userId,
      previousRoleKeys: existing.roles.map((r) => r.role.key),
      newRoleKeys: targetRoles.map((r) => r.key),
    },
  });
}

export async function removeMembershipWithTx(
  tx: MembershipMutationTx,
  organizationId: string,
  actorUserId: string,
  membershipId: string,
) {
  const existing = await tx.membership.findFirst({
    where: { id: membershipId, organizationId },
    include: {
      user: { select: { id: true, name: true, email: true, image: true } },
      roles: {
        include: { role: { select: { id: true, key: true, name: true } } },
      },
    },
  });

  if (!existing) {
    throw new NotFoundError("Membership not found in this organization.");
  }

  if (existing.status === "ACTIVE" && membershipHasOwnerRole(existing)) {
    await assertNotLastActiveOwner(tx, organizationId, membershipId);
  }

  await tx.membership.delete({
    where: { id: membershipId },
  });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "membership.removed",
    entityType: "Membership",
    entityId: membershipId,
    metadata: {
      targetUserId: existing.userId,
      targetEmail: existing.user.email,
      removedRoleKeys: existing.roles.map((r) => r.role.key),
    },
  });
}

export async function listOrganizationMemberships(
  organizationId: string,
  query: MembershipListQuery,
): Promise<PaginatedResult<MembershipSummaryRecord>> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  const trimmedSearch = query.search?.trim();

  const where = {
    organizationId,
    ...(query.status ? { status: query.status } : {}),
    ...(trimmedSearch
      ? {
          user: {
            OR: [
              { email: { contains: trimmedSearch, mode: "insensitive" as const } },
              { name: { contains: trimmedSearch, mode: "insensitive" as const } },
            ],
          },
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.membership.findMany({
      where,
      orderBy: { createdAt: "asc" },
      skip: query.skip,
      take: query.take,
      include: {
        user: {
          select: { id: true, name: true, email: true, image: true },
        },
        roles: {
          include: {
            role: {
              select: { id: true, key: true, name: true },
            },
          },
        },
      },
    }),
    prisma.membership.count({ where }),
  ]);

  return createPaginatedResult(items, total, query);
}

export async function getOrganizationMembership(
  organizationId: string,
  membershipId: string,
): Promise<MembershipSummaryRecord> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  const membership = await prisma.membership.findFirst({
    where: { id: membershipId, organizationId },
    include: {
      user: {
        select: { id: true, name: true, email: true, image: true },
      },
      roles: {
        include: {
          role: {
            select: { id: true, key: true, name: true },
          },
        },
      },
    },
  });

  if (!membership) {
    throw new NotFoundError("Membership not found in this organization.");
  }

  return membership;
}

export async function updateMembershipStatus(
  organizationId: string,
  actorUserId: string,
  membershipId: string,
  status: MembershipStatus,
): Promise<MembershipSummaryRecord> {
  await runInTransaction((tx) =>
    updateMembershipStatusWithTx(
      tx as unknown as MembershipMutationTx,
      organizationId,
      actorUserId,
      membershipId,
      status,
    ),
  );
  return getOrganizationMembership(organizationId, membershipId);
}

export async function assignMembershipRoles(
  organizationId: string,
  actorUserId: string,
  membershipId: string,
  roleIds: string[],
): Promise<MembershipSummaryRecord> {
  await runInTransaction((tx) =>
    assignMembershipRolesWithTx(
      tx as unknown as MembershipMutationTx,
      organizationId,
      actorUserId,
      membershipId,
      roleIds,
    ),
  );
  return getOrganizationMembership(organizationId, membershipId);
}

export async function removeMembership(
  organizationId: string,
  actorUserId: string,
  membershipId: string,
): Promise<void> {
  await runInTransaction((tx) =>
    removeMembershipWithTx(
      tx as unknown as MembershipMutationTx,
      organizationId,
      actorUserId,
      membershipId,
    ),
  );
}
