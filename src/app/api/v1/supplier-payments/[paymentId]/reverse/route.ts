import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { reverseSupplierPaymentSchema } from "@/server/modules/finance/schemas";
import { reverseSupplierPayment } from "@/server/modules/finance/supplier-payment.service";
import { getPrisma } from "@/server/shared/database/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ paymentId: string }> },
) {
  try {
    const { paymentId } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = reverseSupplierPaymentSchema.safeParse(body);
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
    const data = await reverseSupplierPayment(
      getPrisma(),
      actor,
      paymentId,
      {
        reason: parsed.data.reason,
        reversalDate: parsed.data.reversalDate,
      },
    );
    return Response.json({ data });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
