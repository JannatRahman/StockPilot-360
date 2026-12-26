import type { AuthenticatedSession } from "../../types/auth.ts";
import { UnauthorizedError } from "../shared/errors/app-error.ts";

export type SessionProvider = (
  headers?: Headers,
) => Promise<AuthenticatedSession | null>;

function toHeaders(input?: Request | Headers): Headers | undefined {
  if (!input) {
    return undefined;
  }
  return input instanceof Headers ? input : input.headers;
}

export function createAuthenticator(getSession: SessionProvider) {
  return async function authenticate(
    input?: Request | Headers,
  ): Promise<AuthenticatedSession> {
    const session = await getSession(toHeaders(input));
    if (!session) {
      throw new UnauthorizedError("Authentication is required.");
    }
    return session;
  };
}

/**
 * Verifies that the incoming request has an active Better Auth session.
 */
export async function authenticateRequest(
  input?: Request | Headers,
): Promise<AuthenticatedSession> {
  const { requireServerSession } = await import("../auth/session.ts");
  return requireServerSession(input);
}
