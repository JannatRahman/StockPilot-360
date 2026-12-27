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

    // Strictly scoped to users with memberships in the verified organization
    const where = { organizationId: actor.organizationId };
    const total = await prisma.membership.count({ where });
    const rows = await prisma.membership.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true, image: true, emailVerified: true } },
        roles: { include: { role: { select: { key: true, name: true } } } },
      },
      orderBy: [{ user: { email: "asc" } }, { id: "asc" }],
      skip,
      take: pageSize,
    });

    return Response.json({
      items: rows.map((m) => ({
        id: m.user.id,
        name: m.user.name,
        email: m.user.email,
        image: m.user.image,
        emailVerified: m.user.emailVerified,
        membershipStatus: m.status,
        roles: m.roles.map((r) => r.role.key),
      })),
      total,
      page,
      pageSize,
    });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
