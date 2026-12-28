import { assertCanMutate, requireTenantSession, securityErrorResponse, SecurityError } from "@/server/middleware/authorize";
import { SALES_MUTATION_ROLES } from "@/types/role";
import { cancelPersistentSalesOrder, createPersistentSalesOrder, listPersistentSalesOrders, reservePersistentSalesOrder } from "@/server/modules/sales/persistent.service";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { requireVerifiedOrgMember } from "@/server/modules/core/auth-session";

const salesErrorResponse = (error: unknown) => error instanceof SecurityError ? securityErrorResponse(error) : financeErrorResponse(error);

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const actor = await requireVerifiedOrgMember(request.headers, url.searchParams.get("organizationId") ?? request.headers.get("x-organization-id") ?? "");
    const data = await listPersistentSalesOrders(actor.organizationId, url.searchParams.get("search")?.trim() || undefined);
    return Response.json({ organizationId: actor.organizationId, data });
  } catch (error) { return securityErrorResponse(error); }
}

export async function POST(request: Request) {
  let session;
  try {
    session = await requireTenantSession(request);
    assertCanMutate(session, SALES_MUTATION_ROLES, "create sales orders");
    const body = await request.json() as Record<string, unknown>;
    const lines = Array.isArray(body.items) ? body.items as Array<Record<string, unknown>> : [{ productId: body.productId, quantity: body.quantity, unitPrice: body.unitPrice }];
    const created = await createPersistentSalesOrder(session, { customerName: String(body.customerName ?? ""), customerEmail: typeof body.customerEmail === "string" ? body.customerEmail : undefined, warehouseId: String(body.warehouseId ?? ""), notes: typeof body.notes === "string" ? body.notes : undefined, reserve: body.reserve === true, items: lines.map((line) => ({ productId: String(line.productId ?? ""), quantity: String(line.quantity ?? ""), unitPrice: String(line.unitPrice ?? "0") })) });
    return Response.json({ data: created }, { status: 201 });
  } catch (error) { return session ? salesErrorResponse(error) : securityErrorResponse(error); }
}

export async function PATCH(request: Request) {
  let session;
  try {
    session = await requireTenantSession(request);
    assertCanMutate(session, SALES_MUTATION_ROLES, "update sales orders");
    const body = await request.json() as Record<string, unknown>;
    if (body.status === "RESERVED") return Response.json({ data: await reservePersistentSalesOrder(session, String(body.orderId ?? "")) });
    return Response.json({ error: "Unsupported sales order transition.", code: "INVALID_STATUS_TRANSITION" }, { status: 409 });
  } catch (error) { return session ? salesErrorResponse(error) : securityErrorResponse(error); }
}

export async function DELETE(request: Request) {
  let session;
  try {
    session = await requireTenantSession(request);
    assertCanMutate(session, SALES_MUTATION_ROLES, "cancel sales orders");
    const orderId = new URL(request.url).searchParams.get("orderId") ?? "";
    return Response.json({ data: await cancelPersistentSalesOrder(session, orderId) });
  } catch (error) { return session ? salesErrorResponse(error) : securityErrorResponse(error); }
}
