import {
  coreApiErrorResponse,
  requireVerifiedOrgMember,
} from "@/server/modules/core/auth-session";
import { getGeneralFinancialSummaryReport } from "@/server/modules/finance/financial-reports.service";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    const actor = await requireVerifiedOrgMember(request.headers, organizationId);
    const prisma = getPrisma();

    const productCount = await prisma.product.count({
      where: { organizationId: actor.organizationId },
    });
    const warehouseCount = await prisma.warehouse.count({
      where: { organizationId: actor.organizationId },
    });
    const supplierCount = await prisma.supplier.count({
      where: { organizationId: actor.organizationId },
    });
    const openPoCount = await prisma.purchaseOrder.count({
      where: {
        organizationId: actor.organizationId,
        status: { in: ["DRAFT", "SUBMITTED", "APPROVED", "PARTIALLY_RECEIVED"] },
      },
    });
    const openSoCount = await prisma.salesOrder.count({
      where: {
        organizationId: actor.organizationId,
        status: { in: ["PENDING", "RESERVED", "PACKED", "DISPATCHED"] },
      },
    });

    const financialSummary = actor.permissions.has("FINANCE_REPORT_READ")
      ? await getGeneralFinancialSummaryReport(prisma, actor, {
          asOfDate: url.searchParams.get("asOfDate") ?? undefined,
        })
      : null;

    return Response.json({
      organizationId: actor.organizationId,
      counts: {
        products: productCount,
        warehouses: warehouseCount,
        suppliers: supplierCount,
        openPurchaseOrders: openPoCount,
        openSalesOrders: openSoCount,
      },
      financialSummary,
    });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
