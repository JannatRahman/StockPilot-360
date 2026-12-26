import {
  assertCanMutate,
  isReadOnlyRole,
  requireTenantSession,
  securityErrorResponse,
} from "@/server/middleware/authorize";
import { ensurePayloadTenant } from "@/server/middleware/tenant-context";
import { appendAuditLog } from "@/server/modules/audit/store";
import {
  createSalesOrder,
  listSalesOrders,
  transitionSalesOrderStatus,
} from "@/server/modules/sales/store";
import { SALES_MUTATION_ROLES } from "@/types/role";
import type { SalesOrderStatus } from "@/types/sales";

export function GET(request: Request) {
  try {
    const session = requireTenantSession(request);
    const url = new URL(request.url);
    const data = listSalesOrders(session.organizationId, {
      search: url.searchParams.get("search"),
      status: url.searchParams.get("status"),
    });
    return Response.json({
      organizationId: session.organizationId,
      data,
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
        resource: "Sales Order",
        resourceId: "POST /api/v1/sales-orders",
        status: "FAILED",
        details: `403 Forbidden: ${session.role} attempted to create a sales order.`,
      });
    }
    assertCanMutate(session, SALES_MUTATION_ROLES, "create sales orders");

    const body = (await request.json()) as Record<string, unknown>;
    ensurePayloadTenant(session, body.organizationId);

    const created = createSalesOrder(session, {
      customerName: String(body.customerName ?? ""),
      customerEmail:
        typeof body.customerEmail === "string" ? body.customerEmail : undefined,
      productId: String(body.productId ?? ""),
      quantity: Number(body.quantity),
      unitPrice:
        typeof body.unitPrice === "number" ? body.unitPrice : undefined,
      oversellPolicy:
        body.oversellPolicy === "ALLOW_BACKORDER"
          ? "ALLOW_BACKORDER"
          : "STRICT_BLOCK",
      notes: typeof body.notes === "string" ? body.notes : undefined,
    });
    return Response.json({ data: created }, { status: 201 });
  } catch (error) {
    return securityErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = requireTenantSession(request);
    if (isReadOnlyRole(session.role)) {
      appendAuditLog({
        organizationId: session.organizationId,
        user: session.userName,
        role: session.role,
        action: "ACCESS_DENIED",
        resource: "Sales Order",
        resourceId: "PATCH /api/v1/sales-orders",
        status: "FAILED",
        details: `403 Forbidden: ${session.role} attempted to update a sales order.`,
      });
    }
    assertCanMutate(session, SALES_MUTATION_ROLES, "update sales orders");

    const body = (await request.json()) as Record<string, unknown>;
    ensurePayloadTenant(session, body.organizationId);

    const updated = transitionSalesOrderStatus(
      session,
      String(body.orderId ?? ""),
      String(body.status ?? "") as SalesOrderStatus,
    );
    return Response.json({ data: updated });
  } catch (error) {
    return securityErrorResponse(error);
  }
}

export function PUT(request: Request) {
  return PATCH(request);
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
        resource: "Sales Order",
        resourceId: "DELETE /api/v1/sales-orders",
        status: "FAILED",
        details: `403 Forbidden: ${session.role} attempted to cancel/delete a sales order.`,
      });
    }
    assertCanMutate(session, SALES_MUTATION_ROLES, "cancel sales orders");

    const url = new URL(request.url);
    const orderId = url.searchParams.get("orderId") ?? "";
    const cancelled = transitionSalesOrderStatus(session, orderId, "CANCELLED");
    return Response.json({ data: cancelled });
  } catch (error) {
    return securityErrorResponse(error);
  }
}
