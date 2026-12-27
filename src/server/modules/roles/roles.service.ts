import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors/app-error.ts";
import { runInTransaction } from "../../shared/transactions/index.ts";
import { recordAuditLog, type AuditLogWriter } from "../audit/audit.service.ts";
import {
  ensureCanonicalPermissions,
  OWNER_ROLE_KEY,
  type PermissionSeedClient,
} from "../permissions/permissions.service.ts";

export interface CreateRoleInput {
  name: string;
  key: string;
  description?: string | null;
  permissionKeys: string[];
}

export interface UpdateRoleInput {
  name?: string;
  description?: string | null;
  permissionKeys?: string[];
}

export interface RoleRecord {
  id: string;
  organizationId: string;
  name: string;
  key: string;
  description: string | null;
  isSystem: boolean;
  createdAt: Date;
  permissions: Array<{
    permission: {
      id: string;
      key: string;
      description: string;
    };
  }>;
  _count?: {
    memberships: number;
  };
}

export interface RolesTx extends PermissionSeedClient, AuditLogWriter {
  role: {
    create(args: {
      data: {
        organizationId: string;
        name: string;
        key: string;
        description: string | null;
        isSystem: boolean;
      };
    }): Promise<{ id: string; organizationId: string; name: string; key: string }>;
    findFirst(args: {
      where: { id: string; organizationId: string };
      include?: unknown;
    }): Promise<RoleRecord | null>;
    update(args: {
      where: { id: string };
      data: { name?: string; description?: string | null };
    }): Promise<unknown>;
    delete(args: { where: { id: string } }): Promise<unknown>;
  };
  rolePermission: {
    createMany(args: {
      data: Array<{ roleId: string; permissionId: string }>;
      skipDuplicates: boolean;
    }): Promise<unknown>;
    deleteMany(args: { where: { roleId: string } }): Promise<unknown>;
  };
  membershipRole: {
    count(args: { where: { organizationId: string; roleId: string } }): Promise<number>;
  };
  invitation: {
    count(args: {
      where: { organizationId: string; roleId: string; status: "PENDING" };
    }): Promise<number>;
  };
}

async function resolvePermissionIds(
  tx: PermissionSeedClient,
  permissionKeys: string[],
): Promise<string[]> {
  const uniqueKeys = [...new Set(permissionKeys.map((key) => key.trim()))].filter(Boolean);
  if (uniqueKeys.length === 0) {
    throw new ValidationError("At least one permission key is required.", [
      { field: "permissionKeys", message: "Select at least one permission." },
    ]);
  }

  const catalog = await ensureCanonicalPermissions(tx);
  const missing = uniqueKeys.filter((key) => !catalog.has(key));
  if (missing.length > 0) {
    throw new ValidationError("Unknown permission key provided.", [
      {
        field: "permissionKeys",
        message: `Unknown permissions: ${missing.join(", ")}`,
        code: "UNKNOWN_PERMISSION",
      },
    ]);
  }

  return uniqueKeys.map((key) => catalog.get(key)!.id);
}

export async function createOrganizationRoleWithTx(
  tx: RolesTx,
  organizationId: string,
  actorUserId: string,
  input: CreateRoleInput,
) {
  const normalizedKey = input.key.trim().toLowerCase();
  const permissionIds = await resolvePermissionIds(tx, input.permissionKeys);

  const created = await tx.role.create({
    data: {
      organizationId,
      name: input.name.trim(),
      key: normalizedKey,
      description: input.description?.trim() || null,
      isSystem: false,
    },
  });

  await tx.rolePermission.createMany({
    data: permissionIds.map((permissionId) => ({
      roleId: created.id,
      permissionId,
    })),
    skipDuplicates: true,
  });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "role.created",
    entityType: "Role",
    entityId: created.id,
    metadata: {
      key: created.key,
      name: created.name,
      permissionCount: permissionIds.length,
    },
  });

  return created;
}

export async function updateOrganizationRoleWithTx(
  tx: RolesTx,
  organizationId: string,
  actorUserId: string,
  roleId: string,
  input: UpdateRoleInput,
) {
  const existing = await tx.role.findFirst({
    where: { id: roleId, organizationId },
  });

  if (!existing) {
    throw new NotFoundError("Role not found in this organization.");
  }

  if (existing.key === OWNER_ROLE_KEY && input.permissionKeys !== undefined) {
    throw new ForbiddenError(
      "Permissions on the Organization Owner system role cannot be modified.",
    );
  }

  const updateData: { name?: string; description?: string | null } = {};
  if (input.name !== undefined) {
    updateData.name = input.name.trim();
  }
  if (input.description !== undefined) {
    updateData.description = input.description ? input.description.trim() : null;
  }

  if (Object.keys(updateData).length > 0) {
    await tx.role.update({
      where: { id: roleId },
      data: updateData,
    });
  }

  if (input.permissionKeys !== undefined) {
    const permissionIds = await resolvePermissionIds(tx, input.permissionKeys);
    await tx.rolePermission.deleteMany({ where: { roleId } });
    await tx.rolePermission.createMany({
      data: permissionIds.map((permissionId) => ({
        roleId,
        permissionId,
      })),
      skipDuplicates: true,
    });
  }

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "role.updated",
    entityType: "Role",
    entityId: roleId,
    metadata: {
      key: existing.key,
      updatedFields: Object.keys(input),
    },
  });
}

export async function deleteOrganizationRoleWithTx(
  tx: RolesTx,
  organizationId: string,
  actorUserId: string,
  roleId: string,
) {
  const existing = await tx.role.findFirst({
    where: { id: roleId, organizationId },
  });

  if (!existing) {
    throw new NotFoundError("Role not found in this organization.");
  }

  if (existing.isSystem) {
    throw new ForbiddenError("System roles cannot be deleted.");
  }

  const [assignedMemberships, pendingInvitations] = await Promise.all([
    tx.membershipRole.count({ where: { organizationId, roleId } }),
    tx.invitation.count({
      where: { organizationId, roleId, status: "PENDING" },
    }),
  ]);

  if (assignedMemberships > 0 || pendingInvitations > 0) {
    throw new ConflictError(
      "Cannot delete a role while it is assigned to members or pending invitations.",
    );
  }

  await tx.role.delete({ where: { id: roleId } });

  await recordAuditLog(tx, {
    organizationId,
    actorUserId,
    action: "role.deleted",
    entityType: "Role",
    entityId: roleId,
    metadata: {
      key: existing.key,
      name: existing.name,
    },
  });
}

export async function listOrganizationRoles(organizationId: string) {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return prisma.role.findMany({
    where: { organizationId },
    orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    include: {
      permissions: {
        include: {
          permission: {
            select: { id: true, key: true, description: true },
          },
        },
      },
      _count: {
        select: { memberships: true },
      },
    },
  });
}

export async function getOrganizationRole(organizationId: string, roleId: string) {
  const { prisma } = await import("../../shared/database/prisma.ts");
  const role = await prisma.role.findFirst({
    where: { id: roleId, organizationId },
    include: {
      permissions: {
        include: {
          permission: {
            select: { id: true, key: true, description: true },
          },
        },
      },
      _count: {
        select: { memberships: true },
      },
    },
  });

  if (!role) {
    throw new NotFoundError("Role not found in this organization.");
  }

  return role;
}

export async function createOrganizationRole(
  organizationId: string,
  actorUserId: string,
  input: CreateRoleInput,
) {
  const created = await runInTransaction((tx) =>
    createOrganizationRoleWithTx(
      tx as unknown as RolesTx,
      organizationId,
      actorUserId,
      input,
    ),
  );
  return getOrganizationRole(organizationId, created.id);
}

export async function updateOrganizationRole(
  organizationId: string,
  actorUserId: string,
  roleId: string,
  input: UpdateRoleInput,
) {
  await runInTransaction((tx) =>
    updateOrganizationRoleWithTx(
      tx as unknown as RolesTx,
      organizationId,
      actorUserId,
      roleId,
      input,
    ),
  );
  return getOrganizationRole(organizationId, roleId);
}

export async function deleteOrganizationRole(
  organizationId: string,
  actorUserId: string,
  roleId: string,
) {
  await runInTransaction((tx) =>
    deleteOrganizationRoleWithTx(
      tx as unknown as RolesTx,
      organizationId,
      actorUserId,
      roleId,
    ),
  );
}
