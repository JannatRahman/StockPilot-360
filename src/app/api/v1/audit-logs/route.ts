import {
  assertCanMutate,
  isReadOnlyRole,
  requireTenantSession,
  securityErrorResponse,
} from "@/server/middleware/authorize";
import { appendAuditLog, listAuditLogs } from "@/server/modules/audit/store";
import type { RoleKey } from "@/types/role";

const EMPTY_ROLES: ReadonlySet<RoleKey> = new Set<RoleKey>();

export async function GET(request: Request) {
  try {
    const session = await requireTenantSession(request);
    const url = new URL(request.url);
    const data = listAuditLogs(session.organizationId, {
      search: url.searchParams.get("search"),
      role: url.searchParams.get("role"),
      status: url.searchParams.get("status"),
      action: url.searchParams.get("action"),
    });
    return Response.json({
      organizationId: session.organizationId,
      readOnly: isReadOnlyRole(session.role),
      data,
    });
  } catch (error) {
    return securityErrorResponse(error);
  }
}

async function rejectAuditMutation(request: Request, method: string) {
  try {
    const session = await requireTenantSession(request);
    appendAuditLog({
      organizationId: session.organizationId,
      user: session.userName,
      role: session.role,
      action: "ACCESS_DENIED",
      resource: "Audit Log",
      resourceId: `${method} /api/v1/audit-logs`,
      status: "FAILED",
      details: `403 Forbidden: ${session.role} attempted immutable audit log mutation (${method}).`,
    });
    assertCanMutate(session, EMPTY_ROLES, "modify immutable audit logs");
    return Response.json({ error: "Forbidden" }, { status: 403 });
  } catch (error) {
    return securityErrorResponse(error);
  }
}

export async function POST(request: Request) {
  return rejectAuditMutation(request, "POST");
}
export async function PUT(request: Request) {
  return rejectAuditMutation(request, "PUT");
}
export async function PATCH(request: Request) {
  return rejectAuditMutation(request, "PATCH");
}
export async function DELETE(request: Request) {
  return rejectAuditMutation(request, "DELETE");
}
