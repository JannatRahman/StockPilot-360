import { assertCanMutate, requireTenantSession, securityErrorResponse, SecurityError } from "@/server/middleware/authorize";
import { SALES_MUTATION_ROLES } from "@/types/role";
import { getPrisma } from "@/server/shared/database/prisma";
import { recordPersistentPick } from "@/server/modules/sales/persistent.service";
import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { dispatchFulfillmentWithFifoCogs } from "@/server/modules/finance/inventory-costing.service";

const salesErrorResponse = (error: unknown) => error instanceof SecurityError ? securityErrorResponse(error) : financeErrorResponse(error);

export async function GET(request: Request) {
  try {
    const session = await requireTenantSession(request);
    const data = await getPrisma().fulfillment.findMany({ where: { organizationId: session.organizationId }, include: { items: true, salesOrder: { select: { orderNumber: true, customer: { select: { name: true } } } } }, orderBy: { createdAt: "desc" } });
    return Response.json({ organizationId: session.organizationId, data });
  } catch (error) { return securityErrorResponse(error); }
}

export async function POST(request: Request) {
  let session;
  try {
    session = await requireTenantSession(request);
    assertCanMutate(session, SALES_MUTATION_ROLES, "pick or fulfill orders");
    const body = await request.json() as Record<string, unknown>;
    if (body.action === "PICK") {
      const item = await recordPersistentPick(session, String(body.orderId ?? ""), String(body.salesOrderItemId ?? ""), String(body.quantity ?? ""));
      return Response.json({ data: item }, { status: 201 });
    }
    const items = Array.isArray(body.items) ? body.items as Array<Record<string, unknown>> : [];
    const actor = await resolveFinanceActor(request.headers, session.organizationId);
    const result = await dispatchFulfillmentWithFifoCogs(getPrisma(), actor, { salesOrderId: String(body.salesOrderId ?? body.orderId ?? ""), fulfillmentNo: String(body.fulfillmentNo ?? `FUL-${Date.now()}`), dispatchDate: typeof body.dispatchDate === "string" ? body.dispatchDate : new Date().toISOString().slice(0, 10), idempotencyKey: typeof body.idempotencyKey === "string" ? body.idempotencyKey : undefined, items: items.map((item) => ({ salesOrderItemId: String(item.salesOrderItemId ?? ""), quantity: String(item.quantity ?? "") })) });
    return Response.json(result, { status: result.idempotentReplay ? 200 : 201 });
  } catch (error) { return session ? salesErrorResponse(error) : securityErrorResponse(error); }
}
