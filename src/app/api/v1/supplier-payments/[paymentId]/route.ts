import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { getSupplierPaymentById } from "@/server/modules/finance/supplier-payment.service";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(
  request: Request,
  context: { params: Promise<{ paymentId: string }> },
) {
  try {
    const { paymentId } = await context.params;
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    const actor = await resolveFinanceActor(request.headers, organizationId);
    const data = await getSupplierPaymentById(getPrisma(), actor, paymentId);
    return Response.json({ data });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
