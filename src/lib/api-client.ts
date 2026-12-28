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
      payload = undefined;
    }
  }

  if (!response.ok) {
    const serverMessage = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
      ? payload.error
      : undefined;
    throw new ApiError(serverMessage || `Request failed (${response.status})`, response.status);
  }
  return payload as T;
}
