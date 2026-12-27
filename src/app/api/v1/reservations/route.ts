import {
  assertCanMutate,
  isReadOnlyRole,
  requireTenantSession,
  securityErrorResponse,
} from "@/server/middleware/authorize";
import { ensurePayloadTenant } from "@/server/middleware/tenant-context";
import { appendAuditLog } from "@/server/modules/audit/store";
import {
  listReservations,
  transitionSalesOrderStatus,
} from "@/server/modules/sales/store";
import { SALES_MUTATION_ROLES } from "@/types/role";

export function GET(request: Request) {
  try {
    const session = requireTenantSession(request);
    return Response.json({
      organizationId: session.organizationId,
      data: listReservations(session.organizationId),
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
        resource: "Stock Reservation",
        resourceId: "POST /api/v1/reservations",
        status: "FAILED",
        details: `403 Forbidden: ${session.role} attempted to reserve stock.`,
      });
    }
    assertCanMutate(session, SALES_MUTATION_ROLES, "reserve stock");

    const body = (await request.json()) as Record<string, unknown>;
    ensurePayloadTenant(session, body.organizationId);
    const updated = transitionSalesOrderStatus(
      session,
      String(body.orderId ?? ""),
      "RESERVED",
    );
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

export async function DELETE(request: Request) {
  try {
    const session = requireTenantSession(request);
    if (isReadOnlyRole(session.role)) {
      appendAuditLog({
        organizationId: session.organizationId,
        user: session.userName,
        role: session.role,
        action: "ACCESS_DENIED",
        resource: "Stock Reservation",
        resourceId: "DELETE /api/v1/reservations",
        status: "FAILED",
        details: `403 Forbidden: ${session.role} attempted to release a reservation.`,
      });
    }
    assertCanMutate(session, SALES_MUTATION_ROLES, "release stock reservations");

    const url = new URL(request.url);
    const orderId = url.searchParams.get("orderId") ?? "";
    const released = transitionSalesOrderStatus(session, orderId, "CANCELLED");
    return Response.json({ data: released });
  } catch (error) {
    return securityErrorResponse(error);
  }
}
