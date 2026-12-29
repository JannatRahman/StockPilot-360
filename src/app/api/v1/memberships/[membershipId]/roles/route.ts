import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import { parseJsonBody, v } from "@/server/middleware/validate-request";
import { assignMembershipRoles } from "@/server/modules/memberships/memberships.service";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";

const assignMembershipRolesSchema = v.object({
  roleIds: v.array(v.string({ minLength: 1, maxLength: 64 }), {
    minLength: 1,
    maxLength: 20,
  }),
});

export const PUT = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ membershipId: string }> },
  ) => {
    const { membershipId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.MEMBERSHIP_MANAGE, {
      request,
    });
    const body = await parseJsonBody(request, assignMembershipRolesSchema);
    const updated = await assignMembershipRoles(
      tenant.organization.id,
      tenant.user.id,
      membershipId,
      body.roleIds,
    );
    return apiSuccess(updated);
  },
);
