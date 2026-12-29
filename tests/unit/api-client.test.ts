import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest } from "@/lib/api-client";

describe("apiRequest", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("unwraps a standard success envelope once", async () => {
    const domainData = { data: { id: "org-1" } };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, data: domainData }))),
    );
    await expect(apiRequest<typeof domainData>("/api/test")).resolves.toEqual(domainData);
  });

  it("preserves direct JSON responses", async () => {
    const response = { status: "ok", items: [1, 2] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(response))));
    await expect(apiRequest<typeof response>("/api/test")).resolves.toEqual(response);
  });

  it("preserves pagination details alongside unwrapped list data", async () => {
    const page = { items: [{ id: "item-1" }], page: 1, pageSize: 20, total: 1, totalPages: 1 };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true, data: page.items, meta: {
          page: page.page,
          pageSize: page.pageSize,
          total: page.total,
          totalPages: page.totalPages,
        } })),
      ),
    );
    await expect(apiRequest<typeof page>("/api/test")).resolves.toEqual(page);
  });

  it("does not unwrap a nested domain data property", async () => {
    const domainData = { ok: true, data: { id: "inner" } };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true, data: domainData })),
      ),
    );
    await expect(apiRequest<typeof domainData>("/api/test")).resolves.toEqual(domainData);
  });

  it("surfaces the message from a backend error envelope and preserves status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: false, error: { code: "FORBIDDEN", message: "Denied" } }), {
          status: 403,
        }),
      ),
    );
    await expect(apiRequest("/api/test")).rejects.toMatchObject({
      name: "ApiError",
      message: "Denied",
      status: 403,
    });
  });

  it("surfaces direct HTTP error messages and status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response('{"error":"Denied"}', { status: 403 })),
    );
    await expect(apiRequest("/api/test")).rejects.toMatchObject({ message: "Denied", status: 403 });
  });

  it("uses the HTTP status when an error response has no message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 503 })));
    await expect(apiRequest("/api/test")).rejects.toMatchObject({
      message: "Request failed (503)",
      status: 503,
    });
  });

  it("rejects malformed non-empty JSON with its HTTP status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not-json", { status: 502 })));
    await expect(apiRequest("/api/test")).rejects.toEqual(
      expect.objectContaining({
        name: "ApiError",
        status: 502,
        message: "The server returned an invalid JSON response (502).",
      }),
    );
  });

  it("handles empty successful responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(apiRequest<void>("/api/test")).resolves.toBeUndefined();
  });

  it("includes credentials by default", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    await apiRequest("/api/test");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: "include", method: "GET" });
  });

  it("passes query parameters, headers, and abort signals", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    await apiRequest("/api/test", {
      query: { page: 2, skip: null },
      headers: { "x-test": "yes" },
      signal: controller.signal,
    });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/test?page=2");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      headers: { "x-test": "yes" },
      signal: controller.signal,
    });
  });

  it("throws ApiError for unsuccessful HTTP responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 400 })));
    await expect(apiRequest("/api/test")).rejects.toBeInstanceOf(ApiError);
  });
});
