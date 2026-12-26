import type { TenantContext } from "../../types/auth.ts";
import type {
  PermissionKey,
  PermissionRequirement,
} from "../../types/permission.ts";
import { ForbiddenError } from "../shared/errors/app-error.ts";
import type { TenantResolutionInput } from "./tenant-context.ts";

export { extractPermissionsFromMembership } from "./tenant-context.ts";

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
    throw new ForbiddenError(
      `Missing required permission: ${permission}.`,
    );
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
 * Authenticates the session, resolves active tenant membership, and enforces permissions.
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
