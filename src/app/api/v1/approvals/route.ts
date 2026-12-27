import {
  coreApiErrorResponse,
  requireVerifiedOrgMember,
} from "@/server/modules/core/auth-session";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    const actor = await requireVerifiedOrgMember(request.headers, organizationId);
    const prisma = getPrisma();

    const pendingInvoices = await prisma.supplierInvoice.findMany({
      where: { organizationId: actor.organizationId, status: "SUBMITTED" },
      include: { supplier: { select: { name: true } } },
      orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
      take: 50,
    });
    const pendingPos = await prisma.purchaseOrder.findMany({
      where: { organizationId: actor.organizationId, status: "SUBMITTED" },
      include: { supplier: { select: { name: true } } },
      orderBy: [{ orderDate: "asc" }, { id: "asc" }],
      take: 50,
    });

    const items = [
      ...pendingInvoices.map((inv) => ({
        id: inv.id,
        type: "SUPPLIER_INVOICE",
        reference: inv.invoiceNumber,
        party: inv.supplier.name,
        currencyCode: inv.currencyCode,
        amount: inv.totalAmount.toString(),
        requiresExceptionApproval: inv.requiresExceptionApproval,
        submittedAt: inv.submittedAt?.toISOString() ?? null,
      })),
      ...pendingPos.map((po) => ({
        id: po.id,
        type: "PURCHASE_ORDER",
        reference: po.poNumber,
        party: po.supplier.name,
        currencyCode: po.currencyCode,
        amount: null,
        requiresExceptionApproval: false,
        submittedAt: po.createdAt.toISOString(),
      })),
    ];

    return Response.json({ items, total: items.length });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
