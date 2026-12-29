import "server-only";
import { headers } from "next/headers";
import {
  requireVerifiedOrgMember,
  requireVerifiedSessionUser,
} from "@/server/modules/core/auth-session";
import { FinanceAuthError } from "@/server/modules/finance/auth";
import { getPrisma } from "@/server/shared/database/prisma";

export interface BillingActor {
  userId: string;
  email: string;
  name: string;
  role: "OWNER";
  organizationId: string;
}

export type BillingAuthorizationResult =
  | { ok: true; actor: BillingActor }
  | { ok: false; status: 401 | 403 | 500; error: string };

function denied(
  status: 401 | 403 | 500,
  error: string,
): BillingAuthorizationResult {
  return { ok: false, status, error };
}

/**
 * Billing routes have no explicit organization selector. Allow billing only
 * when the verified user has exactly one active membership, then resolve that
 * membership again through the shared organization authorization utility.
 */
export async function requireBillingActor(): Promise<BillingAuthorizationResult> {
  const requestHeaders = await headers();

  let user;
  try {
    user = await requireVerifiedSessionUser(requestHeaders);
  } catch (error) {
    if (error instanceof FinanceAuthError && error.status === 401) {
      return denied(401, "Authentication required to manage organization billing.");
    }
    return denied(500, "Unable to verify billing authorization.");
  }

  let activeMemberships: Array<{
    organizationId: string;
    organization: { name: string };
  }>;
  try {
    activeMemberships = await getPrisma().membership.findMany({
      where: { userId: user.id, status: "ACTIVE" },
      select: {
        organizationId: true,
        organization: { select: { name: true } },
      },
      orderBy: [{ organization: { name: "asc" } }, { id: "asc" }],
    });
  } catch {
    return denied(500, "Unable to verify billing organization membership.");
  }

  if (activeMemberships.length === 0) {
    return denied(403, "Active organization membership is required for billing.");
  }
  if (activeMemberships.length > 1) {
    return denied(
      403,
      "Billing organization selection is required for users with multiple active memberships.",
    );
  }

  const organizationId = activeMemberships[0].organizationId;
  let actor;
  try {
    actor = await requireVerifiedOrgMember(requestHeaders, organizationId);
  } catch (error) {
    if (error instanceof FinanceAuthError) {
      return denied(error.status, error.message);
    }
    return denied(500, "Unable to verify billing organization membership.");
  }

  if (!actor.roleKeys.includes("OWNER")) {
    return denied(
      403,
      "Forbidden: Only an organization owner can manage organization billing.",
    );
  }

  return {
    ok: true,
    actor: {
      userId: actor.userId,
      email: actor.email,
      name: actor.name,
      role: "OWNER",
      organizationId: actor.organizationId,
    },
  };
}

/** Returns only the configured app origin; request Origin can only be rejected. */
export function getTrustedBillingOrigin(requestOrigin: string | null): string | null {
  const configuredBaseUrl = process.env.BETTER_AUTH_URL ??
    (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test"
      ? "http://localhost:3000"
      : null);
  if (!configuredBaseUrl) return null;

  let configuredUrl: URL;
  try {
    configuredUrl = new URL(configuredBaseUrl);
  } catch {
    return null;
  }

  if (configuredUrl.protocol !== "https:" && configuredUrl.protocol !== "http:") {
    return null;
  }

  if (!requestOrigin) return configuredUrl.origin;

  let suppliedOrigin: URL;
  try {
    suppliedOrigin = new URL(requestOrigin);
  } catch {
    return null;
  }

  return suppliedOrigin.origin === configuredUrl.origin
    ? configuredUrl.origin
    : null;
}
