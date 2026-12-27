import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import {
  createSupplierSchema,
  updateSupplierSchema,
} from "@/server/modules/finance/schemas";
import {
  createSupplier,
  listSuppliers,
  updateSupplier,
} from "@/server/modules/finance/supplier.service";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    const actor = await resolveFinanceActor(request.headers, organizationId);
    const result = await listSuppliers(getPrisma(), actor, {
      search: url.searchParams.get("search"),
      status: url.searchParams.get("status"),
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
    const parsed = createSupplierSchema.safeParse(body);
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
    const supplier = await createSupplier(getPrisma(), actor, parsed.data);
    return Response.json({ data: supplier }, { status: 201 });
  } catch (error) {
    return financeErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = updateSupplierSchema.safeParse(body);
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
    const updated = await updateSupplier(
      getPrisma(),
      actor,
      parsed.data.supplierId,
      parsed.data,
    );
    return Response.json({ data: updated });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
