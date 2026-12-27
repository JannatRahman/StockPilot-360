import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import { parseJsonBody, v } from "@/server/middleware/validate-request";
import {
  getOrganizationMembership,
  removeMembership,
  updateMembershipStatus,
} from "@/server/modules/memberships/memberships.service";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";

const updateMembershipStatusSchema = v.object({
  status: v.enum(["INVITED", "ACTIVE", "SUSPENDED"]),
});

export const GET = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ membershipId: string }> },
  ) => {
    const { membershipId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.MEMBERSHIP_READ, {
      request,
    });
    const membership = await getOrganizationMembership(
      tenant.organization.id,
      membershipId,
    );
    return apiSuccess(membership);
  },
);

export const PATCH = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ membershipId: string }> },
  ) => {
    const { membershipId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.MEMBERSHIP_MANAGE, {
      request,
    });
    const body = await parseJsonBody(request, updateMembershipStatusSchema);
    const updated = await updateMembershipStatus(
      tenant.organization.id,
      tenant.user.id,
      membershipId,
      body.status,
    );
    return apiSuccess(updated);
  },
);

export const DELETE = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ membershipId: string }> },
  ) => {
    const { membershipId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.MEMBERSHIP_MANAGE, {
      request,
    });
    await removeMembership(tenant.organization.id, tenant.user.id, membershipId);
    return apiSuccess({ removed: true, membershipId });
  },
);
