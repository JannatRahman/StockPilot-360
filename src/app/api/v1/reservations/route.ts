import { assertCanMutate, requireTenantSession, securityErrorResponse, SecurityError } from "@/server/middleware/authorize";
import { SALES_MUTATION_ROLES } from "@/types/role";
import { listPersistentSalesOrders, reservePersistentSalesOrder, cancelPersistentSalesOrder } from "@/server/modules/sales/persistent.service";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { requireVerifiedOrgMember } from "@/server/modules/core/auth-session";

const salesErrorResponse = (error: unknown) => error instanceof SecurityError ? securityErrorResponse(error) : financeErrorResponse(error);

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const actor = await requireVerifiedOrgMember(request.headers, url.searchParams.get("organizationId") ?? request.headers.get("x-organization-id") ?? "");
    const orders = await listPersistentSalesOrders(actor.organizationId);
    return Response.json({ organizationId: actor.organizationId, data: orders.filter((order) => ["RESERVED", "PACKED", "DISPATCHED"].includes(order.status)).flatMap((order) => order.items.filter((item) => Number(item.reservedQty) > 0).map((item) => ({ id: item.id, orderId: order.id, orderNumber: order.orderNumber, orderDate: order.orderDate, warehouseId: order.warehouseId, productId: item.productId, product: item.product, reservedQty: item.reservedQty, pickedQty: item.pickedQty, dispatchedQty: item.dispatchedQty, status: order.status }))) });
  } catch (error) { return securityErrorResponse(error); }
}

export async function POST(request: Request) {
  let session;
  try {
    session = await requireTenantSession(request);
    assertCanMutate(session, SALES_MUTATION_ROLES, "reserve stock");
    const body = await request.json() as Record<string, unknown>;
    return Response.json({ data: await reservePersistentSalesOrder(session, String(body.orderId ?? "")) }, { status: 201 });
  } catch (error) { return session ? salesErrorResponse(error) : securityErrorResponse(error); }
}

export async function DELETE(request: Request) {
  let session;
  try {
    session = await requireTenantSession(request);
    assertCanMutate(session, SALES_MUTATION_ROLES, "release stock reservations");
    const orderId = new URL(request.url).searchParams.get("orderId") ?? "";
    return Response.json({ data: await cancelPersistentSalesOrder(session, orderId) });
  } catch (error) { return session ? salesErrorResponse(error) : securityErrorResponse(error); }
}
