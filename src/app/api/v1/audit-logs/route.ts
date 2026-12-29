import { PERMISSIONS } from "@/lib/permissions";
import { getPrisma } from "@/server/shared/database/prisma";
import { authorizeRequest } from "@/server/middleware/authorize";
import { listOrganizationAuditLogs, recordAuditLog } from "@/server/modules/audit/audit.service";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";
import { parsePaginationParams } from "@/server/shared/utils/pagination";
import { validateSearchParams, v } from "@/server/middleware/validate-request";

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

async function rejectAuditMutation(request: Request, method: string): Promise<Response> {
  const tenant = await authorizeRequest(PERMISSIONS.AUDIT_READ, { request });
  await recordAuditLog(getPrisma(), {
    organizationId: tenant.organization.id,
    actorUserId: tenant.user.id,
    action: "audit_log.mutation_denied",
    entityType: "AuditLog",
    entityId: `${method} /api/v1/audit-logs`,
    metadata: {
      method,
      actorRole: tenant.roles.map((entry) => entry.key),
      denial: "Audit logs are immutable.",
    },
  });
  return Response.json({ error: "Audit logs are immutable.", code: "AUDIT_LOG_IMMUTABLE" }, { status: 403 });
}

export async function POST(request: Request) { return rejectAuditMutation(request, "POST"); }
export async function PUT(request: Request) { return rejectAuditMutation(request, "PUT"); }
export async function PATCH(request: Request) { return rejectAuditMutation(request, "PATCH"); }
export async function DELETE(request: Request) { return rejectAuditMutation(request, "DELETE"); }
