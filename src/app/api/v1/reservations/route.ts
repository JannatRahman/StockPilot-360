import { createReservationsRouteHandlers } from "@/server/modules/reservations/reservations.handlers";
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

const handlers = createReservationsRouteHandlers();
const mutationError = (error: unknown) =>
  error instanceof SecurityError ? securityErrorResponse(error) : financeErrorResponse(error);

export const GET = handlers.getReservations;

export async function POST(request: Request) {
  const body = (await request.clone().json().catch(() => null)) as Record<string, unknown> | null;
  if (body && typeof body.orderId === "string") {
    let session: Awaited<ReturnType<typeof requireTenantSession>> | undefined;
    try {
      session = await requireTenantSession(request);
      assertCanMutate(session, SALES_MUTATION_ROLES, "reserve stock for sales orders");
      return Response.json({ data: await reservePersistentSalesOrder(session, body.orderId) }, { status: 201 });
    } catch (error) {
      return session ? mutationError(error) : securityErrorResponse(error);
    }
  }
  return handlers.postReservation(request);
}

export async function DELETE(request: Request) {
  let session: Awaited<ReturnType<typeof requireTenantSession>> | undefined;
  try {
    session = await requireTenantSession(request);
    assertCanMutate(session, SALES_MUTATION_ROLES, "release stock reservations");
    const orderId = new URL(request.url).searchParams.get("orderId") ?? "";
    return Response.json({ data: await cancelPersistentSalesOrder(session, orderId) });
  } catch (error) {
    return session ? mutationError(error) : securityErrorResponse(error);
  }
}
