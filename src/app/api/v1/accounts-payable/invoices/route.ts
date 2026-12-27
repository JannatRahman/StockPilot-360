import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { listApInvoices } from "@/server/modules/finance/accounts-payable.service";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { apInvoicesQuerySchema } from "@/server/modules/finance/schemas";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsed = apInvoicesQuerySchema.safeParse({
      organizationId: url.searchParams.get("organizationId") ?? "",
      supplierId: url.searchParams.get("supplierId") ?? undefined,
      currencyCode: url.searchParams.get("currencyCode") ?? undefined,
      asOfDate: url.searchParams.get("asOfDate") ?? undefined,
      paymentStatus: url.searchParams.get("paymentStatus") ?? undefined,
      overdueOnly: url.searchParams.get("overdueOnly") ?? undefined,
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
    const result = await listApInvoices(getPrisma(), actor, {
      supplierId: parsed.data.supplierId,
      currencyCode: parsed.data.currencyCode,
      asOfDate: parsed.data.asOfDate,
      paymentStatus: parsed.data.paymentStatus,
      overdueOnly: parsed.data.overdueOnly,
      openOnly: parsed.data.openOnly,
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
    return Response.json(result);
  } catch (error) {
    return financeErrorResponse(error);
  }
}
