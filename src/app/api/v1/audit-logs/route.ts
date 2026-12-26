import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import { v, validateSearchParams } from "@/server/middleware/validate-request";
import { listOrganizationAuditLogs } from "@/server/modules/audit/audit.service";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";
import { parsePaginationParams } from "@/server/shared/utils/pagination";

const listAuditLogsQuerySchema = v.object({
  action: v.optional(v.string({ minLength: 1, maxLength: 100 })),
  entityType: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  entityId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
});

export const GET = withErrorHandler(async (request: Request) => {
  const tenant = await authorizeRequest(PERMISSIONS.AUDIT_READ, { request });
  const pagination = parsePaginationParams(request);
  const query = validateSearchParams(request, listAuditLogsQuerySchema);

  const result = await listOrganizationAuditLogs(tenant.organization.id, {
    ...pagination,
    ...query,
  });

  return apiSuccess(result.items, { meta: result.meta });
});
