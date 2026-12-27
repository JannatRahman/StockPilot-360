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
    const warehouseId = url.searchParams.get("warehouseId") || undefined;
    const productId = url.searchParams.get("productId") || undefined;
    const prisma = getPrisma();

    const where = {
      organizationId: actor.organizationId,
      ...(warehouseId ? { warehouseId } : {}),
      ...(productId ? { productId } : {}),
    };

    const total = await prisma.stockMovement.count({ where });
    const rows = await prisma.stockMovement.findMany({
      where,
      include: {
        product: { select: { id: true, sku: true, name: true } },
        warehouse: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ occurredAt: "desc" }, { id: "asc" }],
      skip,
      take: pageSize,
    });

    return Response.json({
      items: rows.map((m) => ({
        id: m.id,
        type: m.type,
        productId: m.productId,
        productSku: m.product.sku,
        productName: m.product.name,
        warehouseId: m.warehouseId,
        warehouseCode: m.warehouse.code,
        warehouseName: m.warehouse.name,
        quantity: m.quantity.toString(),
        reference: m.reference,
        note: m.note,
        businessDate: m.businessDate?.toISOString().slice(0, 10) ?? null,
        occurredAt: m.occurredAt.toISOString(),
      })),
      total,
      page,
      pageSize,
    });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
