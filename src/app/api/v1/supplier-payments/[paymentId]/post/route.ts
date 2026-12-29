import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { postSupplierPaymentSchema } from "@/server/modules/finance/schemas";
import { postSupplierPayment } from "@/server/modules/finance/supplier-payment.service";
import { getPrisma } from "@/server/shared/database/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ paymentId: string }> },
) {
  try {
    const { paymentId } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = postSupplierPaymentSchema.safeParse(body);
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
    const data = await postSupplierPayment(getPrisma(), actor, paymentId);
    return Response.json({ data });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
