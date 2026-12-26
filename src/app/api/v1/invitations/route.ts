import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import {
  parseJsonBody,
  v,
  validateSearchParams,
} from "@/server/middleware/validate-request";
import {
  createInvitation,
  listOrganizationInvitations,
} from "@/server/modules/invitations/invitations.service";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";
import { parsePaginationParams } from "@/server/shared/utils/pagination";

const listInvitationsQuerySchema = v.object({
  status: v.optional(v.enum(["PENDING", "ACCEPTED", "REVOKED", "EXPIRED"])),
});

const createInvitationSchema = v.object({
  email: v.string({
    minLength: 3,
    maxLength: 254,
    pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    patternMessage: "A valid email address is required.",
  }),
  roleId: v.string({ minLength: 1, maxLength: 64 }),
  expiresInHours: v.optional(v.number({ integer: true, min: 1, max: 720 })),
});

export const GET = withErrorHandler(async (request: Request) => {
  const tenant = await authorizeRequest(PERMISSIONS.MEMBERSHIP_READ, { request });
  const pagination = parsePaginationParams(request);
  const query = validateSearchParams(request, listInvitationsQuerySchema);

  const result = await listOrganizationInvitations(tenant.organization.id, {
    ...pagination,
    ...query,
  });

  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withErrorHandler(async (request: Request) => {
  const tenant = await authorizeRequest(PERMISSIONS.MEMBERSHIP_INVITE, {
    request,
  });
  const body = await parseJsonBody(request, createInvitationSchema);
  const created = await createInvitation(
    tenant.organization.id,
    tenant.user.id,
    body,
  );
  return apiSuccess(created, { status: 201 });
});
