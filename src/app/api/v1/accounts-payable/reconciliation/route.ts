import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { getApReconciliationReport } from "@/server/modules/finance/accounts-payable.service";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { apBaseQuerySchema } from "@/server/modules/finance/schemas";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsed = apBaseQuerySchema.safeParse({
      organizationId: url.searchParams.get("organizationId") ?? "",
      supplierId: url.searchParams.get("supplierId") ?? undefined,
      currencyCode: url.searchParams.get("currencyCode") ?? undefined,
      asOfDate: url.searchParams.get("asOfDate") ?? undefined,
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
    const result = await getApReconciliationReport(getPrisma(), actor, {
      supplierId: parsed.data.supplierId,
      currencyCode: parsed.data.currencyCode,
      asOfDate: parsed.data.asOfDate,
    });
    return Response.json(result);
  } catch (error) {
    return financeErrorResponse(error);
  }
}
