import { READ_ONLY_ROLES, VALID_ROLES, type RoleKey, type TenantSession } from "@/types/role";

import { requireVerifiedOrgMember } from "@/server/modules/core/auth-session";
import { FinanceAuthError, type VerifiedFinanceActor } from "@/server/modules/finance/auth";

export class SecurityError extends Error {
  readonly status: 401 | 403 | 400 | 404 | 422;
  readonly code: string;

  constructor(
    status: 401 | 403 | 400 | 404 | 422,
    code: string,
    message: string,
  ) {
    super(message);
    this.name = "SecurityError";
    this.status = status;
    this.code = code;
  }
}

export function isReadOnlyRole(role: RoleKey | string): boolean {
  return READ_ONLY_ROLES.has(role.toUpperCase() as RoleKey);
}

export function resolveRole(raw: string | null): RoleKey | null {
  if (!raw) return null;
  const normalized = raw.trim().toUpperCase().replace(/-/g, "_");
  if (!VALID_ROLES.has(normalized)) return null;
  return normalized as RoleKey;
}

type ResolveVerifiedOrgMember = (
  headers: Headers,
  organizationId: string,
) => Promise<VerifiedFinanceActor>;

/**
 * Uses x-organization-id only to select the requested tenant. Identity and
 * effective role always come from a verified Better Auth session and an active
 * database membership in that tenant.
 */
export async function requireTenantSession(
  request: Request,
  resolveMember: ResolveVerifiedOrgMember = requireVerifiedOrgMember,
): Promise<TenantSession> {
  const organizationId = request.headers.get("x-organization-id")?.trim();
  if (!organizationId) {
    throw new SecurityError(
      401,
      "UNAUTHORIZED",
      "Authentication and active organization context are required.",
    );
  }

  let actor: VerifiedFinanceActor;
  try {
    actor = await resolveMember(request.headers, organizationId);
  } catch (error) {
    if (error instanceof FinanceAuthError) {
      throw new SecurityError(error.status, error.code, error.message);
    }
    throw error;
  }

  const roles = actor.roleKeys
    .map((key) => resolveRole(key))
    .filter((role): role is RoleKey => role !== null);
  if (roles.length === 0) {
    throw new SecurityError(403, "ROLE_REQUIRED", "An active organization role is required.");
  }

  const role = roles.find((candidate) => !READ_ONLY_ROLES.has(candidate)) ?? roles[0];
  return {
    userId: actor.userId,
    userName: actor.name,
    organizationId: actor.organizationId,
    role,
  };
}

/**
 * Strictly blocks any mutating action (POST, PUT, PATCH, DELETE) for
 * VIEWER or AUDITOR roles with 403 Forbidden, and verifies allowed role set.
 */
export function assertCanMutate(
  session: TenantSession,
  allowedRoles: ReadonlySet<RoleKey>,
  actionLabel = "modify this resource",
): void {
  if (isReadOnlyRole(session.role)) {
    throw new SecurityError(
      403,
      "READ_ONLY_ROLE_FORBIDDEN",
      `Role ${session.role} has strictly read-only access and cannot ${actionLabel}.`,
    );
  }

  if (!allowedRoles.has(session.role)) {
    throw new SecurityError(
      403,
      "FORBIDDEN_ROLE",
      `Role ${session.role} is not authorized to ${actionLabel}.`,
    );
  }
}

export function assertTenantMatch(
  session: TenantSession,
  resourceOrganizationId: string | undefined,
): void {
  if (
    resourceOrganizationId &&
    resourceOrganizationId !== session.organizationId
  ) {
    throw new SecurityError(
      403,
      "TENANT_MISMATCH",
      "Cross-tenant access denied: organizationId does not match the active session.",
    );
  }
}

export function securityErrorResponse(error: unknown): Response {
  if (error instanceof SecurityError) {
    return Response.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }
  return Response.json(
    { error: "Internal server error", code: "INTERNAL_ERROR" },
    { status: 500 },
  );
}
