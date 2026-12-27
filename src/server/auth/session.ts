import "server-only";

import { headers } from "next/headers";
import { auth } from "../../lib/auth.ts";
import type { AuthenticatedSession } from "../../types/auth.ts";
import {
  requireSessionFromLookup,
  resolveSessionFromAuthApi,
} from "./session-helpers.ts";

async function resolveHeaders(input?: Request | Headers): Promise<Headers> {
  if (!input) {
    return await headers();
  }
  return input instanceof Headers ? input : input.headers;
}

/**
 * Retrieves the current Better Auth session on the server, or null if unauthenticated.
 */
export async function getServerSession(
  input?: Request | Headers,
): Promise<AuthenticatedSession | null> {
  const requestHeaders = await resolveHeaders(input);
  return resolveSessionFromAuthApi(
    (hdrs) => auth.api.getSession({ headers: hdrs }),
    requestHeaders,
  );
}

/**
 * Requires a valid authenticated Better Auth session or throws UnauthorizedError (401).
 */
export async function requireServerSession(
  input?: Request | Headers,
): Promise<AuthenticatedSession> {
  const requestHeaders = await resolveHeaders(input);
  return requireSessionFromLookup(
    (hdrs) => auth.api.getSession({ headers: hdrs }),
    requestHeaders,
  );
}
