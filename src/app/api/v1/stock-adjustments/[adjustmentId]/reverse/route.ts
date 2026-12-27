import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { reverseStockAdjustment } from "@/server/modules/finance/inventory-costing.service";
import { reverseStockAdjustmentSchema } from "@/server/modules/finance/schemas";
import { getPrisma } from "@/server/shared/database/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ adjustmentId: string }> },
) {
  try {
    const { adjustmentId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = reverseStockAdjustmentSchema.safeParse(body);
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
    const result = await reverseStockAdjustment(getPrisma(), actor, adjustmentId, {
      reversalDate: parsed.data.reversalDate,
      reason: parsed.data.reason,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    return Response.json(result, { status: 201 });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
