import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { allocateLandedCostDocument } from "@/server/modules/finance/inventory-costing.service";
import { allocateLandedCostSchema } from "@/server/modules/finance/schemas";
import { getPrisma } from "@/server/shared/database/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  try {
    const { documentId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = allocateLandedCostSchema.safeParse(body);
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
    const result = await allocateLandedCostDocument(getPrisma(), actor, documentId, {
      targetLayerIds: parsed.data.targetLayerIds,
      allocationMethod: parsed.data.allocationMethod,
      businessDate: parsed.data.businessDate,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    return Response.json(result, { status: 201 });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
