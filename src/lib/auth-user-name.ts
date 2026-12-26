export class AuthUserNameError extends Error {
  constructor(message = "Authentication user data could not be verified.") {
    super(message);
    this.name = "AuthUserNameError";
  }
}

export function normalizeAuthUserName(value: unknown): string {
  if (typeof value !== "string") {
    throw new AuthUserNameError("A non-empty name is required.");
  }

  const normalized = value.trim();
  if (!normalized) {
    throw new AuthUserNameError("A non-empty name is required.");
  }

  return normalized;
}

export function assertStoredAuthUserName(value: unknown): asserts value is string {
  if (typeof value !== "string" || !value.trim() || value !== value.trim()) {
    throw new AuthUserNameError();
  }
}

export function resolveGoogleDisplayName(profile: {
  name?: unknown;
  given_name?: unknown;
  family_name?: unknown;
}): string {
  for (const candidate of [
    profile.name,
    [profile.given_name, profile.family_name]
      .filter((part): part is string => typeof part === "string")
      .join(" "),
  ]) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }

  return "Google user";
}
