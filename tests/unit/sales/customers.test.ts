import assert from "node:assert/strict";
import test from "node:test";
import { assertPermissionRequirement } from "../../../src/server/middleware/authorize.ts";
import { DEFAULT_TENANT_ROLE_TEMPLATES } from "../../../src/server/modules/permissions/permissions.service.ts";
import { createCustomersRouteHandlers } from "../../../src/server/modules/customers/customers.handlers.ts";
import {
  createCustomerWithTx,
  deleteCustomerWithTx,
  getCustomerWithRepo,
  listCustomersWithRepo,
  updateCustomerWithTx,
  type CustomerListRepository,
  type CustomerRecord,
  type CustomerTx,
} from "../../../src/server/modules/customers/customers.service.ts";
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from "../../../src/server/shared/errors/app-error.ts";
import type { TenantContext } from "../../../src/types/auth.ts";
import type { PermissionKey } from "../../../src/types/permission.ts";

interface CustomerTestState {
  seq: number;
  customers: Map<string, CustomerRecord>;
  orders: Array<{ organizationId: string; customerId: string }>;
  audits: Array<{ organizationId: string; action: string; entityId: string }>;
}

function createState(): CustomerTestState {
  return { seq: 0, customers: new Map(), orders: [], audits: [] };
}

function createTx(state: CustomerTestState): CustomerTx {
  return {
    auditLog: {
      async create({ data }) {
        state.audits.push({
          organizationId: data.organizationId,
          action: data.action,
          entityId: data.entityId,
        });
        return { id: `audit-${state.audits.length}` };
      },
    },
    customer: {
      async findFirst({ where }) {
        for (const customer of state.customers.values()) {
          if (customer.organizationId !== where.organizationId) continue;
          if (where.id !== undefined && customer.id !== where.id) continue;
          return customer;
        }
        return null;
      },
      async create({ data }) {
        state.seq += 1;
        const now = new Date();
        const customer: CustomerRecord = {
          id: `cus-${state.seq}`,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        state.customers.set(customer.id, customer);
        return customer;
      },
      async update({ where, data }) {
        const current = state.customers.get(where.id);
        if (!current) throw new Error("Customer not found in fake transaction.");
        const updated = { ...current, ...data, updatedAt: new Date() };
        state.customers.set(updated.id, updated);
        return updated;
      },
      async delete({ where }) {
        state.customers.delete(where.id);
        return { id: where.id };
      },
    },
    salesOrder: {
      async count({ where }) {
        return state.orders.filter(
          (order) =>
            order.organizationId === where.organizationId &&
            order.customerId === where.customerId,
        ).length;
      },
    },
  };
}

function createRepo(state: CustomerTestState): CustomerListRepository {
  function matches(customer: CustomerRecord, where: Record<string, unknown>): boolean {
    if (where.organizationId && customer.organizationId !== where.organizationId) return false;
    if (where.isActive !== undefined && customer.isActive !== where.isActive) return false;
    if (Array.isArray(where.OR)) {
      const term = String(
        (where.OR[0] as { name?: { contains?: string } }).name?.contains ?? "",
      ).toLowerCase();
      const hit = [customer.name, customer.email ?? "", customer.phone ?? ""].some(
        (value) => value.toLowerCase().includes(term),
      );
      if (!hit) return false;
    }
    return true;
  }

  function withCount(customer: CustomerRecord): CustomerRecord {
    return {
      ...customer,
      _count: {
        salesOrders: state.orders.filter(
          (order) =>
            order.organizationId === customer.organizationId &&
            order.customerId === customer.id,
        ).length,
      },
    };
  }

  return {
    async findMany(args) {
      return [...state.customers.values()]
        .filter((customer) => matches(customer, args.where))
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(args.skip, args.skip + args.take)
        .map(withCount);
    },
    async count({ where }) {
      return [...state.customers.values()].filter((customer) => matches(customer, where)).length;
    },
    async findFirst({ where }) {
      const customer = state.customers.get(where.id);
      if (!customer || customer.organizationId !== where.organizationId) return null;
      return withCount(customer);
    },
  };
}

function buildTenant(organizationId: string, roleKey: string): TenantContext {
  const template = DEFAULT_TENANT_ROLE_TEMPLATES.find((role) => role.key === roleKey);
  if (!template) throw new Error(`Unknown role template: ${roleKey}`);
  return {
    user: {
      id: "user-1",
      email: "user@example.com",
      name: "Test User",
      emailVerified: true,
      image: null,
    },
    session: {
      id: "session-1",
      token: "token-1",
      expiresAt: new Date(Date.now() + 60_000),
      userId: "user-1",
    },
    organization: { id: organizationId, name: organizationId, slug: organizationId, status: "ACTIVE" },
    membership: { id: "membership-1", organizationId, userId: "user-1", status: "ACTIVE" },
    roles: [{ id: roleKey, key: roleKey, name: template.name }],
    permissions: new Set(template.permissionKeys),
  };
}

test("customer create, get, update, and delete are audited and normalize contact fields", async () => {
  const state = createState();
  const tx = createTx(state);
  const repo = createRepo(state);
  const customer = await createCustomerWithTx(tx, "org-a", "user-1", {
    name: "  Acme Retail  ",
    email: "Sales@Acme.example",
    phone: "  +1-555-0100  ",
  });
  assert.equal(customer.name, "Acme Retail");
  assert.equal(customer.email, "sales@acme.example");
  assert.equal(customer.phone, "+1-555-0100");
  assert.equal(state.audits[0].action, "customer.created");

  assert.equal((await getCustomerWithRepo(repo, "org-a", customer.id)).id, customer.id);
  const updated = await updateCustomerWithTx(tx, "org-a", "user-1", customer.id, {
    address: "  10 Main St  ",
    isActive: false,
  });
  assert.equal(updated.address, "10 Main St");
  assert.equal(updated.isActive, false);
  assert.equal(state.audits[1].action, "customer.updated");

  await deleteCustomerWithTx(tx, "org-a", "user-1", customer.id);
  assert.equal(state.customers.has(customer.id), false);
  assert.equal(state.audits[2].action, "customer.deleted");
});

test("customer access is organization-scoped for details, updates, deletes, and lists", async () => {
  const state = createState();
  const tx = createTx(state);
  const repo = createRepo(state);
  const customer = await createCustomerWithTx(tx, "org-a", "user-1", { name: "Private" });

  await assert.rejects(() => getCustomerWithRepo(repo, "org-b", customer.id), NotFoundError);
  await assert.rejects(
    () => updateCustomerWithTx(tx, "org-b", "user-2", customer.id, { name: "Changed" }),
    NotFoundError,
  );
  await assert.rejects(
    () => deleteCustomerWithTx(tx, "org-b", "user-2", customer.id),
    NotFoundError,
  );
  const list = await listCustomersWithRepo(repo, "org-b", {
    page: 1,
    pageSize: 20,
    skip: 0,
    take: 20,
  });
  assert.equal(list.meta.total, 0);
});

test("customer deletion is blocked when sales orders reference it", async () => {
  const state = createState();
  const tx = createTx(state);
  const customer = await createCustomerWithTx(tx, "org-a", "user-1", { name: "Referenced" });
  state.orders.push({ organizationId: "org-a", customerId: customer.id });

  await assert.rejects(
    () => deleteCustomerWithTx(tx, "org-a", "user-1", customer.id),
    ConflictError,
  );
  assert.equal(state.customers.has(customer.id), true);
  assert.equal(state.audits.some((audit) => audit.action === "customer.deleted"), false);
});

test("customer listing supports search, active filter, and pagination", async () => {
  const state = createState();
  const tx = createTx(state);
  const repo = createRepo(state);
  await createCustomerWithTx(tx, "org-a", "user-1", { name: "Alpha Shop", isActive: true });
  await createCustomerWithTx(tx, "org-a", "user-1", { name: "Beta Market", isActive: false });
  await createCustomerWithTx(tx, "org-a", "user-1", { name: "Gamma Shop", isActive: true });
  await createCustomerWithTx(tx, "org-b", "user-2", { name: "Other Shop", isActive: true });

  const result = await listCustomersWithRepo(repo, "org-a", {
    page: 1,
    pageSize: 1,
    skip: 0,
    take: 1,
    search: "shop",
    isActive: true,
  });
  assert.equal(result.meta.total, 2);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].name, "Alpha Shop");
});

test("customer routes validate input, enforce sales permissions, and use standard responses", async () => {
  const state = createState();
  const tx = createTx(state);
  const repo = createRepo(state);
  let activeTenant: TenantContext | null = buildTenant("org-a", "sales_manager");
  const handlers = createCustomersRouteHandlers({
    authorize: async (permission: PermissionKey) => {
      if (!activeTenant) throw new UnauthorizedError("Authentication required.");
      assertPermissionRequirement(activeTenant, permission);
      return activeTenant;
    },
    listCustomers: (tenant, query) => listCustomersWithRepo(repo, tenant.organization.id, query),
    getCustomer: (tenant, customerId) => getCustomerWithRepo(repo, tenant.organization.id, customerId),
    createCustomer: (tenant, input) => createCustomerWithTx(tx, tenant.organization.id, tenant.user.id, input),
    updateCustomer: (tenant, customerId, input) =>
      updateCustomerWithTx(tx, tenant.organization.id, tenant.user.id, customerId, input),
    deleteCustomer: (tenant, customerId) =>
      deleteCustomerWithTx(tx, tenant.organization.id, tenant.user.id, customerId),
  });

  const createdResponse = await handlers.postCustomer(
    new Request("http://localhost/api/v1/customers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Route Customer" }),
    }),
  );
  assert.equal(createdResponse.status, 201);
  const createdBody = (await createdResponse.json()) as { ok: boolean; data: CustomerRecord };
  assert.equal(createdBody.ok, true);

  const invalidResponse = await handlers.postCustomer(
    new Request("http://localhost/api/v1/customers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Invalid", email: "not-an-email" }),
    }),
  );
  assert.equal(invalidResponse.status, 400);

  activeTenant = buildTenant("org-a", "viewer_auditor");
  assert.equal((await handlers.getCustomers(new Request("http://localhost/api/v1/customers"))).status, 200);
  const forbiddenResponse = await handlers.postCustomer(
    new Request("http://localhost/api/v1/customers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Forbidden" }),
    }),
  );
  assert.equal(forbiddenResponse.status, 403);

  activeTenant = null;
  const unauthorizedResponse = await handlers.getCustomers(
    new Request("http://localhost/api/v1/customers"),
  );
  assert.equal(unauthorizedResponse.status, 401);
});
