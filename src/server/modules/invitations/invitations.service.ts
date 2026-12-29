import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type {
  InvitationStatus,
  MembershipStatus,
  OrganizationStatus,
} from "../../../generated/prisma-client/enums.ts";
import type { PaginatedResult, PaginationParams } from "../../../types/api.ts";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../shared/errors/app-error.ts";
import { runInTransaction } from "../../shared/transactions/index.ts";
import { createPaginatedResult } from "../../shared/utils/pagination.ts";
import { recordAuditLog, type AuditLogWriter } from "../audit/audit.service.ts";

export const DEFAULT_INVITATION_TTL_HOURS = 72;

export interface CreateInvitationInput {
  email: string;
  roleId: string;
  expiresInHours?: number;
}

export interface InvitationListQuery extends PaginationParams {
  status?: InvitationStatus;
}

export interface InvitationRecord {
  id: string;
  organizationId: string;
  email: string;
  roleId: string;
  tokenHash: string;
  status: InvitationStatus;
  invitedByUserId: string;
  acceptedByUserId: string | null;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  role?: { id: string; key: string; name: string };
  organization?: { id: string; name: string; slug: string; status: OrganizationStatus };
}

export interface InvitationTx extends AuditLogWriter {
  role: {
    findFirst(args: {
      where: { id: string; organizationId: string };
    }): Promise<{ id: string; key: string; name: string } | null>;
  };
  membership: {
    findFirst(args: {
      where: {
        organizationId: string;
        user?: { email: string };
        userId?: string;
      };
    }): Promise<{ id: string; status: MembershipStatus; userId: string } | null>;
    create(args: {
      data: {
        organizationId: string;
        userId: string;
        status: "ACTIVE";
      };
    }): Promise<{ id: string; organizationId: string; userId: string; status: "ACTIVE" }>;
    update(args: {
      where: { id: string };
      data: { status: "ACTIVE" };
    }): Promise<{ id: string; organizationId: string; userId: string; status: "ACTIVE" }>;
  };
  membershipRole: {
    createMany(args: {
      data: Array<{
        organizationId: string;
        membershipId: string;
        roleId: string;
      }>;
      skipDuplicates: boolean;
    }): Promise<unknown>;
  };
  invitation: {
    findFirst(args: {
      where: { id?: string; organizationId?: string; email?: string; status?: InvitationStatus };
      include?: unknown;
    }): Promise<InvitationRecord | null>;
    findUnique(args: {
      where: { id: string };
      include?: unknown;
    }): Promise<InvitationRecord | null>;
    create(args: {
      data: {
        organizationId: string;
        email: string;
        roleId: string;
        tokenHash: string;
        status: "PENDING";
        invitedByUserId: string;
        expiresAt: Date;
      };
    }): Promise<InvitationRecord>;
    update(args: {
      where: { id: string };
      data: {
        status: InvitationStatus;
        acceptedByUserId?: string;
        acceptedAt?: Date;
        revokedAt?: Date;
      };
    }): Promise<InvitationRecord>;
    updateMany(args: {
      where: {
        organizationId?: string;
        email?: string;
        status: "PENDING";
        expiresAt: { lte: Date };
      };
      data: { status: "EXPIRED" };
    }): Promise<unknown>;
  };
}

export function hashInvitationToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

function tokensMatch(rawToken: string, storedHash: string): boolean {
  const candidate = Buffer.from(hashInvitationToken(rawToken), "utf8");
  const expected = Buffer.from(storedHash, "utf8");
  return (
    candidate.length === expected.length && timingSafeEqual(candidate, expected)
  );
}

function sanitizeInvitation(record: InvitationRecord) {
  const { tokenHash, ...safe } = record;
  void tokenHash;
  return safe;
}

export async function expireStaleInvitations(
  db: Pick<InvitationTx, "invitation">,
  organizationId?: string,
  now = new Date(),
): Promise<void> {
  await db.invitation.updateMany({
    where: {
      ...(organizationId ? { organizationId } : {}),
      status: "PENDING",
      expiresAt: { lte: now },
    },
    data: { status: "EXPIRED" },
  });
}

export async function createInvitationWithTx(
  tx: InvitationTx,
  organizationId: string,
  actorUserId: string,
  input: CreateInvitationInput,
  now = new Date(),
) {
  const email = input.email.trim().toLowerCase();
  const ttlHours = input.expiresInHours ?? DEFAULT_INVITATION_TTL_HOURS;

  const role = await tx.role.findFirst({
    where: { id: input.roleId, organizationId },
  });
  if (!role) {
    throw new NotFoundError("Role not found in this organization.");
  }

  const existingMembership = await tx.membership.findFirst({
    where: {
      organizationId,
      user: { email },
    },
  });

  if (existingMembership && existingMembership.status !== "INVITED") {
    throw new ConflictError(
      "A user with this email already has a membership in this organization.",
    );
  }

  await expireStaleInvitations(tx, organizationId, now);

  const duplicatePending = await tx.invitation.findFirst({
    where: {
      organizationId,
      email,
      status: "PENDING",
    },
  });

  if (duplicatePending) {
    throw new ConflictError(
      "A pending invitation already exists for this email address.",
    );
  }

  const acceptToken = randomBytes(32).toString("hex");
  const tokenHash = hashInvitationToken(acceptToken);
  const expiresAt = new Date(now.getTime() + ttlHours * 3_600_000);

  const created = await tx.invitation.create({
    data: {
      organizationId,
      email,
      roleId: role.id,
      tokenHash,
      status: "PENDING",
      invitedByUserId: actorUserId,
      expiresAt,
    },
  });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "invitation.created",
    entityType: "Invitation",
    entityId: created.id,
    metadata: {
      email,
      roleId: role.id,
      roleKey: role.key,
      expiresAt: expiresAt.toISOString(),
    },
  });

  return {
    invitation: sanitizeInvitation(created),
    acceptToken,
  };
}

export async function revokeInvitationWithTx(
  tx: InvitationTx,
  organizationId: string,
  actorUserId: string,
  invitationId: string,
  now = new Date(),
) {
  const existing = await tx.invitation.findFirst({
    where: { id: invitationId, organizationId },
  });

  if (!existing) {
    throw new NotFoundError("Invitation not found in this organization.");
  }

  if (existing.status !== "PENDING") {
    throw new ConflictError(
      `Invitation cannot be revoked because its status is ${existing.status}.`,
    );
  }

  if (existing.expiresAt <= now) {
    throw new ConflictError("Invitation has already expired.");
  }

  const updated = await tx.invitation.update({
    where: { id: existing.id },
    data: {
      status: "REVOKED",
      revokedAt: now,
    },
  });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "invitation.revoked",
    entityType: "Invitation",
    entityId: existing.id,
    metadata: {
      email: existing.email,
    },
  });

  return sanitizeInvitation(updated);
}

export async function acceptInvitationWithTx(
  tx: InvitationTx,
  user: { id: string; email: string },
  invitationId: string,
  input?: { token?: string },
  now = new Date(),
) {
  const invitation = await tx.invitation.findUnique({
    where: { id: invitationId },
    include: {
      organization: {
        select: { id: true, name: true, slug: true, status: true },
      },
      role: {
        select: { id: true, key: true, name: true },
      },
    },
  });

  if (!invitation) {
    throw new NotFoundError("Invitation not found.");
  }

  if (invitation.organization && invitation.organization.status !== "ACTIVE") {
    throw new ForbiddenError("This organization is currently suspended.");
  }

  if (invitation.email.toLowerCase() !== user.email.trim().toLowerCase()) {
    throw new ForbiddenError(
      "This invitation was issued for a different email address.",
    );
  }

  if (input?.token !== undefined && !tokensMatch(input.token, invitation.tokenHash)) {
    throw new ForbiddenError("Invalid invitation token.");
  }

  if (invitation.status === "REVOKED") {
    throw new ConflictError("This invitation has been revoked.");
  }

  if (invitation.status === "ACCEPTED") {
    throw new ConflictError("This invitation has already been accepted.");
  }

  if (invitation.status === "EXPIRED" || invitation.expiresAt <= now) {
    throw new ConflictError("This invitation has expired.");
  }

  const existingMembership = await tx.membership.findFirst({
    where: {
      organizationId: invitation.organizationId,
      userId: user.id,
    },
  });

  let membershipId: string;
  if (existingMembership) {
    if (existingMembership.status === "ACTIVE") {
      throw new ConflictError(
        "You are already an active member of this organization.",
      );
    }
    if (existingMembership.status === "SUSPENDED") {
      throw new ForbiddenError(
        "Your membership in this organization is suspended.",
      );
    }
    const activated = await tx.membership.update({
      where: { id: existingMembership.id },
      data: { status: "ACTIVE" },
    });
    membershipId = activated.id;
  } else {
    const createdMembership = await tx.membership.create({
      data: {
        organizationId: invitation.organizationId,
        userId: user.id,
        status: "ACTIVE",
      },
    });
    membershipId = createdMembership.id;
  }

  await tx.membershipRole.createMany({
    data: [
      {
        organizationId: invitation.organizationId,
        membershipId,
        roleId: invitation.roleId,
      },
    ],
    skipDuplicates: true,
  });

  const acceptedInvitation = await tx.invitation.update({
    where: { id: invitation.id },
    data: {
      status: "ACCEPTED",
      acceptedByUserId: user.id,
      acceptedAt: now,
    },
  });

  await recordAuditLog(tx, {
    organizationId: invitation.organizationId,
    actorUserId: user.id,
    action: "invitation.accepted",
    entityType: "Invitation",
    entityId: invitation.id,
    metadata: {
      membershipId,
      roleId: invitation.roleId,
    },
  });

  return {
    invitation: sanitizeInvitation(acceptedInvitation),
    membershipId,
    organizationId: invitation.organizationId,
  };
}

export async function listOrganizationInvitations(
  organizationId: string,
  query: InvitationListQuery,
): Promise<PaginatedResult<ReturnType<typeof sanitizeInvitation>>> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  await expireStaleInvitations(
    prisma as unknown as Pick<InvitationTx, "invitation">,
    organizationId,
  );

  const where = {
    organizationId,
    ...(query.status ? { status: query.status } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.invitation.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: query.skip,
      take: query.take,
      include: {
        role: {
          select: { id: true, key: true, name: true },
        },
        invitedBy: {
          select: { id: true, name: true, email: true },
        },
      },
    }),
    prisma.invitation.count({ where }),
  ]);

  return createPaginatedResult(
    items.map((item) => sanitizeInvitation(item as InvitationRecord)),
    total,
    query,
  );
}

export async function createInvitation(
  organizationId: string,
  actorUserId: string,
  input: CreateInvitationInput,
) {
  return runInTransaction((tx) =>
    createInvitationWithTx(
      tx as unknown as InvitationTx,
      organizationId,
      actorUserId,
      input,
    ),
  );
}

export async function revokeInvitation(
  organizationId: string,
  actorUserId: string,
  invitationId: string,
) {
  const { prisma } = await import("../../shared/database/prisma.ts");
  await expireStaleInvitations(
    prisma as unknown as Pick<InvitationTx, "invitation">,
    organizationId,
  );

  return runInTransaction((tx) =>
    revokeInvitationWithTx(
      tx as unknown as InvitationTx,
      organizationId,
      actorUserId,
      invitationId,
    ),
  );
}

export async function acceptInvitation(
  user: { id: string; email: string },
  invitationId: string,
  input?: { token?: string },
) {
  const { prisma } = await import("../../shared/database/prisma.ts");
  const now = new Date();

  // Persist expiration outside the failing transaction if already past expiresAt.
  await prisma.invitation.updateMany({
    where: {
      id: invitationId,
      status: "PENDING",
      expiresAt: { lte: now },
    },
    data: { status: "EXPIRED" },
  });

  return runInTransaction((tx) =>
    acceptInvitationWithTx(
      tx as unknown as InvitationTx,
      user,
      invitationId,
      input,
      now,
    ),
  );
}
