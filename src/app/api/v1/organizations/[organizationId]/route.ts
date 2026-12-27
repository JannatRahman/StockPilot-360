import {
  coreApiErrorResponse,
  requireVerifiedOrgMember,
} from "@/server/modules/core/auth-session";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(
  request: Request,
  context: { params: Promise<{ organizationId: string }> },
) {
  try {
    const { organizationId } = await context.params;
    const actor = await requireVerifiedOrgMember(request.headers, organizationId);
    const prisma = getPrisma();

    const organization = await prisma.organization.findUnique({
      where: { id: actor.organizationId },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        baseCurrencyCode: true,
        baseCurrencyLockedAt: true,
        timezone: true,
        invoiceQtyTolerancePct: true,
        invoicePriceTolerancePct: true,
        defaultLandedCostMethod: true,
        createdAt: true,
      },
    });
    if (!organization) {
      return Response.json(
        { error: "Organization not found.", code: "ORG_NOT_FOUND" },
        { status: 404 },
      );
    }

    return Response.json({
      organization: {
        ...organization,
        invoiceQtyTolerancePct: organization.invoiceQtyTolerancePct.toString(),
        invoicePriceTolerancePct: organization.invoicePriceTolerancePct.toString(),
      },
      actor: {
        userId: actor.userId,
        roleKeys: actor.roleKeys,
        isReadOnly: actor.isReadOnly,
      },
    });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
