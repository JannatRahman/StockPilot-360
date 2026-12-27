import {
  coreApiErrorResponse,
  requireVerifiedSessionUser,
} from "@/server/modules/core/auth-session";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  try {
    await requireVerifiedSessionUser(request.headers);
    const prisma = getPrisma();

    const items = await prisma.permission.findMany({
      orderBy: { key: "asc" },
    });
    return Response.json({ items, total: items.length });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
