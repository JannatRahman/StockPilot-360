import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import {
  createStockTransfer,
  listStockTransfers,
} from "@/server/modules/finance/inventory-costing.service";
import { createStockTransferSchema } from "@/server/modules/finance/schemas";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    if (!organizationId) {
      return Response.json(
        { error: "organizationId query parameter is required." },
        { status: 400 },
      );
    }

    const actor = await resolveFinanceActor(request.headers, organizationId);
    const result = await listStockTransfers(getPrisma(), actor, {
      status: url.searchParams.get("status") ?? undefined,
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
    const body = await request.json().catch(() => null);
    const parsed = createStockTransferSchema.safeParse(body);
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
    const result = await createStockTransfer(getPrisma(), actor, {
      transferNumber: parsed.data.transferNumber,
      sourceWarehouseId: parsed.data.sourceWarehouseId,
      destWarehouseId: parsed.data.destWarehouseId,
      transferDate: parsed.data.transferDate,
      executeImmediately: parsed.data.executeImmediately,
      idempotencyKey: parsed.data.idempotencyKey,
      items: parsed.data.items,
    });
    return Response.json(result, { status: result.idempotentReplay ? 200 : 201 });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
