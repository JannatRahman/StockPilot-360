import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import { parseJsonBody, v } from "@/server/middleware/validate-request";
import {
  deleteOrganizationRole,
  getOrganizationRole,
  updateOrganizationRole,
} from "@/server/modules/roles/roles.service";
import { BadRequestError } from "@/server/shared/errors/app-error";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";

const updateRoleSchema = v.object({
  name: v.optional(v.string({ minLength: 2, maxLength: 64 })),
  description: v.optional(v.nullable(v.string({ maxLength: 250 }))),
  permissionKeys: v.optional(
    v.array(v.string({ minLength: 1, maxLength: 64 }), {
      minLength: 1,
      maxLength: 50,
    }),
  ),
});

export const GET = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ roleId: string }> },
  ) => {
    const { roleId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.ROLE_READ, { request });
    const role = await getOrganizationRole(tenant.organization.id, roleId);
    return apiSuccess(role);
  },
);

export const PATCH = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ roleId: string }> },
  ) => {
    const { roleId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.ROLE_MANAGE, { request });
    const body = await parseJsonBody(request, updateRoleSchema);

    if (
      body.name === undefined &&
      body.description === undefined &&
      body.permissionKeys === undefined
    ) {
      throw new BadRequestError("At least one field must be provided to update.");
    }

    const updated = await updateOrganizationRole(
      tenant.organization.id,
      tenant.user.id,
      roleId,
      body,
    );
    return apiSuccess(updated);
  },
);

export const DELETE = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ roleId: string }> },
  ) => {
    const { roleId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.ROLE_MANAGE, { request });
    await deleteOrganizationRole(tenant.organization.id, tenant.user.id, roleId);
    return apiSuccess({ deleted: true, roleId });
  },
);
