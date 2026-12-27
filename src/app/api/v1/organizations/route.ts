import {
  coreApiErrorResponse,
  requireVerifiedSessionUser,
} from "@/server/modules/core/auth-session";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  try {
    const user = await requireVerifiedSessionUser(request.headers);
    const prisma = getPrisma();

    const memberships = await prisma.membership.findMany({
      where: { userId: user.id, status: "ACTIVE" },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            status: true,
            baseCurrencyCode: true,
            timezone: true,
            defaultLandedCostMethod: true,
          },
        },
        roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: { select: { key: true } } },
                },
              },
            },
          },
        },
      },
      orderBy: [{ organization: { name: "asc" } }, { id: "asc" }],
    });

    const items = memberships.map((m) => {
      const roleKeys = m.roles.map((r) => r.role.key.toUpperCase());
      const permissions = [
        ...new Set(
          m.roles.flatMap((r) =>
            r.role.permissions.map((rp) => rp.permission.key),
          ),
        ),
      ].sort();
      return {
        membershipId: m.id,
        organizationId: m.organization.id,
        name: m.organization.name,
        slug: m.organization.slug,
        status: m.organization.status,
        baseCurrencyCode: m.organization.baseCurrencyCode,
        timezone: m.organization.timezone,
        defaultLandedCostMethod: m.organization.defaultLandedCostMethod,
        roleKeys,
        permissions,
      };
    });

    return Response.json({
      user: { id: user.id, email: user.email, name: user.name },
      items,
      total: items.length,
    });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
