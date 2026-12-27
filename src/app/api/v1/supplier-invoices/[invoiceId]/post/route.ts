import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { postInvoiceSchema } from "@/server/modules/finance/schemas";
import { postSupplierInvoice } from "@/server/modules/finance/supplier-invoice.service";
import { getPrisma } from "@/server/shared/database/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ invoiceId: string }> },
) {
  try {
    const { invoiceId } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = postInvoiceSchema.safeParse(body);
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
    const data = await postSupplierInvoice(
      getPrisma(),
      actor,
      invoiceId,
      parsed.data.postingDate,
    );
    return Response.json({ data });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
