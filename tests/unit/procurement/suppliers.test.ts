import assert from "node:assert/strict";
import test from "node:test";
import { assertPermissionRequirement } from "../../../src/server/middleware/authorize.ts";
import { DEFAULT_TENANT_ROLE_TEMPLATES } from "../../../src/server/modules/permissions/permissions.service.ts";
import { createSuppliersRouteHandlers } from "../../../src/server/modules/suppliers/suppliers.handlers.ts";
import {
  createSupplierWithTx,
  deleteSupplierWithTx,
  getSupplierWithRepo,
  listSuppliersWithRepo,
  setSupplierActiveWithTx,
  updateSupplierWithTx,
  type SupplierListRepository,
  type SupplierRecord,
  type SupplierTx,
} from "../../../src/server/modules/suppliers/suppliers.service.ts";
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from "../../../src/server/shared/errors/app-error.ts";
import type { TenantContext } from "../../../src/types/auth.ts";
import type { PermissionKey } from "../../../src/types/permission.ts";

interface SupplierTestState {
  seq: number;
  suppliers: Map<string, SupplierRecord>;
  purchaseOrders: Array<{ id: string; organizationId: string; supplierId: string }>;
  auditLogs: Array<{
    organizationId: string;
    actorUserId: string | null;
    action: string;
    entityId: string | null;
  }>;
}

function createState(): SupplierTestState {
  return {
    seq: 0,
    suppliers: new Map(),
    purchaseOrders: [],
    auditLogs: [],
  };
}

function createTx(state: SupplierTestState): SupplierTx {
  return {
    auditLog: {
      async create({ data }) {
        state.auditLogs.push({
          organizationId: data.organizationId,
          actorUserId: data.actorUserId,
          action: data.action,
          entityId: data.entityId ?? null,
        });
        return { id: `audit-${state.auditLogs.length}` };
      },
    },
    supplier: {
      async findFirst({ where }) {
        for (const s of state.suppliers.values()) {
          if (s.organizationId !== where.organizationId) continue;
          if (where.id !== undefined && s.id !== where.id) continue;
          if (where.code !== undefined && s.code !== where.code) continue;
          if (where.NOT?.id && s.id === where.NOT.id) continue;
          return s;
        }
        return null;
      },
      async create({ data }) {
        for (const s of state.suppliers.values()) {
          if (s.organizationId === data.organizationId && s.code === data.code) {
            throw { code: "P2002", meta: { target: ["organizationId", "code"] } };
          }
        }
        state.seq += 1;
        const now = new Date();
        const record: SupplierRecord = {
          id: `sup-${state.seq}`,
          organizationId: data.organizationId,
          code: data.code,
          name: data.name,
          email: data.email,
          phone: data.phone,
          address: data.address,
          isActive: data.isActive,
          createdAt: now,
          updatedAt: now,
        };
        state.suppliers.set(record.id, record);
        return record;
      },
      async update({ where, data }) {
        const current = state.suppliers.get(where.id);
        if (!current) {
          throw new Error("Not found");
        }
        const updated: SupplierRecord = {
          ...current,
          ...(data.code !== undefined ? { code: data.code } : {}),
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.email !== undefined ? { email: data.email } : {}),
          ...(data.phone !== undefined ? { phone: data.phone } : {}),
          ...(data.address !== undefined ? { address: data.address } : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
          updatedAt: new Date(),
        };
        state.suppliers.set(where.id, updated);
        return updated;
      },
      async delete({ where }) {
        state.suppliers.delete(where.id);
        return { id: where.id };
      },
    },
    purchaseOrder: {
      async count({ where }) {
        return state.purchaseOrders.filter(
          (po) =>
            po.organizationId === where.organizationId &&
            po.supplierId === where.supplierId,
        ).length;
      },
    },
  };
}

function createRepo(state: SupplierTestState): SupplierListRepository {
  function matches(s: SupplierRecord, where: Record<string, unknown>): boolean {
    if (where.organizationId && s.organizationId !== where.organizationId) {
      return false;
    }
    if (where.isActive !== undefined && s.isActive !== where.isActive) {
      return false;
    }
    if (Array.isArray(where.OR)) {
      const term = (
        where.OR[0] as { code?: { contains?: string } }
      )?.code?.contains?.toLowerCase();
      if (term) {
        const hit =
          s.code.toLowerCase().includes(term) ||
          s.name.toLowerCase().includes(term) ||
          (s.email ?? "").toLowerCase().includes(term);
        if (!hit) return false;
      }
    }
    return true;
  }

  return {
    async findMany(args) {
      return Array.from(state.suppliers.values())
        .filter((s) => matches(s, args.where))
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(args.skip, args.skip + args.take)
        .map((s) => ({
          ...s,
          _count: {
            purchaseOrders: state.purchaseOrders.filter(
              (po) =>
                po.organizationId === s.organizationId && po.supplierId === s.id,
            ).length,
          },
        }));
    },
    async count(args) {
      return Array.from(state.suppliers.values()).filter((s) =>
        matches(s, args.where),
      ).length;
    },
    async findFirst(args) {
      const s = state.suppliers.get(args.where.id);
      if (!s || s.organizationId !== args.where.organizationId) {
        return null;
      }
      return {
        ...s,
        _count: {
          purchaseOrders: state.purchaseOrders.filter(
            (po) =>
              po.organizationId === s.organizationId && po.supplierId === s.id,
          ).length,
        },
      };
    },
  };
}

function buildTenant(
  organizationId: string,
  roleKey: string,
  userId = "user-1",
): TenantContext {
  const template = DEFAULT_TENANT_ROLE_TEMPLATES.find((r) => r.key === roleKey);
  if (!template) {
    throw new Error(`Unknown role template: ${roleKey}`);
  }
  return {
    user: {
      id: userId,
      email: `${userId}@example.com`,
      name: "Test User",
      emailVerified: true,
      image: null,
    },
    session: {
      id: "sess-1",
      token: "token-1",
      expiresAt: new Date(Date.now() + 60_000),
      userId,
    },
    organization: {
      id: organizationId,
      name: "Org",
      slug: organizationId,
      status: "ACTIVE",
    },
    membership: {
      id: "mem-1",
      organizationId,
      userId,
      status: "ACTIVE",
    },
    roles: [{ id: template.key, key: template.key, name: template.name }],
    permissions: new Set(template.permissionKeys),
  };
}

test("supplier CRUD, activate/deactivate, and AuditLog work within an organization", async () => {
  const state = createState();
  const tx = createTx(state);
  const repo = createRepo(state);

  const created = await createSupplierWithTx(tx, "org-1", "user-1", {
    code: "SUP-001",
    name: "Acme Metals",
    email: "Orders@Acme.com",
    phone: "+1-555-0100",
    address: "100 Industrial Way",
  });

  assert.equal(created.code, "SUP-001");
  assert.equal(created.email, "orders@acme.com");
  assert.equal(created.isActive, true);
  assert.equal(state.auditLogs[0].action, "supplier.created");

  const fetched = await getSupplierWithRepo(repo, "org-1", created.id);
  assert.equal(fetched.id, created.id);

  const deactivated = await setSupplierActiveWithTx(
    tx,
    "org-1",
    "user-1",
    created.id,
    false,
  );
  assert.equal(deactivated.isActive, false);
  assert.equal(state.auditLogs[1].action, "supplier.updated");

  const reactivated = await updateSupplierWithTx(
    tx,
    "org-1",
    "user-1",
    created.id,
    { name: "Acme Metals Ltd", isActive: true },
  );
  assert.equal(reactivated.name, "Acme Metals Ltd");
  assert.equal(reactivated.isActive, true);

  await deleteSupplierWithTx(tx, "org-1", "user-1", created.id);
  assert.equal(state.suppliers.size, 0);
  assert.equal(state.auditLogs[3].action, "supplier.deleted");
});

test("duplicate supplier code is rejected within the same org but allowed across orgs", async () => {
  const state = createState();
  const tx = createTx(state);

  await createSupplierWithTx(tx, "org-1", "user-1", {
    code: "SUP-DUP",
    name: "Org 1 Supplier",
  });

  await assert.rejects(
    () =>
      createSupplierWithTx(tx, "org-1", "user-1", {
        code: "SUP-DUP",
        name: "Duplicate",
      }),
    ConflictError,
  );

  const crossOrg = await createSupplierWithTx(tx, "org-2", "user-2", {
    code: "SUP-DUP",
    name: "Org 2 Supplier",
  });
  assert.equal(crossOrg.organizationId, "org-2");
});

test("cross-tenant access and deleting a supplier referenced by PurchaseOrders are rejected", async () => {
  const state = createState();
  const tx = createTx(state);
  const repo = createRepo(state);

  const s1 = await createSupplierWithTx(tx, "org-1", "user-1", {
    code: "SUP-1",
    name: "Primary Supplier",
  });

  await assert.rejects(
    () => getSupplierWithRepo(repo, "org-2", s1.id),
    NotFoundError,
  );
  await assert.rejects(
    () => updateSupplierWithTx(tx, "org-2", "user-2", s1.id, { name: "Hacked" }),
    NotFoundError,
  );
  await assert.rejects(
    () => deleteSupplierWithTx(tx, "org-2", "user-2", s1.id),
    NotFoundError,
  );

  state.purchaseOrders.push({
    id: "po-1",
    organizationId: "org-1",
    supplierId: s1.id,
  });

  await assert.rejects(
    () => deleteSupplierWithTx(tx, "org-1", "user-1", s1.id),
    ConflictError,
  );
});

test("listSuppliers supports pagination, active filter, and search", async () => {
  const state = createState();
  const tx = createTx(state);
  const repo = createRepo(state);

  await createSupplierWithTx(tx, "org-1", "user-1", {
    code: "SUP-A",
    name: "Alpha Steel",
    isActive: true,
  });
  await createSupplierWithTx(tx, "org-1", "user-1", {
    code: "SUP-B",
    name: "Beta Plastics",
    isActive: false,
  });
  await createSupplierWithTx(tx, "org-1", "user-1", {
    code: "SUP-C",
    name: "Gamma Steel",
    isActive: true,
  });
  await createSupplierWithTx(tx, "org-2", "user-2", {
    code: "SUP-Z",
    name: "Other Org Steel",
    isActive: true,
  });

  const activeSteel = await listSuppliersWithRepo(repo, "org-1", {
    page: 1,
    pageSize: 1,
    skip: 0,
    take: 1,
    isActive: true,
    search: "steel",
  });

  assert.equal(activeSteel.meta.total, 2);
  assert.equal(activeSteel.meta.totalPages, 2);
  assert.equal(activeSteel.items.length, 1);
  assert.equal(activeSteel.items[0].code, "SUP-A");
});

test("supplier HTTP routes enforce permissions, auth, validation, and standardized responses", async () => {
  const state = createState();
  const tx = createTx(state);
  const repo = createRepo(state);

  let activeTenant: TenantContext | null = buildTenant(
    "org-1",
    "procurement_officer",
  );

  const handlers = createSuppliersRouteHandlers({
    authorize: async (permission: PermissionKey) => {
      if (!activeTenant) {
        throw new UnauthorizedError("Authentication required.");
      }
      assertPermissionRequirement(activeTenant, permission);
      return activeTenant;
    },
    listSuppliers: (tenant, query) =>
      listSuppliersWithRepo(repo, tenant.organization.id, query),
    getSupplier: (tenant, supplierId) =>
      getSupplierWithRepo(repo, tenant.organization.id, supplierId),
    createSupplier: (tenant, input) =>
      createSupplierWithTx(tx, tenant.organization.id, tenant.user.id, input),
    updateSupplier: (tenant, supplierId, input) =>
      updateSupplierWithTx(
        tx,
        tenant.organization.id,
        tenant.user.id,
        supplierId,
        input,
      ),
    deleteSupplier: (tenant, supplierId) =>
      deleteSupplierWithTx(
        tx,
        tenant.organization.id,
        tenant.user.id,
        supplierId,
      ),
  });

  // Create 201
  const createRes = await handlers.postSupplier(
    new Request("http://localhost/api/v1/suppliers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        code: "SUP-HTTP",
        name: "HTTP Supplier",
        email: "sales@httpsupplier.com",
      }),
    }),
  );
  assert.equal(createRes.status, 201);
  const createdBody = (await createRes.json()) as {
    ok: boolean;
    data: { id: string; code: string };
  };
  assert.equal(createdBody.ok, true);
  const supplierId = createdBody.data.id;

  // Invalid input -> 400
  const invalidRes = await handlers.postSupplier(
    new Request("http://localhost/api/v1/suppliers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        code: "BAD CODE!",
        name: "Bad",
        email: "not-an-email",
      }),
    }),
  );
  assert.equal(invalidRes.status, 400);

  // Empty PATCH -> 400
  const emptyPatchRes = await handlers.patchSupplier(
    new Request(`http://localhost/api/v1/suppliers/${supplierId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    }),
    { params: Promise.resolve({ supplierId }) },
  );
  assert.equal(emptyPatchRes.status, 400);

  // Viewer/Auditor can read (200) but cannot write (403)
  activeTenant = buildTenant("org-1", "viewer_auditor");
  const listRes = await handlers.getSuppliers(
    new Request("http://localhost/api/v1/suppliers"),
  );
  assert.equal(listRes.status, 200);

  const forbiddenPost = await handlers.postSupplier(
    new Request("http://localhost/api/v1/suppliers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: "SUP-X", name: "Blocked" }),
    }),
  );
  assert.equal(forbiddenPost.status, 403);

  // Unauthenticated -> 401
  activeTenant = null;
  const unauthRes = await handlers.getSupplierById(
    new Request(`http://localhost/api/v1/suppliers/${supplierId}`),
    { params: Promise.resolve({ supplierId }) },
  );
  assert.equal(unauthRes.status, 401);
});
