import type { AuthenticatedSession } from "../../types/auth.ts";
import { UnauthorizedError } from "../shared/errors/app-error.ts";

export interface RawAuthSessionResult {
  user?: {
    id?: unknown;
    email?: unknown;
    name?: unknown;
    emailVerified?: unknown;
    image?: unknown;
  } | null;
  session?: {
    id?: unknown;
    token?: unknown;
    expiresAt?: unknown;
    userId?: unknown;
  } | null;
}

export type SessionLookupFn = (
  requestHeaders: Headers,
) => Promise<RawAuthSessionResult | null | undefined>;

function toDateOrNull(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/**
 * Validates and normalizes a Better Auth session payload, preserving nullable User.name.
 */
export async function resolveSessionFromAuthApi(
  lookupSession: SessionLookupFn,
  requestHeaders: Headers,
  nowMs = Date.now(),
): Promise<AuthenticatedSession | null> {
  const raw = await lookupSession(requestHeaders);
  if (!raw || !raw.user || !raw.session) {
    return null;
  }

  const { user, session } = raw;
  if (
    typeof user.id !== "string" ||
    !user.id ||
    typeof user.email !== "string" ||
    !user.email ||
    typeof session.id !== "string" ||
    !session.id ||
    typeof session.token !== "string" ||
    !session.token ||
    typeof session.userId !== "string" ||
    session.userId !== user.id
  ) {
    return null;
  }

  const expiresAt = toDateOrNull(session.expiresAt);
  if (!expiresAt || expiresAt.getTime() <= nowMs) {
    return null;
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      name: typeof user.name === "string" ? user.name : null,
      emailVerified: Boolean(user.emailVerified),
      image: typeof user.image === "string" ? user.image : null,
    },
    session: {
      id: session.id,
      token: session.token,
      expiresAt,
      userId: session.userId,
    },
  };
}

export async function requireSessionFromLookup(
  lookupSession: SessionLookupFn,
  requestHeaders: Headers,
): Promise<AuthenticatedSession> {
  const resolved = await resolveSessionFromAuthApi(lookupSession, requestHeaders);
  if (!resolved) {
    throw new UnauthorizedError("Authentication is required.");
  }
  return resolved;
}
