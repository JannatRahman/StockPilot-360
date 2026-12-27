import "server-only";
import { resolveFinanceActor, type VerifiedFinanceActor } from "./auth";
import { financeErrorResponse } from "./errors";
import type { FinancialReportQueryOptions } from "./financial-reports.service";
import { financialReportQuerySchema } from "./schemas";

export async function handleFinancialReportGet(
  request: Request,
  handler: (
    actor: VerifiedFinanceActor,
    options: FinancialReportQueryOptions,
  ) => Promise<unknown>,
): Promise<Response> {
  try {
    const url = new URL(request.url);
    const parsed = financialReportQuerySchema.safeParse({
      organizationId: url.searchParams.get("organizationId") ?? "",
      supplierId: url.searchParams.get("supplierId") ?? undefined,
      warehouseId: url.searchParams.get("warehouseId") ?? undefined,
      productId: url.searchParams.get("productId") ?? undefined,
      currencyCode: url.searchParams.get("currencyCode") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      costType: url.searchParams.get("costType") ?? undefined,
      allocationMethod: url.searchParams.get("allocationMethod") ?? undefined,
      eventType: url.searchParams.get("eventType") ?? undefined,
      fromDate: url.searchParams.get("fromDate") ?? undefined,
      toDate: url.searchParams.get("toDate") ?? undefined,
      asOfDate: url.searchParams.get("asOfDate") ?? undefined,
      sortBy: url.searchParams.get("sortBy") ?? undefined,
      sortOrder: url.searchParams.get("sortOrder") ?? undefined,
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
    const result = await handler(actor, {
      supplierId: parsed.data.supplierId,
      warehouseId: parsed.data.warehouseId,
      productId: parsed.data.productId,
      currencyCode: parsed.data.currencyCode,
      status: parsed.data.status,
      costType: parsed.data.costType,
      allocationMethod: parsed.data.allocationMethod,
      eventType: parsed.data.eventType,
      fromDate: parsed.data.fromDate,
      toDate: parsed.data.toDate,
      asOfDate: parsed.data.asOfDate,
      sortBy: parsed.data.sortBy,
      sortOrder: parsed.data.sortOrder,
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
    return Response.json(result);
  } catch (error) {
    return financeErrorResponse(error);
  }
}
