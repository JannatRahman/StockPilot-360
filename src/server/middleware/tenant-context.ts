import type {
  MembershipStatus,
  OrganizationStatus,
} from "../../generated/prisma-client/enums.ts";
import type {
  AuthenticatedSession,
  TenantContext,
  TenantRoleSummary,
} from "../../types/auth.ts";
import type { TenantSession } from "../../types/role.ts";
import {
  BadRequestError,
  ForbiddenError,
} from "../shared/errors/app-error.ts";

export const ORGANIZATION_ID_HEADER = "x-organization-id";

export interface MembershipPermissionRow {
  permission: {
    key: string;
  };
}

export interface MembershipRoleRow {
  role: {
    id: string;
    key: string;
    name: string;
    permissions: MembershipPermissionRow[];
  };
}

export interface TenantMembershipRecord {
  id: string;
  organizationId: string;
  userId: string;
  status: MembershipStatus;
  organization: {
    id: string;
    name: string;
    slug: string;
    status: OrganizationStatus;
  };
  roles: MembershipRoleRow[];
}

export interface TenantMembershipRepository {
  findUnique(args: {
    where: {
      organizationId_userId: {
        organizationId: string;
        userId: string;
      };
    };
    include: typeof TENANT_MEMBERSHIP_INCLUDE;
  }): Promise<TenantMembershipRecord | null>;
  findMany(args: {
    where: {
      userId: string;
      status: "ACTIVE";
      organization: {
        status: "ACTIVE";
      };
    };
    orderBy: { createdAt: "asc" };
    include: typeof TENANT_MEMBERSHIP_INCLUDE;
  }): Promise<TenantMembershipRecord[]>;
}

export const TENANT_MEMBERSHIP_INCLUDE = {
  organization: {
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
    },
  },
  roles: {
    include: {
      role: {
        select: {
          id: true,
          key: true,
          name: true,
          permissions: {
            include: {
              permission: {
                select: {
                  key: true,
                },
              },
            },
          },
        },
      },
    },
  },
} as const;

export interface TenantResolutionInput {
  request?: Request;
  headers?: Headers;
  organizationId?: string;
}

export interface TenantResolutionDeps {
  authenticate: (input?: Request | Headers) => Promise<AuthenticatedSession>;
  membershipRepo: TenantMembershipRepository;
}

export function extractRequestedOrganizationId(
  input?: TenantResolutionInput,
): string | undefined {
  if (typeof input?.organizationId === "string") {
    const trimmed = input.organizationId.trim();
    if (!trimmed) {
      throw new BadRequestError("Organization ID must not be empty.");
    }
    return trimmed;
  }

  const hdrs = input?.headers ?? input?.request?.headers;
  const headerValue = hdrs?.get(ORGANIZATION_ID_HEADER);
  if (headerValue !== null && headerValue !== undefined) {
    const trimmed = headerValue.trim();
    if (!trimmed) {
      throw new BadRequestError(
        `Header ${ORGANIZATION_ID_HEADER} must not be empty.`,
      );
    }
    return trimmed;
  }

  return undefined;
}

export function extractPermissionsFromMembership(
  membership: Pick<TenantMembershipRecord, "roles">,
): ReadonlySet<string> {
  const keys = new Set<string>();
  for (const membershipRole of membership.roles) {
    for (const rolePermission of membershipRole.role.permissions) {
      if (rolePermission.permission.key) {
        keys.add(rolePermission.permission.key);
      }
    }
  }
  return keys;
}

function buildTenantContext(
  session: AuthenticatedSession,
  membership: TenantMembershipRecord,
): TenantContext {
  const roles: TenantRoleSummary[] = membership.roles.map((entry) => ({
    id: entry.role.id,
    key: entry.role.key,
    name: entry.role.name,
  }));

  return {
    user: session.user,
    session: session.session,
    organization: {
      id: membership.organization.id,
      name: membership.organization.name,
      slug: membership.organization.slug,
      status: membership.organization.status,
    },
    membership: {
      id: membership.id,
      organizationId: membership.organizationId,
      userId: membership.userId,
      status: membership.status,
    },
    roles,
    permissions: extractPermissionsFromMembership(membership),
  };
}

/**
 * Resolves and verifies authenticated user, active organization, and active membership.
 * A requested organization ID is only a selector: the database must confirm
 * active membership for the authenticated Better Auth user before it is used.
 */
export async function resolveTenantContextWithDeps(
  deps: TenantResolutionDeps,
  input?: TenantResolutionInput,
): Promise<TenantContext> {
  const authInput = input?.headers ?? input?.request;
  const session = await deps.authenticate(authInput);
  const requestedOrgId = extractRequestedOrganizationId(input);

  if (requestedOrgId) {
    const membership = await deps.membershipRepo.findUnique({
      where: {
        organizationId_userId: {
          organizationId: requestedOrgId,
          userId: session.user.id,
        },
      },
      include: TENANT_MEMBERSHIP_INCLUDE,
    });

    if (!membership) {
      throw new ForbiddenError("You do not have access to this organization.");
    }

    if (membership.status !== "ACTIVE") {
      throw new ForbiddenError("Your organization membership is not active.");
    }

    if (membership.organization.status !== "ACTIVE") {
      throw new ForbiddenError("This organization is currently suspended.");
    }

    return buildTenantContext(session, membership);
  }

  const activeMemberships = await deps.membershipRepo.findMany({
    where: {
      userId: session.user.id,
      status: "ACTIVE",
      organization: {
        status: "ACTIVE",
      },
    },
    orderBy: { createdAt: "asc" },
    include: TENANT_MEMBERSHIP_INCLUDE,
  });

  if (activeMemberships.length === 0) {
    throw new ForbiddenError("No active organization membership found.");
  }

  if (activeMemberships.length > 1) {
    throw new BadRequestError(
      `Multiple active organizations found. Specify one via the ${ORGANIZATION_ID_HEADER} header.`,
    );
  }

  return buildTenantContext(session, activeMemberships[0]);
}

export async function requireTenantContext(
  input?: TenantResolutionInput,
): Promise<TenantContext> {
  const [{ authenticateRequest }, { prisma }] = await Promise.all([
    import("./authenticate.ts"),
    import("../shared/database/prisma.ts"),
  ]);

  return resolveTenantContextWithDeps(
    {
      authenticate: authenticateRequest,
      membershipRepo: prisma.membership,
    },
    input,
  );
}

export interface TenantScopedRecord {
  organizationId: string;
}

/** Scopes records using a tenant session obtained from trusted server context. */
export function scopeByTenant<T extends TenantScopedRecord>(
  records: T[],
  session: TenantSession,
): T[] {
  return records.filter(
    (record) => record.organizationId === session.organizationId,
  );
}

/**
 * Rejects a payload tenant that differs from the already resolved tenant and
 * always returns the trusted tenant ID for downstream persistence.
 */
export function ensurePayloadTenant(
  session: TenantSession,
  payloadOrganizationId: unknown,
): string {
  if (typeof payloadOrganizationId === "string" && payloadOrganizationId.trim()) {
    if (payloadOrganizationId.trim() !== session.organizationId) {
      throw new ForbiddenError(
        "Cross-tenant access denied: organizationId does not match the active session.",
      );
    }
  }
  return session.organizationId;
}
