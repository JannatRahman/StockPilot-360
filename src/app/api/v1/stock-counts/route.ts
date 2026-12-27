import {
  coreApiErrorResponse,
  parsePaginationParams,
  requireVerifiedOrgMember,
} from "@/server/modules/core/auth-session";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    const actor = await requireVerifiedOrgMember(request.headers, organizationId);
    const { page, pageSize, skip } = parsePaginationParams(url);
    const prisma = getPrisma();

    const where = { organizationId: actor.organizationId };
    const total = await prisma.stockAdjustment.count({ where });
    const rows = await prisma.stockAdjustment.findMany({
      where,
      include: {
        product: { select: { id: true, sku: true, name: true } },
        warehouse: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ adjustmentDate: "desc" }, { id: "asc" }],
      skip,
      take: pageSize,
    });

    return Response.json({
      items: rows.map((a) => ({
        id: a.id,
        adjustmentNumber: a.adjustmentNumber,
        type: a.type,
        status: a.status,
        productSku: a.product.sku,
        productName: a.product.name,
        warehouseCode: a.warehouse.code,
        quantityDelta: a.quantityDelta.toString(),
        reason: a.reason,
        adjustmentDate: a.adjustmentDate.toISOString().slice(0, 10),
      })),
      total,
      page,
      pageSize,
    });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
