import { READ_ONLY_ROLES, VALID_ROLES, type RoleKey, type TenantSession } from "@/types/role";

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

/**
 * Resolves tenant session context from request headers.
 * NOTE: Once Better Auth + PostgreSQL sessions are connected, replace header
 * extraction with verified server-side database session & membership lookup.
 * Requests without organizationId or a valid role fail closed (401/403).
 */
export function requireTenantSession(request: Request): TenantSession {
  const organizationId = request.headers.get("x-organization-id")?.trim();
  const userId = request.headers.get("x-user-id")?.trim();
  const userName = request.headers.get("x-user-name")?.trim() || "Authenticated User";
  const role = resolveRole(request.headers.get("x-user-role"));

  if (!organizationId || !userId || !role) {
    throw new SecurityError(
      401,
      "UNAUTHORIZED",
      "Authentication and active organization context are required.",
    );
  }

  return {
    userId,
    userName,
    organizationId,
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
