import type { TenantContext } from "../../types/auth.ts";
import type {
  PermissionKey,
  PermissionRequirement,
} from "../../types/permission.ts";
import { ForbiddenError, AppError } from "../shared/errors/app-error.ts";
import type { TenantResolutionInput } from "./tenant-context.ts";
import {
  READ_ONLY_ROLES,
  VALID_ROLES,
  type RoleKey,
  type TenantSession,
} from "../../types/role.ts";

export { extractPermissionsFromMembership } from "./tenant-context.ts";

/**
 * Error used by the legacy synchronous sales routes. Request identity must be
 * resolved asynchronously through Better Auth and the database-backed tenant
 * context, so these routes fail closed until they use authorizeRequest.
 */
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

export function hasPermission(
  context: Pick<TenantContext, "permissions">,
  permission: PermissionKey,
): boolean {
  return context.permissions.has(permission);
}

export function hasAllPermissions(
  context: Pick<TenantContext, "permissions">,
  permissions: readonly PermissionKey[],
): boolean {
  return permissions.every((permission) => context.permissions.has(permission));
}

export function hasAnyPermission(
  context: Pick<TenantContext, "permissions">,
  permissions: readonly PermissionKey[],
): boolean {
  return permissions.some((permission) => context.permissions.has(permission));
}

export function assertPermission(
  context: Pick<TenantContext, "permissions">,
  permission: PermissionKey,
): void {
  if (!hasPermission(context, permission)) {
    throw new ForbiddenError(`Missing required permission: ${permission}.`);
  }
}

export function assertAllPermissions(
  context: Pick<TenantContext, "permissions">,
  permissions: readonly PermissionKey[],
): void {
  const missing = permissions.filter(
    (permission) => !context.permissions.has(permission),
  );
  if (missing.length > 0) {
    throw new ForbiddenError(
      `Missing required permissions: ${missing.join(", ")}.`,
    );
  }
}

export function assertAnyPermission(
  context: Pick<TenantContext, "permissions">,
  permissions: readonly PermissionKey[],
): void {
  if (permissions.length > 0 && !hasAnyPermission(context, permissions)) {
    throw new ForbiddenError(
      `Missing one of required permissions: ${permissions.join(", ")}.`,
    );
  }
}

export function assertPermissionRequirement(
  context: Pick<TenantContext, "permissions">,
  requirement: PermissionKey | PermissionRequirement,
): void {
  if (typeof requirement === "string") {
    assertPermission(context, requirement);
    return;
  }

  if (requirement.allOf && requirement.allOf.length > 0) {
    assertAllPermissions(context, requirement.allOf);
  }

  if (requirement.anyOf && requirement.anyOf.length > 0) {
    assertAnyPermission(context, requirement.anyOf);
  }
}

export function createAuthorizer(
  resolveTenant: (input?: TenantResolutionInput) => Promise<TenantContext>,
) {
  return async function authorize(
    requirement: PermissionKey | PermissionRequirement,
    input?: TenantResolutionInput,
  ): Promise<TenantContext> {
    const context = await resolveTenant(input);
    assertPermissionRequirement(context, requirement);
    return context;
  };
}

/**
 * Authenticates the Better Auth session, resolves active database membership,
 * and enforces the membership-derived permissions for this request.
 */
export async function authorizeRequest(
  requirement: PermissionKey | PermissionRequirement,
  input?: TenantResolutionInput,
): Promise<TenantContext> {
  const { requireTenantContext } = await import("./tenant-context.ts");
  const context = await requireTenantContext(input);
  assertPermissionRequirement(context, requirement);
  return context;
}

export function isReadOnlyRole(role: RoleKey | string): boolean {
  return READ_ONLY_ROLES.has(role.toUpperCase() as RoleKey);
}

/** Parses a role label only; callers must not use request headers as authority. */
export function resolveRole(raw: string | null): RoleKey | null {
  if (!raw) return null;
  const normalized = raw.trim().toUpperCase().replace(/-/g, "_");
  if (!VALID_ROLES.has(normalized)) return null;
  return normalized as RoleKey;
}

/**
 * Kept for source compatibility with the incoming synchronous routes. A
 * verified Better Auth session and tenant require async server/database work,
 * so this helper deliberately rejects instead of trusting client headers.
 */
export function requireTenantSession(request: Request): TenantSession {
  void request;
  throw new SecurityError(
    401,
    "UNAUTHORIZED",
    "Use the authenticated tenant context for this request.",
  );
}

/** Checks mutation policy after the caller has obtained trusted role context. */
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
  if (error instanceof AppError) {
    return Response.json(
      { error: error.message, code: error.code, details: error.details },
      { status: error.statusCode },
    );
  }
  return Response.json(
    { error: "Internal server error", code: "INTERNAL_ERROR" },
    { status: 500 },
  );
}
