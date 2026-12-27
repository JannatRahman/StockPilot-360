import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";
import { getPrisma } from "@/server/shared/database/prisma";

const READ_ONLY_ORG_ROLE_KEYS: ReadonlySet<string> = new Set([
  "VIEWER",
  "AUDITOR",
]);

export class FinanceAuthError extends Error {
  readonly status: 401 | 403;
  readonly code: string;

  constructor(status: 401 | 403, code: string, message: string) {
    super(message);
    this.name = "FinanceAuthError";
    this.status = status;
    this.code = code;
  }
}

export interface VerifiedFinanceActor {
  userId: string;
  email: string;
  name: string;
  organizationId: string;
  membershipId: string;
  roleKeys: readonly string[];
  permissions: ReadonlySet<string>;
  isReadOnly: boolean;
}

export interface VerifiedSessionUser {
  id: string;
  email: string;
  name: string | null;
}

export interface FinanceAuthDependencies {
  prisma?: PrismaClient;
  getSessionUser?: (headers: Headers) => Promise<VerifiedSessionUser | null>;
}

async function defaultGetSessionUser(
  headers: Headers,
): Promise<VerifiedSessionUser | null> {
  const session = await auth.api.getSession({ headers }).catch(() => null);
  if (!session?.user?.id || !session?.user?.email) {
    return null;
  }
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name ?? null,
  };
}

/**
 * Strictly verifies identity + organization membership + org-scoped RBAC permissions
 * against PostgreSQL.
 * - ZERO trust in client x-user-id / x-user-role / x-organization-id headers for auth.
 * - ZERO referer-based preview fallback.
 * - ZERO global SUPER_ADMIN bypass.
 */
export async function resolveFinanceActor(
  headers: Headers,
  requestedOrganizationId: string,
  deps: FinanceAuthDependencies = {},
): Promise<VerifiedFinanceActor> {
  const orgId = requestedOrganizationId.trim();
  if (!orgId) {
    throw new FinanceAuthError(
      403,
      "MISSING_ORGANIZATION_CONTEXT",
      "An active organizationId is required for financial operations.",
    );
  }

  const getSession = deps.getSessionUser ?? defaultGetSessionUser;
  const user = await getSession(headers);
  if (!user) {
    throw new FinanceAuthError(
      401,
      "UNAUTHORIZED",
      "Verified database authentication session is required.",
    );
  }

  const prisma = deps.prisma ?? getPrisma();
  const membership = await prisma.membership.findUnique({
    where: {
      organizationId_userId: {
        organizationId: orgId,
        userId: user.id,
      },
    },
    include: {
      roles: {
        include: {
          role: {
            include: {
              permissions: {
                include: {
                  permission: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!membership || membership.status !== "ACTIVE") {
    throw new FinanceAuthError(
      403,
      "MEMBERSHIP_REQUIRED",
      "Active membership in the target organization is required.",
    );
  }

  const roleKeys = membership.roles.map((mr) => mr.role.key.toUpperCase());
  const permissions = new Set<string>();
  for (const mr of membership.roles) {
    for (const rp of mr.role.permissions) {
      permissions.add(rp.permission.key);
    }
  }

  // Strictly read-only if user holds roles and ALL of them are VIEWER/AUDITOR
  const isReadOnly =
    roleKeys.length > 0 &&
    roleKeys.every((key) => READ_ONLY_ORG_ROLE_KEYS.has(key));

  return {
    userId: user.id,
    email: user.email,
    name: user.name ?? user.email,
    organizationId: membership.organizationId,
    membershipId: membership.id,
    roleKeys,
    permissions,
    isReadOnly,
  };
}

/**
 * Enforces discrete org-scoped permission AND blocks any mutation by VIEWER/AUDITOR
 * with 403 Forbidden (even if a misconfigured role granted a write permission).
 */
export function assertFinancePermission(
  actor: VerifiedFinanceActor,
  requiredPermission: string,
  options: { isMutation?: boolean } = {},
): void {
  if (options.isMutation && actor.isReadOnly) {
    throw new FinanceAuthError(
      403,
      "READ_ONLY_ROLE_FORBIDDEN",
      `Read-only roles (${actor.roleKeys.join(", ")}) cannot perform financial mutations.`,
    );
  }

  if (!actor.permissions.has(requiredPermission)) {
    throw new FinanceAuthError(
      403,
      "PERMISSION_DENIED",
      `Missing required permission: ${requiredPermission}.`,
    );
  }
}
