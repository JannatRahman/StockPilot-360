import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OrganizationContext, type OrganizationContextValue } from "@/hooks/use-organization";
import { useAdminReadQuery } from "@/hooks/use-admin-read-query";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((done) => { resolve = done; }); return { promise, resolve }; }
function orgValue(id: string | null): OrganizationContextValue { return { organizations: [], organizationId: id, organization: null, userEmail: null, setOrganizationId: vi.fn(), loading: false, error: null, status: id ? "ready" : "empty", refetch: vi.fn() }; }
function container() { const doc = { nodeType: 9, documentElement: { namespaceURI: "http://www.w3.org/1999/xhtml" }, activeElement: null, addEventListener() {}, removeEventListener() {} }; Object.assign(doc, { defaultView: { document: doc, HTMLIFrameElement: class {} } }); return { nodeType: 1, tagName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", ownerDocument: doc, addEventListener() {}, removeEventListener() {} } as unknown as Element; }

describe("Admin read query organization scope", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

  it("hides old data and ignores an old organization response after switching", async () => {
    vi.stubGlobal("window", { performance: { now: () => Date.now() } });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const pendingA = deferred<string>();
    const loader = vi.fn((id: string) => id === "org-a" ? pendingA.promise : Promise.resolve("data-b"));
    const latest: { value: ReturnType<typeof useAdminReadQuery<string>> | null } = { value: null };
    function Probe() { latest.value = useAdminReadQuery("integration", loader); return null; }
    const root = createRoot(container());
    const tree = (id: string): ReactNode => createElement(OrganizationContext.Provider, { value: orgValue(id) }, createElement(Probe));
    try {
      await act(async () => { root.render(tree("org-a")); });
      expect(latest.value?.loading).toBe(true);
      await act(async () => { root.render(tree("org-b")); });
      expect(latest.value?.data).toBe("data-b");
      pendingA.resolve("data-a");
      await act(async () => { await pendingA.promise; await Promise.resolve(); });
      expect(latest.value?.data).toBe("data-b");
      expect(loader.mock.calls.map(([id]) => id)).toEqual(["org-a", "org-b"]);
    } finally { await act(async () => { root.unmount(); }); }
  });

  it("exposes API failures without substituting fallback data", async () => {
    vi.stubGlobal("window", { performance: { now: () => Date.now() } });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const loader = vi.fn(async () => { throw new Error("Permission denied"); });
    const latest: { value: ReturnType<typeof useAdminReadQuery<string>> | null } = { value: null };
    function Probe() { latest.value = useAdminReadQuery("denied", loader); return null; }
    const root = createRoot(container());
    try {
      await act(async () => { root.render(createElement(OrganizationContext.Provider, { value: orgValue("org-a") }, createElement(Probe))); await Promise.resolve(); });
      expect(latest.value?.loading).toBe(false);
      expect(latest.value?.data).toBeNull();
      expect(latest.value?.error).toBe("Permission denied");
    } finally { await act(async () => { root.unmount(); }); }
  });

  it("keeps C visible when A and B reads finish out of order", async () => {
    vi.stubGlobal("window", { performance: { now: () => Date.now() } });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const pending = new Map(["org-a", "org-b"].map((id) => [id, deferred<string>()]));
    const loader = vi.fn((id: string) => id === "org-c" ? Promise.resolve("data-c") : pending.get(id)!.promise);
    const latest: { value: ReturnType<typeof useAdminReadQuery<string>> | null } = { value: null };
    function Probe() { latest.value = useAdminReadQuery("rapid-switch", loader); return null; }
    const root = createRoot(container());
    const tree = (id: string | null): ReactNode => createElement(OrganizationContext.Provider, { value: orgValue(id) }, createElement(Probe));
    try {
      await act(async () => { root.render(tree("org-a")); });
      await act(async () => { root.render(tree("org-b")); });
      await act(async () => { root.render(tree("org-c")); });
      expect(latest.value?.data).toBe("data-c");
      pending.get("org-b")!.resolve("data-b");
      pending.get("org-a")!.resolve("data-a");
      await act(async () => { await Promise.all([...pending.values()].map((item) => item.promise)); });
      expect(latest.value?.data).toBe("data-c");
    } finally { await act(async () => { root.unmount(); }); }
  });

  it("reports not loading without an organization and ignores a pending read after it is cleared", async () => {
    vi.stubGlobal("window", { performance: { now: () => Date.now() } });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const pending = deferred<string>();
    const loader = vi.fn(() => pending.promise);
    const latest: { value: ReturnType<typeof useAdminReadQuery<string>> | null } = { value: null };
    function Probe() { latest.value = useAdminReadQuery("no-org", loader); return null; }
    const root = createRoot(container());
    const tree = (id: string | null): ReactNode => createElement(OrganizationContext.Provider, { value: orgValue(id) }, createElement(Probe));
    try {
      await act(async () => { root.render(tree(null)); });
      expect(latest.value?.loading).toBe(false);
      expect(loader).not.toHaveBeenCalled();
      await act(async () => { root.render(tree("org-a")); });
      await act(async () => { root.render(tree(null)); });
      pending.resolve("late-a");
      await act(async () => { await pending.promise; });
      expect(latest.value?.data).toBeNull();
      expect(latest.value?.loading).toBe(false);
    } finally { await act(async () => { root.unmount(); }); }
  });

  it("does not publish a pending response after the query unmounts", async () => {
    vi.stubGlobal("window", { performance: { now: () => Date.now() } });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const pending = deferred<string>();
    const loader = vi.fn(() => pending.promise);
    const latest: { value: ReturnType<typeof useAdminReadQuery<string>> | null } = { value: null };
    function Probe() { latest.value = useAdminReadQuery("unmount", loader); return null; }
    const root = createRoot(container());
    try {
      await act(async () => { root.render(createElement(OrganizationContext.Provider, { value: orgValue("org-a") }, createElement(Probe))); });
      await act(async () => { root.unmount(); });
      pending.resolve("late");
      await pending.promise;
      expect(loader).toHaveBeenCalledWith("org-a");
    } finally { vi.unstubAllGlobals(); }
  });
});
