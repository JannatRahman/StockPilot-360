export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, "method" | "headers" | "body"> {
  method?: string;
  headers?: HeadersInit;
  query?: Record<string, string | number | boolean | null | undefined>;
  body?: BodyInit | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorMessage(payload: unknown): string | undefined {
  if (!isRecord(payload)) return undefined;
  if (typeof payload.error === "string") return payload.error;
  if (isRecord(payload.error) && typeof payload.error.message === "string") {
    return payload.error.message;
  }
  return typeof payload.message === "string" ? payload.message : undefined;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { query, headers, method = "GET", ...init } = options;
  let url = path;
  if (query) {
    const parsed = new URL(path, typeof window === "undefined" ? "http://localhost" : window.location.origin);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) parsed.searchParams.set(key, String(value));
    }
    url = /^https?:\/\//i.test(path) ? parsed.toString() : `${parsed.pathname}${parsed.search}${parsed.hash}`;
  }

  const response = await fetch(url, {
    ...init,
    method,
    headers,
    credentials: init.credentials ?? "include",
  });
  const text = await response.text();
  let payload: unknown;
  if (text.trim()) {
    try {
      payload = JSON.parse(text);
    } catch {
      throw new ApiError(
        `The server returned an invalid JSON response (${response.status}).`,
        response.status,
      );
    }
  }

  if (!response.ok || (isRecord(payload) && payload.ok === false)) {
    throw new ApiError(errorMessage(payload) || `Request failed (${response.status})`, response.status);
  }

  // Only unwrap the explicit backend success envelope. Direct JSON responses,
  // including legacy `{ data: ... }` responses, remain unchanged.
  if (isRecord(payload) && payload.ok === true && Object.hasOwn(payload, "data")) {
    // Paginated backend routes put their list in `data` and page details in
    // `meta`; retain the established frontend `{ items, ...meta }` shape.
    if (Array.isArray(payload.data) && isRecord(payload.meta)) {
      return { items: payload.data, ...payload.meta } as T;
    }
    return payload.data as T;
  }

  return payload as T;
}
