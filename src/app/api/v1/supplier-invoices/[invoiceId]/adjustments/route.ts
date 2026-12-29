import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { createInvoiceAdjustmentSchema } from "@/server/modules/finance/schemas";
import { createAndApplyInvoiceAdjustment } from "@/server/modules/finance/supplier-invoice.service";
import { getPrisma } from "@/server/shared/database/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ invoiceId: string }> },
) {
  try {
    const { invoiceId } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = createInvoiceAdjustmentSchema.safeParse(body);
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
    const data = await createAndApplyInvoiceAdjustment(
      getPrisma(),
      actor,
      invoiceId,
      parsed.data,
    );
    return Response.json({ data }, { status: 201 });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
