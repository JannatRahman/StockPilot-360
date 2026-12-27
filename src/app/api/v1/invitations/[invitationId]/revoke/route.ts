import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import { revokeInvitation } from "@/server/modules/invitations/invitations.service";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";

export const POST = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ invitationId: string }> },
  ) => {
    const { invitationId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.MEMBERSHIP_INVITE, {
      request,
    });
    const revoked = await revokeInvitation(
      tenant.organization.id,
      tenant.user.id,
      invitationId,
    );
    return apiSuccess(revoked);
  },
);
