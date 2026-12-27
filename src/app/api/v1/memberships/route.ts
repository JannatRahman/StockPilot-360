import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import { v, validateSearchParams } from "@/server/middleware/validate-request";
import { listOrganizationMemberships } from "@/server/modules/memberships/memberships.service";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";
import { parsePaginationParams } from "@/server/shared/utils/pagination";

const listMembershipsQuerySchema = v.object({
  status: v.optional(v.enum(["INVITED", "ACTIVE", "SUSPENDED"])),
  search: v.optional(v.string({ maxLength: 100 })),
});

export const GET = withErrorHandler(async (request: Request) => {
  const tenant = await authorizeRequest(PERMISSIONS.MEMBERSHIP_READ, { request });
  const pagination = parsePaginationParams(request);
  const query = validateSearchParams(request, listMembershipsQuerySchema);

  const result = await listOrganizationMemberships(tenant.organization.id, {
    ...pagination,
    ...query,
  });

  return apiSuccess(result.items, { meta: result.meta });
});
