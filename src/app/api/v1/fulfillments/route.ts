import {
  assertCanMutate,
  isReadOnlyRole,
  requireTenantSession,
  securityErrorResponse,
} from "@/server/middleware/authorize";
import { ensurePayloadTenant } from "@/server/middleware/tenant-context";
import { appendAuditLog } from "@/server/modules/audit/store";
import {
  dispatchOrderPartial,
  listFulfillments,
} from "@/server/modules/sales/store";
import { SALES_MUTATION_ROLES } from "@/types/role";

export function GET(request: Request) {
  try {
    const session = requireTenantSession(request);
    return Response.json({
      organizationId: session.organizationId,
      data: listFulfillments(session.organizationId),
    });
  } catch (error) {
    return securityErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = requireTenantSession(request);
    if (isReadOnlyRole(session.role)) {
      appendAuditLog({
        organizationId: session.organizationId,
        user: session.userName,
        role: session.role,
        action: "ACCESS_DENIED",
        resource: "Fulfillment Dispatch",
        resourceId: "POST /api/v1/fulfillments",
        status: "FAILED",
        details: `403 Forbidden: ${session.role} attempted to dispatch an order.`,
      });
    }
    assertCanMutate(session, SALES_MUTATION_ROLES, "dispatch orders");

    const body = (await request.json()) as Record<string, unknown>;
    ensurePayloadTenant(session, body.organizationId);

    const updated = dispatchOrderPartial(session, {
      orderId: String(body.orderId ?? ""),
      batchId: String(body.batchId ?? ""),
      dispatchQty: Number(body.dispatchQty),
    });
    return Response.json({ data: updated }, { status: 201 });
  } catch (error) {
    return securityErrorResponse(error);
  }
}

export function PUT(request: Request) {
  return POST(request);
}

export function PATCH(request: Request) {
  return POST(request);
}

export function DELETE(request: Request) {
  try {
    const session = requireTenantSession(request);
    assertCanMutate(session, SALES_MUTATION_ROLES, "delete fulfillments");
    return Response.json(
      { error: "Fulfillment records are immutable and cannot be deleted." },
      { status: 405 },
    );
  } catch (error) {
    return securityErrorResponse(error);
  }
}
