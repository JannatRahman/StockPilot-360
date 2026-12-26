import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  assertStoredAuthUserName,
  normalizeAuthUserName,
  resolveGoogleDisplayName,
} from "../src/lib/auth-user-name.ts";
import { guardPrismaAdapterFactory } from "../src/lib/auth-prisma-adapter.ts";

function createMockAdapter({ userResult = null, sessionResult = null, onCreate } = {}) {
  return {
    id: "mock-prisma",
    async create({ model, data }) {
      onCreate?.(model, data);
      return model === "user" ? { id: "user-1", ...data } : data;
    },
    async findOne({ model }) {
      if (model === "user") return userResult;
      if (model === "session") return sessionResult;
      return null;
    },
    async findMany({ model }) {
      return model === "user" && userResult ? [userResult] : [];
    },
    async count() {
      return 0;
    },
    async update({ model, update }) {
      return model === "user" ? { id: "user-1", ...update } : update;
    },
    async updateMany() {
      return 1;
    },
    async delete() {},
    async deleteMany() {
      return 0;
    },
    async consumeOne({ model }) {
      return model === "user" ? userResult : null;
    },
    async incrementOne({ model }) {
      return model === "user" ? userResult : null;
    },
    async transaction(callback) {
      return callback(this);
    },
  };
}

function createGuardedAdapter(options) {
  const base = createMockAdapter(options);
  return guardPrismaAdapterFactory(() => base)({});
}

test("email signup policy trims a valid name", () => {
  assert.equal(normalizeAuthUserName("  Ada Lovelace  "), "Ada Lovelace");
});

test("valid email signup data passes the adapter boundary with a trimmed name", async () => {
  let createCalls = 0;
  const adapter = createGuardedAdapter({
    onCreate: () => {
      createCalls += 1;
    },
  });
  const user = await adapter.create({
    model: "user",
    data: { name: normalizeAuthUserName("  Ada Lovelace  "), email: "ada@example.test" },
  });

  assert.equal(createCalls, 1);
  assert.equal(user.name, "Ada Lovelace");
});

test("email signup policy rejects a missing name", () => {
  assert.throws(() => normalizeAuthUserName(undefined));
});

test("email signup policy rejects an empty name", () => {
  assert.throws(() => normalizeAuthUserName(""));
});

test("email signup policy rejects a whitespace-only name", () => {
  assert.throws(() => normalizeAuthUserName(" \t  "));
});

test("missing, empty, and whitespace-only names never reach Prisma create", async () => {
  let createCalls = 0;
  const adapter = createGuardedAdapter({
    onCreate: () => {
      createCalls += 1;
    },
  });

  for (const name of [undefined, "", " \t "]) {
    await assert.rejects(
      adapter.create({ model: "user", data: { name, email: "ada@example.test" } }),
    );
  }

  assert.equal(createCalls, 0);
});

test("Google profile mapping keeps a valid provider name", () => {
  assert.equal(resolveGoogleDisplayName({ name: "  Grace Hopper " }), "Grace Hopper");
});

test("Google profile mapping uses a deterministic fallback when name is missing", () => {
  assert.equal(resolveGoogleDisplayName({}), "Google user");
  assert.equal(resolveGoogleDisplayName({ name: "   " }), "Google user");
});

test("adapter rejects Prisma User records with a null name", async () => {
  const adapter = createGuardedAdapter({
    userResult: { id: "user-1", name: null, email: "user@example.test" },
  });

  await assert.rejects(adapter.findOne({ model: "user", where: [] }));
});

test("adapter rejects Prisma User records with a blank name", async () => {
  const adapter = createGuardedAdapter({
    userResult: { id: "user-1", name: "   ", email: "user@example.test" },
  });

  await assert.rejects(adapter.findMany({ model: "user" }));
});

test("adapter permits a valid user lookup", async () => {
  const user = { id: "user-1", name: "Ada Lovelace", email: "user@example.test" };
  const adapter = createGuardedAdapter({ userResult: user });

  assert.deepEqual(await adapter.findOne({ model: "user", where: [] }), user);
});

test("adapter guards user data included in a session lookup", async () => {
  const user = { id: "user-1", name: "Ada Lovelace", email: "user@example.test" };
  const session = { id: "session-1", userId: "user-1", user };
  const adapter = createGuardedAdapter({ sessionResult: session });

  assert.deepEqual(await adapter.findOne({ model: "session", where: [] }), session);
});

test("adapter rejects a null name nested in a session lookup", async () => {
  const adapter = createGuardedAdapter({
    sessionResult: {
      id: "session-1",
      user: { id: "user-1", name: null, email: "user@example.test" },
    },
  });

  await assert.rejects(adapter.findOne({ model: "session", where: [] }));
});

test("adapter rejects invalid users returned from transactional lookups", async () => {
  const adapter = createGuardedAdapter({
    userResult: { id: "user-1", name: null, email: "user@example.test" },
  });

  await assert.rejects(
    adapter.transaction((transaction) =>
      transaction.findOne({ model: "user", where: [] }),
    ),
  );
});

test("tenant membership and role relations remain present in the Prisma schema", () => {
  const schema = readFileSync(new URL("../prisma/schema.prisma", import.meta.url), "utf8");
  assert.match(schema, /name\s+String\?/);
  assert.match(schema, /model Membership\s*\{[\s\S]*?roles\s+MembershipRole\[\]/);
  assert.match(schema, /model MembershipRole\s*\{[\s\S]*?roleId\s+String[\s\S]*?@@id\(\[membershipId, roleId\]\)/);
  assert.match(schema, /model Role\s*\{[\s\S]*?organizationId\s+String/);
});

test("stored name guard rejects whitespace instead of replacing it", () => {
  assert.throws(() => assertStoredAuthUserName(null));
  assert.throws(() => assertStoredAuthUserName("   "));
  assert.throws(() => assertStoredAuthUserName(" Ada "));
});
