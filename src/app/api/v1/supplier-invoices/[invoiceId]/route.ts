import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import {
  cancelSupplierInvoice,
  getSupplierInvoiceById,
} from "@/server/modules/finance/supplier-invoice.service";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(
  request: Request,
  context: { params: Promise<{ invoiceId: string }> },
) {
  try {
    const { invoiceId } = await context.params;
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    const actor = await resolveFinanceActor(request.headers, organizationId);
    const data = await getSupplierInvoiceById(getPrisma(), actor, invoiceId);
    return Response.json({ data });
  } catch (error) {
    return financeErrorResponse(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ invoiceId: string }> },
) {
  try {
    const { invoiceId } = await context.params;
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    const reason = url.searchParams.get("reason") ?? undefined;
    const actor = await resolveFinanceActor(request.headers, organizationId);
    const data = await cancelSupplierInvoice(
      getPrisma(),
      actor,
      invoiceId,
      reason,
    );
    return Response.json({ data });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
