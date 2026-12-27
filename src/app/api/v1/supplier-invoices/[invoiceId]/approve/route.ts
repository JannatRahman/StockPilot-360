import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { approveInvoiceSchema } from "@/server/modules/finance/schemas";
import { decideSupplierInvoiceApproval } from "@/server/modules/finance/supplier-invoice.service";
import { getPrisma } from "@/server/shared/database/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ invoiceId: string }> },
) {
  try {
    const { invoiceId } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = approveInvoiceSchema.safeParse(body);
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
    const data = await decideSupplierInvoiceApproval(
      getPrisma(),
      actor,
      invoiceId,
      {
        decision: parsed.data.decision,
        comment: parsed.data.comment,
      },
    );
    return Response.json({ data });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
