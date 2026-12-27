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

    const total = await prisma.inventoryBalance.count({ where });
    const rows = await prisma.inventoryBalance.findMany({
      where,
      include: {
        product: { select: { id: true, sku: true, name: true, status: true } },
        warehouse: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ warehouse: { code: "asc" } }, { product: { sku: "asc" } }],
      skip,
      take: pageSize,
    });

    return Response.json({
      items: rows.map((r) => ({
        organizationId: r.organizationId,
        productId: r.productId,
        productSku: r.product.sku,
        productName: r.product.name,
        productStatus: r.product.status,
        warehouseId: r.warehouseId,
        warehouseCode: r.warehouse.code,
        warehouseName: r.warehouse.name,
        quantity: r.quantity.toString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
      total,
      page,
      pageSize,
    });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
