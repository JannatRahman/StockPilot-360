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

    const roles = await prisma.role.findMany({
      where: { organizationId: actor.organizationId },
      include: {
        permissions: {
          include: { permission: { select: { key: true, description: true } } },
        },
        _count: { select: { memberships: true } },
      },
      orderBy: [{ key: "asc" }, { id: "asc" }],
    });

    return Response.json({
      items: roles.map((r) => ({
        id: r.id,
        key: r.key,
        name: r.name,
        memberCount: r._count.memberships,
        permissions: r.permissions.map((p) => p.permission),
      })),
      total: roles.length,
    });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
