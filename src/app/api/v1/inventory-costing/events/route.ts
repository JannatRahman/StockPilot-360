import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { listInventoryCostEvents } from "@/server/modules/finance/inventory-costing.service";
import { costEventsQuerySchema } from "@/server/modules/finance/schemas";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsed = costEventsQuerySchema.safeParse({
      organizationId: url.searchParams.get("organizationId") ?? "",
      warehouseId: url.searchParams.get("warehouseId") ?? undefined,
      productId: url.searchParams.get("productId") ?? undefined,
      eventType: url.searchParams.get("eventType") ?? undefined,
      fromDate: url.searchParams.get("fromDate") ?? undefined,
      toDate: url.searchParams.get("toDate") ?? undefined,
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
    const result = await listInventoryCostEvents(getPrisma(), actor, {
      warehouseId: parsed.data.warehouseId,
      productId: parsed.data.productId,
      eventType: parsed.data.eventType,
      fromDate: parsed.data.fromDate,
      toDate: parsed.data.toDate,
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
    return Response.json(result);
  } catch (error) {
    return financeErrorResponse(error);
  }
}
