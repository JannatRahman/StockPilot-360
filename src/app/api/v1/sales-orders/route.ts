import { createSalesRouteHandlers } from "@/server/modules/sales/sales.handlers";
import {
  assertCanMutate,
  requireTenantSession,
  securityErrorResponse,
  SecurityError,
} from "@/server/middleware/authorize";
import { SALES_MUTATION_ROLES } from "@/types/role";
import {
  cancelPersistentSalesOrder,
  reservePersistentSalesOrder,
} from "@/server/modules/sales/persistent.service";
import { financeErrorResponse } from "@/server/modules/finance/errors";

const handlers = createSalesRouteHandlers();
const mutationError = (error: unknown) =>
  error instanceof SecurityError ? securityErrorResponse(error) : financeErrorResponse(error);

export const GET = handlers.getSalesOrders;
export const POST = handlers.postSalesOrder;

export async function PATCH(request: Request) {
  let session: Awaited<ReturnType<typeof requireTenantSession>> | undefined;
  try {
    session = await requireTenantSession(request);
    assertCanMutate(session, SALES_MUTATION_ROLES, "reserve stock for sales orders");
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (body.status !== "RESERVED") {
      return Response.json({ error: "Unsupported sales order transition.", code: "INVALID_STATUS_TRANSITION" }, { status: 409 });
    }
    return Response.json({ data: await reservePersistentSalesOrder(session, String(body.orderId ?? "")) });
  } catch (error) {
    return session ? mutationError(error) : securityErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
  let session: Awaited<ReturnType<typeof requireTenantSession>> | undefined;
  try {
    session = await requireTenantSession(request);
    assertCanMutate(session, SALES_MUTATION_ROLES, "cancel sales orders");
    const orderId = new URL(request.url).searchParams.get("orderId") ?? "";
    return Response.json({ data: await cancelPersistentSalesOrder(session, orderId) });
  } catch (error) {
    return session ? mutationError(error) : securityErrorResponse(error);
  }
}
