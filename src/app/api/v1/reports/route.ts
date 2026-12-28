import { INVENTORY_VALUATION_ITEMS } from "@/components/modules/finance/mock-data";
import { listFulfillments } from "@/server/modules/sales/store";
import {
  assertCanMutate,
  isReadOnlyRole,
  requireTenantSession,
  securityErrorResponse,
} from "@/server/middleware/authorize";
import { appendAuditLog } from "@/server/modules/audit/store";
import type { RoleKey } from "@/types/role";

const REPORT_MUTATION_ROLES: ReadonlySet<RoleKey> = new Set<RoleKey>([
  "SUPER_ADMIN",
  "OWNER",
  "ADMIN",
  "FINANCE_OFFICER",
]);

export async function GET(request: Request) {
  try {
    const session = await requireTenantSession(request);
    const { batches } = listFulfillments(session.organizationId);
    const fifoTotal = INVENTORY_VALUATION_ITEMS.reduce((s, i) => s + i.fifoValue, 0);
    const wacTotal = INVENTORY_VALUATION_ITEMS.reduce((s, i) => s + i.wacValue, 0);

    return Response.json({
      organizationId: session.organizationId,
      readOnly: isReadOnlyRole(session.role),
      data: {
        valuation: {
          fifoTotal,
          wacTotal,
          variance: fifoTotal - wacTotal,
        },
        batchCount: batches.length,
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    return securityErrorResponse(error);
  }
}

async function rejectIfReadOnlyOrUnauthorized(request: Request, method: string) {
  try {
    const session = await requireTenantSession(request);
    if (isReadOnlyRole(session.role)) {
      appendAuditLog({
        organizationId: session.organizationId,
        user: session.userName,
        role: session.role,
        action: "ACCESS_DENIED",
        resource: "Financial Report",
        resourceId: `${method} /api/v1/reports`,
        status: "FAILED",
        details: `403 Forbidden: ${session.role} attempted ${method} on read-only reports endpoint.`,
      });
    }
    assertCanMutate(session, REPORT_MUTATION_ROLES, "modify reports");
    return Response.json(
      { error: "Report mutation is not supported on this endpoint." },
      { status: 405 },
    );
  } catch (error) {
    return securityErrorResponse(error);
  }
}

export async function POST(request: Request) {
  return rejectIfReadOnlyOrUnauthorized(request, "POST");
}
export async function PUT(request: Request) {
  return rejectIfReadOnlyOrUnauthorized(request, "PUT");
}
export async function PATCH(request: Request) {
  return rejectIfReadOnlyOrUnauthorized(request, "PATCH");
}
export async function DELETE(request: Request) {
  return rejectIfReadOnlyOrUnauthorized(request, "DELETE");
}
