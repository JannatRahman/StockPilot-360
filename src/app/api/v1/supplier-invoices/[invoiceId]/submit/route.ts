import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { submitSupplierInvoice } from "@/server/modules/finance/supplier-invoice.service";
import { getPrisma } from "@/server/shared/database/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ invoiceId: string }> },
) {
  try {
    const { invoiceId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      organizationId?: string;
    };
    const actor = await resolveFinanceActor(
      request.headers,
      body.organizationId ?? "",
    );
    const data = await submitSupplierInvoice(getPrisma(), actor, invoiceId);
    return Response.json({ data });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
