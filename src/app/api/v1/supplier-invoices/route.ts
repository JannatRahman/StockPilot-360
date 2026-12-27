import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { createSupplierInvoiceSchema } from "@/server/modules/finance/schemas";
import {
  createSupplierInvoice,
  listSupplierInvoices,
} from "@/server/modules/finance/supplier-invoice.service";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    const actor = await resolveFinanceActor(request.headers, organizationId);
    const result = await listSupplierInvoices(getPrisma(), actor, {
      search: url.searchParams.get("search"),
      status: url.searchParams.get("status"),
      supplierId: url.searchParams.get("supplierId"),
      currencyCode: url.searchParams.get("currencyCode"),
      page: Number(url.searchParams.get("page") ?? 1),
      pageSize: Number(url.searchParams.get("pageSize") ?? 25),
    });
    return Response.json(result);
  } catch (error) {
    return financeErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = createSupplierInvoiceSchema.safeParse(body);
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
    const created = await createSupplierInvoice(getPrisma(), actor, parsed.data);
    return Response.json({ data: created }, { status: 201 });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
