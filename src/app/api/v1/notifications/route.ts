import {
  coreApiErrorResponse,
  requireVerifiedOrgMember,
} from "@/server/modules/core/auth-session";
import { toUtcDateOnly } from "@/server/modules/finance/ap-math";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    const actor = await requireVerifiedOrgMember(request.headers, organizationId);
    const prisma = getPrisma();
    const today = toUtcDateOnly(new Date());

    const overdueCount = await prisma.supplierInvoice.count({
      where: {
        organizationId: actor.organizationId,
        status: { in: ["APPROVED", "POSTED"] },
        outstandingAmount: { gt: 0 },
        dueDate: { lt: today },
      },
    });
    const pendingInvoiceApprovals = await prisma.supplierInvoice.count({
      where: {
        organizationId: actor.organizationId,
        status: "SUBMITTED",
      },
    });
    const pendingPoApprovals = await prisma.purchaseOrder.count({
      where: {
        organizationId: actor.organizationId,
        status: "SUBMITTED",
      },
    });

    const items = [];
    if (overdueCount > 0) {
      items.push({
        id: "overdue-ap-invoices",
        severity: "WARNING",
        category: "ACCOUNTS_PAYABLE",
        title: `${overdueCount} overdue supplier invoice${overdueCount === 1 ? "" : "s"}`,
        message: "Open supplier liabilities past due date require attention.",
      });
    }
    if (pendingInvoiceApprovals > 0) {
      items.push({
        id: "pending-invoice-approvals",
        severity: "INFO",
        category: "APPROVALS",
        title: `${pendingInvoiceApprovals} supplier invoice${pendingInvoiceApprovals === 1 ? "" : "s"} awaiting approval`,
        message: "Submitted invoices are queued for SoD review.",
      });
    }
    if (pendingPoApprovals > 0) {
      items.push({
        id: "pending-po-approvals",
        severity: "INFO",
        category: "PROCUREMENT",
        title: `${pendingPoApprovals} purchase order${pendingPoApprovals === 1 ? "" : "s"} awaiting approval`,
        message: "Submitted purchase orders are pending authorization.",
      });
    }

    return Response.json({ items, total: items.length });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
