import { z } from "zod";
import {
  coreApiErrorResponse,
  parsePaginationParams,
  requireVerifiedOrgMember,
} from "@/server/modules/core/auth-session";
import { assertFinancePermission } from "@/server/modules/finance/auth";
import { getPrisma } from "@/server/shared/database/prisma";

const createWarehouseSchema = z.object({
  organizationId: z.string().min(1),
  code: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(160),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    const actor = await requireVerifiedOrgMember(request.headers, organizationId);
    const { page, pageSize, skip } = parsePaginationParams(url);
    const prisma = getPrisma();

    const where = { organizationId: actor.organizationId };
    const total = await prisma.warehouse.count({ where });
    const items = await prisma.warehouse.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip,
      take: pageSize,
    });

    return Response.json({ items, total, page, pageSize });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = createWarehouseSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const actor = await requireVerifiedOrgMember(
      request.headers,
      parsed.data.organizationId,
    );
    assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true });

    const warehouse = await getPrisma().warehouse.create({
      data: {
        organizationId: actor.organizationId,
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
      },
    });
    return Response.json({ warehouse }, { status: 201 });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
