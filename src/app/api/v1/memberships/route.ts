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
    const total = await prisma.membership.count({ where });
    const rows = await prisma.membership.findMany({
      where,
      include: {
        user: { select: { id: true, email: true, name: true, emailVerified: true } },
        roles: { include: { role: { select: { id: true, key: true, name: true } } } },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip,
      take: pageSize,
    });

    return Response.json({
      items: rows.map((m) => ({
        id: m.id,
        userId: m.userId,
        email: m.user.email,
        name: m.user.name,
        emailVerified: m.user.emailVerified,
        status: m.status,
        roles: m.roles.map((r) => r.role),
        createdAt: m.createdAt.toISOString(),
      })),
      total,
      page,
      pageSize,
    });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
