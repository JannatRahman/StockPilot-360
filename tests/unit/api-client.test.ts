import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "@/lib/api-client";

describe("apiRequest", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns successful JSON", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('{"ok":true}', { status: 200 })));
    await expect(apiRequest<{ ok: boolean }>("/api/test")).resolves.toEqual({ ok: true });
  });

  it("surfaces server error messages and status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('{"error":"Denied"}', { status: 403 })));
    await expect(apiRequest("/api/test")).rejects.toMatchObject({ message: "Denied", status: 403 });
  });

  it("includes credentials by default", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    await apiRequest("/api/test");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: "include", method: "GET" });
  });

  it("passes explicit query parameters and headers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    await apiRequest("/api/test", { query: { page: 2, skip: null }, headers: { "x-test": "yes" } });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/test?page=2");
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ "x-test": "yes" });
  });

  it("forwards AbortSignal", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    await apiRequest("/api/test", { signal: controller.signal });
    expect(fetchMock.mock.calls[0][1].signal).toBe(controller.signal);
  });

  it("handles empty successful responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(apiRequest<void>("/api/test")).resolves.toBeUndefined();
  });
});
