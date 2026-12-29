import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { postGrnToCostLayers } from "@/server/modules/finance/inventory-costing.service";
import { postGrnCostLayerSchema } from "@/server/modules/finance/schemas";
import { getPrisma } from "@/server/shared/database/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ grnId: string }> },
) {
  try {
    const { grnId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = postGrnCostLayerSchema.safeParse(body);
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
    const result = await postGrnToCostLayers(getPrisma(), actor, grnId, {
      postingDate: parsed.data.postingDate,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    return Response.json(result, { status: result.alreadyPosted ? 200 : 201 });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
