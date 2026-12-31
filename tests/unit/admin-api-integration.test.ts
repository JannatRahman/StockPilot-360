import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OrganizationContext, type OrganizationContextValue } from "@/hooks/use-organization";
import { AdminProvider, useAdmin } from "@/components/dashboards/admin/AdminContext";
import type { OwnerMembershipView } from "@/types/owner-api";

const api = vi.hoisted(() => ({ assignOwnerMembershipRoles: vi.fn(), createOwnerInvitation: vi.fn(), listAllOwnerInvitations: vi.fn(), listAllOwnerMemberships: vi.fn(), listOwnerRoles: vi.fn(), removeOwnerMembership: vi.fn(), revokeOwnerInvitation: vi.fn(), updateOwnerMembershipStatus: vi.fn() }));
vi.mock("@/lib/owner-members-api", () => api);
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((res) => { resolve = res; }); return { promise, resolve }; }
function member(org: string): OwnerMembershipView { return { id: `member-${org}`, organizationId: org, userId: `user-${org}`, name: org, email: `${org}@example.test`, image: null, roles: [{ id: `role-${org}`, key: "viewer_auditor", name: "Viewer" }], status: "active", apiStatus: "ACTIVE", createdAt: "2026-01-01", updatedAt: "2026-01-01" }; }
function orgValue(id: string): OrganizationContextValue { return { organizations: [], organizationId: id, organization: null, userEmail: null, setOrganizationId: vi.fn(), loading: false, error: null, status: "ready", refetch: vi.fn() }; }
function container() { const doc = { nodeType: 9, documentElement: { namespaceURI: "http://www.w3.org/1999/xhtml" }, activeElement: null, addEventListener() {}, removeEventListener() {} }; Object.assign(doc, { defaultView: { document: doc, HTMLIFrameElement: class {} } }); return { nodeType: 1, tagName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", ownerDocument: doc, addEventListener() {}, removeEventListener() {} } as unknown as Element; }

describe("Admin API context integration", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
  it("keeps selected-organization data when a prior organization mutation finishes late", async () => {
    vi.stubGlobal("window", { performance: { now: () => Date.now() } });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const pending = deferred<OwnerMembershipView>();
    api.listAllOwnerMemberships.mockImplementation(async (id: string) => [member(id)]);
    api.listAllOwnerInvitations.mockResolvedValue([]);
    api.listOwnerRoles.mockResolvedValue([]);
    api.updateOwnerMembershipStatus.mockReturnValue(pending.promise);
    const latest: { value: ReturnType<typeof useAdmin> | null } = { value: null };
    function Probe() { latest.value = useAdmin(); return null; }
    const root = createRoot(container());
    const tree = (id: string): ReactNode => createElement(OrganizationContext.Provider, { value: orgValue(id) }, createElement(AdminProvider, null, createElement(Probe)));
    try {
      await act(async () => { root.render(tree("admin-a")); });
      let mutation!: Promise<void>;
      act(() => { mutation = latest.value!.setApiMemberStatus("member-admin-a", "SUSPENDED"); });
      expect(api.updateOwnerMembershipStatus).toHaveBeenCalledWith("admin-a", "member-admin-a", "SUSPENDED");
      await act(async () => { root.render(tree("admin-b")); });
      expect(latest.value?.apiMembers.map((item) => item.organizationId)).toEqual(["admin-b"]);
      pending.resolve(member("admin-a"));
      await act(async () => { await mutation; });
      expect(latest.value?.apiMembers.map((item) => item.organizationId)).toEqual(["admin-b"]);
      expect(api.listAllOwnerMemberships.mock.calls.filter(([id]) => id === "admin-a")).toHaveLength(1);
      expect(api.listAllOwnerMemberships.mock.calls.filter(([id]) => id === "admin-b")).toHaveLength(1);
    } finally { await act(async () => { root.unmount(); }); }
  });

  it("preserves existing role IDs when assigning another Admin role", async () => {
    vi.stubGlobal("window", { performance: { now: () => Date.now() } });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const existing = { ...member("admin-a"), roles: [
      { id: "role-one", key: "viewer_auditor", name: "Viewer" },
      { id: "role-two", key: "sales_manager", name: "Sales" },
    ] };
    api.listAllOwnerMemberships.mockResolvedValue([existing]);
    api.listAllOwnerInvitations.mockResolvedValue([]);
    api.listOwnerRoles.mockResolvedValue([]);
    api.assignOwnerMembershipRoles.mockResolvedValue(existing);
    const latest: { value: ReturnType<typeof useAdmin> | null } = { value: null };
    function Probe() { latest.value = useAdmin(); return null; }
    const root = createRoot(container());
    try {
      await act(async () => { root.render(createElement(OrganizationContext.Provider, { value: orgValue("admin-a") }, createElement(AdminProvider, null, createElement(Probe)))); });
      await act(async () => { await latest.value!.assignApiRole(existing.id, "role-three"); });
      expect(api.assignOwnerMembershipRoles).toHaveBeenCalledWith("admin-a", existing.id, ["role-one", "role-two", "role-three"]);
    } finally { await act(async () => { root.unmount(); }); }
  });
});
