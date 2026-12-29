import type { OrganizationStatus } from "../../../generated/prisma/enums.ts";
import { BadRequestError, NotFoundError } from "../../shared/errors/app-error.ts";
import { runInTransaction } from "../../shared/transactions/index.ts";
import { recordAuditLog, type AuditLogWriter } from "../audit/audit.service.ts";
import {
  seedDefaultTenantRoles,
  type RoleSeedClient,
} from "../permissions/permissions.service.ts";

export interface CreateOrganizationInput {
  name: string;
  slug?: string;
}

export interface UpdateOrganizationInput {
  name?: string;
  slug?: string;
  status?: OrganizationStatus;
}

export interface OrganizationTx extends RoleSeedClient, AuditLogWriter {
  organization: {
    create(args: {
      data: { name: string; slug: string; status: OrganizationStatus };
    }): Promise<{
      id: string;
      name: string;
      slug: string;
      status: OrganizationStatus;
      createdAt: Date;
      updatedAt: Date;
    }>;
    findUnique(args: { where: { id: string } }): Promise<{
      id: string;
      name: string;
      slug: string;
      status: OrganizationStatus;
      createdAt: Date;
      updatedAt: Date;
    } | null>;
    update(args: {
      where: { id: string };
      data: { name?: string; slug?: string; status?: OrganizationStatus };
    }): Promise<{
      id: string;
      name: string;
      slug: string;
      status: OrganizationStatus;
      createdAt: Date;
      updatedAt: Date;
    }>;
  };
  membership: {
    create(args: {
      data: {
        organizationId: string;
        userId: string;
        status: "ACTIVE";
      };
    }): Promise<{
      id: string;
      organizationId: string;
      userId: string;
      status: "ACTIVE";
      createdAt: Date;
      updatedAt: Date;
    }>;
  };
  membershipRole: {
    create(args: {
      data: {
        organizationId: string;
        membershipId: string;
        roleId: string;
      };
    }): Promise<unknown>;
  };
}

export function normalizeOrganizationSlug(rawSlug: string): string {
  const normalized = rawSlug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!normalized || normalized.length < 2) {
    throw new BadRequestError(
      "Organization slug must contain at least 2 alphanumeric characters.",
    );
  }

  return normalized.slice(0, 64);
}

/**
 * Creates an organization, seeds default tenant roles/permissions, assigns the creator
 * as the first ACTIVE Owner, and writes a tenant audit log entry.
 */
export async function createOrganizationWithTx(
  tx: OrganizationTx,
  userId: string,
  input: CreateOrganizationInput,
) {
  const name = input.name.trim();
  const slug = normalizeOrganizationSlug(input.slug ?? name);

  const organization = await tx.organization.create({
    data: {
      name,
      slug,
      status: "ACTIVE",
    },
  });

  const { ownerRoleId, roles } = await seedDefaultTenantRoles(tx, organization.id);

  const membership = await tx.membership.create({
    data: {
      organizationId: organization.id,
      userId,
      status: "ACTIVE",
    },
  });

  await tx.membershipRole.create({
    data: {
      organizationId: organization.id,
      membershipId: membership.id,
      roleId: ownerRoleId,
    },
  });

  await recordAuditLog(tx, {
    organizationId: organization.id,
    actorUserId: userId,
    action: "organization.created",
    entityType: "Organization",
    entityId: organization.id,
    metadata: {
      name: organization.name,
      slug: organization.slug,
      seededRolesCount: roles.length,
    },
  });

  return {
    organization,
    membership,
    roles,
  };
}

export async function updateOrganizationWithTx(
  tx: Pick<OrganizationTx, "organization" | "auditLog">,
  organizationId: string,
  actorUserId: string,
  input: UpdateOrganizationInput,
) {
  const existing = await tx.organization.findUnique({
    where: { id: organizationId },
  });
  if (!existing) {
    throw new NotFoundError("Organization not found.");
  }

  const updateData: {
    name?: string;
    slug?: string;
    status?: OrganizationStatus;
  } = {};

  if (input.name !== undefined) {
    updateData.name = input.name.trim();
  }
  if (input.slug !== undefined) {
    updateData.slug = normalizeOrganizationSlug(input.slug);
  }
  if (input.status !== undefined) {
    updateData.status = input.status;
  }

  const updated = await tx.organization.update({
    where: { id: organizationId },
    data: updateData,
  });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "organization.updated",
    entityType: "Organization",
    entityId: organizationId,
    metadata: {
      changedFields: Object.keys(updateData),
      status: updated.status,
    },
  });

  return updated;
}

export async function listUserOrganizations(userId: string) {
  const { prisma } = await import("../../shared/database/prisma.ts");
  const memberships = await prisma.membership.findMany({
    where: {
      userId,
      status: "ACTIVE",
    },
    orderBy: { createdAt: "asc" },
    include: {
      organization: true,
      roles: {
        include: {
          role: {
            select: {
              id: true,
              key: true,
              name: true,
              permissions: {
                select: {
                  permission: { select: { key: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  return memberships.map((membership) => {
    const roles = membership.roles.map((membershipRole) => membershipRole.role);
    return {
      membershipId: membership.id,
      organizationId: membership.organization.id,
      name: membership.organization.name,
      slug: membership.organization.slug,
      status: membership.organization.status,
      baseCurrencyCode: membership.organization.baseCurrencyCode,
      timezone: membership.organization.timezone,
      defaultLandedCostMethod: membership.organization.defaultLandedCostMethod,
      roleKeys: roles.map((role) => role.key),
      permissions: [...new Set(
        roles.flatMap((role) => role.permissions.map(({ permission }) => permission.key)),
      )],
    };
  });
}

export async function createOrganization(
  userId: string,
  input: CreateOrganizationInput,
) {
  return runInTransaction((tx) =>
    createOrganizationWithTx(tx as unknown as OrganizationTx, userId, input),
  );
}

export async function getOrganizationDetails(organizationId: string) {
  const { prisma } = await import("../../shared/database/prisma.ts");
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: {
      _count: {
        select: {
          memberships: true,
          roles: true,
        },
      },
    },
  });

  if (!organization) {
    throw new NotFoundError("Organization not found.");
  }

  return organization;
}

export async function updateOrganization(
  organizationId: string,
  actorUserId: string,
  input: UpdateOrganizationInput,
) {
  return runInTransaction((tx) =>
    updateOrganizationWithTx(
      tx as unknown as Pick<OrganizationTx, "organization" | "auditLog">,
      organizationId,
      actorUserId,
      input,
    ),
  );
}
