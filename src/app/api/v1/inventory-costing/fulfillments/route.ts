import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { dispatchFulfillmentWithFifoCogs } from "@/server/modules/finance/inventory-costing.service";
import { dispatchFulfillmentCogsSchema } from "@/server/modules/finance/schemas";
import { getPrisma } from "@/server/shared/database/prisma";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = dispatchFulfillmentCogsSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const actor = await resolveFinanceActor(
      request.headers,
      parsed.data.organizationId,
    );
    const result = await dispatchFulfillmentWithFifoCogs(getPrisma(), actor, {
      salesOrderId: parsed.data.salesOrderId,
      fulfillmentNo: parsed.data.fulfillmentNo,
      dispatchDate: parsed.data.dispatchDate,
      idempotencyKey: parsed.data.idempotencyKey,
      items: parsed.data.items,
    });
    return Response.json(result, { status: result.idempotentReplay ? 200 : 201 });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
