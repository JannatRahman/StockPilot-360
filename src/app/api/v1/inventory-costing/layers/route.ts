import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { listInventoryCostLayers } from "@/server/modules/finance/inventory-costing.service";
import { costLayersQuerySchema } from "@/server/modules/finance/schemas";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsed = costLayersQuerySchema.safeParse({
      organizationId: url.searchParams.get("organizationId") ?? "",
      warehouseId: url.searchParams.get("warehouseId") ?? undefined,
      productId: url.searchParams.get("productId") ?? undefined,
      currencyCode: url.searchParams.get("currencyCode") ?? undefined,
      openOnly: url.searchParams.get("openOnly") ?? undefined,
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
    });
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
    const result = await listInventoryCostLayers(getPrisma(), actor, {
      warehouseId: parsed.data.warehouseId,
      productId: parsed.data.productId,
      currencyCode: parsed.data.currencyCode,
      openOnly: parsed.data.openOnly,
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
    return Response.json(result);
  } catch (error) {
    return financeErrorResponse(error);
  }
}
