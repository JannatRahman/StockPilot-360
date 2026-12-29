type LogLevel = "info" | "warn" | "error";

const REDACTED_KEYS = new Set([
  "password",
  "token",
  "accessToken",
  "refreshToken",
  "idToken",
  "secret",
  "authorization",
  "cookie",
  "databaseUrl",
  "DATABASE_URL",
  "STRIPE_SECRET_KEY",
  "GOOGLE_CLIENT_SECRET",
  "BETTER_AUTH_SECRET",
]);

function sanitizeLogValue(value: unknown, depth = 0): unknown {
  if (depth > 4) {
    return "[Truncated]";
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
    };
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeLogValue(item, depth + 1));
  }

  if (typeof value === "object" && value !== null) {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (REDACTED_KEYS.has(key) || /secret|password|token/i.test(key)) {
        out[key] = "[Redacted]";
      } else {
        out[key] = sanitizeLogValue(entry, depth + 1);
      }
    }
    return out;
  }

  return value;
}

function writeLog(
  level: LogLevel,
  message: string,
  meta?: Record<string, unknown>,
): void {
  const payload = {
    level,
    message,
    timestamp: new Date().toISOString(),
    ...(meta ? { meta: sanitizeLogValue(meta) } : {}),
  };

  if (level === "error") {
    console.error(JSON.stringify(payload));
  } else if (level === "warn") {
    console.warn(JSON.stringify(payload));
  } else {
    console.info(JSON.stringify(payload));
  }
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>): void {
    writeLog("info", message, meta);
  },
  warn(message: string, meta?: Record<string, unknown>): void {
    writeLog("warn", message, meta);
  },
  error(message: string, meta?: Record<string, unknown>): void {
    writeLog("error", message, meta);
  },
};
