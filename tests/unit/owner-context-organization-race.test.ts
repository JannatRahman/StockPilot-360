import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OrganizationContext, type OrganizationContextValue } from "@/hooks/use-organization";
import { OwnerProvider, useOwner } from "@/components/dashboards/organization-owner/OwnerContext";
import type { OwnerMembershipView } from "@/types/owner-api";

const api = vi.hoisted(() => ({
  assignOwnerMembershipRoles: vi.fn(),
  createOwnerInvitation: vi.fn(),
  listAllOwnerInvitations: vi.fn(),
  listAllOwnerMemberships: vi.fn(),
  listOwnerRoles: vi.fn(),
  removeOwnerMembership: vi.fn(),
  revokeOwnerInvitation: vi.fn(),
  updateOwnerMembershipStatus: vi.fn(),
}));

vi.mock("@/lib/owner-members-api", () => api);

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function member(organizationId: string): OwnerMembershipView {
  return {
    id: `membership-${organizationId}`,
    organizationId,
    userId: `user-${organizationId}`,
    name: `${organizationId} member`,
    email: `${organizationId}@example.test`,
    image: null,
    roles: [{ id: `role-${organizationId}`, key: "viewer_auditor", name: "Viewer" }],
    status: "active",
    apiStatus: "ACTIVE",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

function organizationContext(organizationId: string): OrganizationContextValue {
  return {
    organizations: [],
    organizationId,
    organization: null,
    userEmail: null,
    setOrganizationId: vi.fn(),
    loading: false,
    error: null,
    status: "ready",
    refetch: vi.fn(),
  };
}

// OwnerProvider renders no host elements in this test; this minimal root
// supplies the event-listener surface ReactDOM needs without a DOM dependency.
function createTestContainer() {
  const documentLike = {
    nodeType: 9,
    documentElement: { namespaceURI: "http://www.w3.org/1999/xhtml" },
    activeElement: null,
    addEventListener() {},
    removeEventListener() {},
  };
  const defaultView = { document: documentLike, HTMLIFrameElement: class HTMLIFrameElement {} };
  Object.assign(documentLike, { defaultView });
  return {
    nodeType: 1,
    tagName: "DIV",
    namespaceURI: "http://www.w3.org/1999/xhtml",
    ownerDocument: documentLike,
    addEventListener() {},
    removeEventListener() {},
  } as unknown as Element;
}

describe("OwnerProvider organization request scope", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("does not reload or display organization A after its pending mutation completes under B", async () => {
    vi.stubGlobal("window", { performance: { now: () => Date.now() } });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const mutation = deferred<OwnerMembershipView>();
    api.listAllOwnerMemberships.mockImplementation(async (organizationId: string) => [member(organizationId)]);
    api.listAllOwnerInvitations.mockResolvedValue([]);
    api.listOwnerRoles.mockResolvedValue([]);
    api.updateOwnerMembershipStatus.mockReturnValue(mutation.promise);

    const ownerRef: { current: ReturnType<typeof useOwner> | null } = { current: null };
    function Probe() {
      ownerRef.current = useOwner();
      return null;
    }
    const root = createRoot(createTestContainer());
    const renderFor = (organizationId: string): ReactNode => createElement(
      OrganizationContext.Provider,
      { value: organizationContext(organizationId) },
      createElement(OwnerProvider, null, createElement(Probe)),
    );

    try {
      await act(async () => { root.render(renderFor("org-a")); });
      expect(ownerRef.current?.apiMembers.map((item) => item.organizationId)).toEqual(["org-a"]);

      let pendingMutation!: Promise<void>;
      act(() => { pendingMutation = ownerRef.current!.setApiMemberStatus("membership-org-a", "SUSPENDED"); });
      expect(api.updateOwnerMembershipStatus).toHaveBeenCalledWith("org-a", "membership-org-a", "SUSPENDED");

      await act(async () => { root.render(renderFor("org-b")); });
      expect(ownerRef.current?.apiMembers.map((item) => item.organizationId)).toEqual(["org-b"]);
      expect(api.listAllOwnerMemberships.mock.calls.filter(([id]) => id === "org-b")).toHaveLength(1);

      await act(async () => {
        mutation.resolve({ ...member("org-a"), apiStatus: "SUSPENDED", status: "inactive" });
        await pendingMutation;
      });

      expect(ownerRef.current?.apiMembers.map((item) => item.organizationId)).toEqual(["org-b"]);
      expect(api.listAllOwnerMemberships.mock.calls.filter(([id]) => id === "org-a")).toHaveLength(1);
      expect(api.listAllOwnerMemberships.mock.calls.filter(([id]) => id === "org-b")).toHaveLength(1);
    } finally {
      await act(async () => { root.unmount(); });
    }
  });

  it("preserves all existing role IDs when adding another role", async () => {
    vi.stubGlobal("window", { performance: { now: () => Date.now() } });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const existing = { ...member("org-a"), roles: [
      { id: "role-one", key: "viewer_auditor", name: "Viewer" },
      { id: "role-two", key: "sales_manager", name: "Sales" },
    ] };
    api.listAllOwnerMemberships.mockResolvedValue([existing]);
    api.listAllOwnerInvitations.mockResolvedValue([]);
    api.listOwnerRoles.mockResolvedValue([]);
    api.assignOwnerMembershipRoles.mockResolvedValue(existing);
    const latest: { current: ReturnType<typeof useOwner> | null } = { current: null };
    function Probe() { latest.current = useOwner(); return null; }
    const root = createRoot(createTestContainer());
    try {
      await act(async () => { root.render(createElement(OrganizationContext.Provider, { value: organizationContext("org-a") }, createElement(OwnerProvider, null, createElement(Probe)))); });
      await act(async () => { await latest.current!.addApiMemberRole(existing.id, "role-three"); });
      expect(api.assignOwnerMembershipRoles).toHaveBeenCalledWith("org-a", existing.id, ["role-one", "role-two", "role-three"]);
    } finally { await act(async () => { root.unmount(); }); }
  });
});
