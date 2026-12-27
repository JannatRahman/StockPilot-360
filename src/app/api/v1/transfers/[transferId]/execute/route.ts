import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { executeStockTransfer } from "@/server/modules/finance/inventory-costing.service";
import { executeStockTransferSchema } from "@/server/modules/finance/schemas";
import { getPrisma } from "@/server/shared/database/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ transferId: string }> },
) {
  try {
    const { transferId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = executeStockTransferSchema.safeParse(body);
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
    const result = await executeStockTransfer(getPrisma(), actor, transferId, {
      transferDate: parsed.data.transferDate,
    });
    return Response.json(result, { status: result.alreadyExecuted ? 200 : 201 });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
