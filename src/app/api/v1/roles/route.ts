import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import { parseJsonBody, v } from "@/server/middleware/validate-request";
import {
  createOrganizationRole,
  listOrganizationRoles,
} from "@/server/modules/roles/roles.service";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";

const createRoleSchema = v.object({
  name: v.string({ minLength: 2, maxLength: 64 }),
  key: v.string({
    minLength: 2,
    maxLength: 48,
    pattern: /^[a-z][a-z0-9_]*$/i,
    patternMessage:
      "Role key must start with a letter and contain only letters, digits, or underscores.",
  }),
  description: v.optional(v.nullable(v.string({ maxLength: 250 }))),
  permissionKeys: v.array(v.string({ minLength: 1, maxLength: 64 }), {
    minLength: 1,
    maxLength: 50,
  }),
});

export const GET = withErrorHandler(async (request: Request) => {
  const tenant = await authorizeRequest(PERMISSIONS.ROLE_READ, { request });
  const roles = await listOrganizationRoles(tenant.organization.id);
  return apiSuccess(roles);
});

export const POST = withErrorHandler(async (request: Request) => {
  const tenant = await authorizeRequest(PERMISSIONS.ROLE_MANAGE, { request });
  const body = await parseJsonBody(request, createRoleSchema);
  const created = await createOrganizationRole(
    tenant.organization.id,
    tenant.user.id,
    body,
  );
  return apiSuccess(created, { status: 201 });
});
