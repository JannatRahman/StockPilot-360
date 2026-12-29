import "server-only";
import { auth } from "@/lib/auth";
import {
  FinanceAuthError,
  resolveFinanceActor,
  type VerifiedFinanceActor,
  type VerifiedSessionUser,
} from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { getPrisma } from "@/server/shared/database/prisma";

export async function requireVerifiedSessionUser(
  headers: Headers,
): Promise<VerifiedSessionUser> {
  const session = await auth.api.getSession({ headers }).catch(() => null);
  if (!session?.user?.id || !session?.user?.email) {
    throw new FinanceAuthError(
      401,
      "UNAUTHORIZED",
      "Verified database authentication session is required.",
    );
  }
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name ?? null,
  };
}

export async function requireVerifiedOrgMember(
  headers: Headers,
  organizationId: string,
): Promise<VerifiedFinanceActor> {
  return resolveFinanceActor(headers, organizationId, {
    prisma: getPrisma(),
  });
}

export function coreApiErrorResponse(error: unknown): Response {
  return financeErrorResponse(error);
}

export function parsePaginationParams(url: URL): {
  page: number;
  pageSize: number;
  skip: number;
} {
  const rawPage = Number(url.searchParams.get("page") ?? 1);
  const rawPageSize = Number(url.searchParams.get("pageSize") ?? 25);
  const page = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1;
  const pageSize = Number.isFinite(rawPageSize)
    ? Math.min(100, Math.max(1, Math.floor(rawPageSize)))
    : 25;
  return { page, pageSize, skip: (page - 1) * pageSize };
}
