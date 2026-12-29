import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { createOpeningInventoryCostLayer } from "@/server/modules/finance/inventory-costing.service";
import { openingInventoryCostSchema } from "@/server/modules/finance/schemas";
import { getPrisma } from "@/server/shared/database/prisma";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = openingInventoryCostSchema.safeParse(body);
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
    const result = await createOpeningInventoryCostLayer(getPrisma(), actor, {
      warehouseId: parsed.data.warehouseId,
      productId: parsed.data.productId,
      quantity: parsed.data.quantity,
      unitCost: parsed.data.unitCost,
      currencyCode: parsed.data.currencyCode,
      businessDate: parsed.data.businessDate,
      reference: parsed.data.reference,
      note: parsed.data.note,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    return Response.json(result, { status: result.idempotentReplay ? 200 : 201 });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
