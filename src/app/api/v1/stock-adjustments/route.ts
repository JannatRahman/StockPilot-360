import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import {
  createAndPostStockAdjustment,
  listStockAdjustments,
} from "@/server/modules/finance/inventory-costing.service";
import { createStockAdjustmentSchema } from "@/server/modules/finance/schemas";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    if (!organizationId) {
      return Response.json(
        { error: "organizationId query parameter is required." },
        { status: 400 },
      );
    }

    const actor = await resolveFinanceActor(request.headers, organizationId);
    const result = await listStockAdjustments(getPrisma(), actor, {
      warehouseId: url.searchParams.get("warehouseId") ?? undefined,
      productId: url.searchParams.get("productId") ?? undefined,
      page: Number(url.searchParams.get("page") ?? 1),
      pageSize: Number(url.searchParams.get("pageSize") ?? 25),
    });
    return Response.json(result);
  } catch (error) {
    return financeErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = createStockAdjustmentSchema.safeParse(body);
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
    const result = await createAndPostStockAdjustment(getPrisma(), actor, {
      adjustmentNumber: parsed.data.adjustmentNumber,
      warehouseId: parsed.data.warehouseId,
      productId: parsed.data.productId,
      type: parsed.data.type,
      quantityDelta: parsed.data.quantityDelta,
      unitCost: parsed.data.unitCost,
      currencyCode: parsed.data.currencyCode,
      reason: parsed.data.reason,
      adjustmentDate: parsed.data.adjustmentDate,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    return Response.json(result, { status: result.idempotentReplay ? 200 : 201 });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
