import assert from "node:assert/strict";
import test from "node:test";
import { AuthUserNameError } from "../../../src/lib/auth-user-name.ts";
import { PERMISSIONS } from "../../../src/lib/permissions.ts";
import {
  assertAllPermissions,
  assertAnyPermission,
  assertPermission,
  createAuthorizer,
  extractPermissionsFromMembership,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
} from "../../../src/server/middleware/authorize.ts";
import {
  parseJsonBody,
  v,
  validateSearchParams,
} from "../../../src/server/middleware/validate-request.ts";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from "../../../src/server/shared/errors/app-error.ts";
import {
  apiSuccess,
  mapErrorToAppError,
  withErrorHandler,
} from "../../../src/server/shared/errors/error-handler.ts";
import {
  runInTransactionWithRunner,
  type TransactionClient,
} from "../../../src/server/shared/transactions/index.ts";
import {
  buildPaginationMeta,
  createPaginatedResult,
  parsePaginationParams,
} from "../../../src/server/shared/utils/pagination.ts";
import type { TenantContext } from "../../../src/types/auth.ts";

function makeContext(permissions: string[]): TenantContext {
  return {
    user: {
      id: "user-1",
      email: "user@example.com",
      name: "Ada Lovelace",
      emailVerified: true,
      image: null,
    },
    session: {
      id: "sess-1",
      token: "tok-1",
      expiresAt: new Date(Date.now() + 60_000),
      userId: "user-1",
    },
    organization: {
      id: "org-1",
      name: "Acme Corp",
      slug: "acme-corp",
      status: "ACTIVE",
    },
    membership: {
      id: "mem-1",
      organizationId: "org-1",
      userId: "user-1",
      status: "ACTIVE",
    },
    roles: [{ id: "role-1", key: "manager", name: "Manager" }],
    permissions: new Set(permissions),
  };
}

test("extractPermissionsFromMembership flattens and deduplicates role permissions", () => {
  const perms = extractPermissionsFromMembership({
    roles: [
      {
        role: {
          id: "r1",
          key: "a",
          name: "A",
          permissions: [
            { permission: { key: PERMISSIONS.PRODUCT_READ } },
            { permission: { key: PERMISSIONS.INVENTORY_READ } },
          ],
        },
      },
      {
        role: {
          id: "r2",
          key: "b",
          name: "B",
          permissions: [
            { permission: { key: PERMISSIONS.PRODUCT_READ } },
            { permission: { key: PERMISSIONS.PRODUCT_WRITE } },
          ],
        },
      },
    ],
  });

  assert.deepEqual([...perms].sort(), [
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.PRODUCT_READ,
    PERMISSIONS.PRODUCT_WRITE,
  ]);
});

test("permission helpers enforce single, allOf, and anyOf requirements", async () => {
  const ctx = makeContext([PERMISSIONS.PRODUCT_READ, PERMISSIONS.INVENTORY_READ]);

  assert.equal(hasPermission(ctx, PERMISSIONS.PRODUCT_READ), true);
  assert.equal(hasPermission(ctx, PERMISSIONS.PRODUCT_WRITE), false);
  assert.equal(
    hasAllPermissions(ctx, [PERMISSIONS.PRODUCT_READ, PERMISSIONS.INVENTORY_READ]),
    true,
  );
  assert.equal(
    hasAnyPermission(ctx, [PERMISSIONS.PRODUCT_WRITE, PERMISSIONS.INVENTORY_READ]),
    true,
  );

  assert.doesNotThrow(() => assertPermission(ctx, PERMISSIONS.PRODUCT_READ));
  assert.throws(
    () => assertAllPermissions(ctx, [PERMISSIONS.PRODUCT_READ, PERMISSIONS.BILLING_MANAGE]),
    (error: unknown) => error instanceof ForbiddenError && error.statusCode === 403,
  );
  assert.throws(
    () => assertAnyPermission(ctx, [PERMISSIONS.BILLING_MANAGE, PERMISSIONS.ROLE_MANAGE]),
    (error: unknown) => error instanceof ForbiddenError && error.statusCode === 403,
  );

  const authorize = createAuthorizer(async () => ctx);
  const authorized = await authorize({ allOf: [PERMISSIONS.PRODUCT_READ] });
  assert.equal(authorized.organization.id, "org-1");

  await assert.rejects(
    authorize({ anyOf: [PERMISSIONS.BILLING_MANAGE] }),
    (error: unknown) => error instanceof ForbiddenError && error.statusCode === 403,
  );
});

test("mapErrorToAppError normalizes Prisma, validation, and unknown errors safely", () => {
  const p2002 = mapErrorToAppError({
    name: "PrismaClientKnownRequestError",
    code: "P2002",
    meta: { target: ["organizationId", "sku"] },
  });
  assert.ok(p2002 instanceof ConflictError);
  assert.equal(p2002.statusCode, 409);
  assert.equal(p2002.details?.length, 2);

  const p2025 = mapErrorToAppError({ code: "P2025" });
  assert.ok(p2025 instanceof NotFoundError);
  assert.equal(p2025.statusCode, 404);

  const p2024 = mapErrorToAppError({ code: "P2024" });
  assert.ok(p2024 instanceof ServiceUnavailableError);
  assert.equal(p2024.statusCode, 503);

  const nameErr = mapErrorToAppError(new AuthUserNameError("A non-empty name is required."));
  assert.ok(nameErr instanceof ValidationError);
  assert.equal(nameErr.statusCode, 400);

  const unknownErr = mapErrorToAppError(new Error("secret connection string leaked"));
  assert.equal(unknownErr.statusCode, 500);
  assert.equal(unknownErr.code, "INTERNAL_ERROR");
  assert.equal(unknownErr.message.includes("secret"), false);
});

test("withErrorHandler and apiSuccess produce standardized JSON envelopes", async () => {
  const okRes = apiSuccess({ id: "1" }, { status: 201 });
  assert.equal(okRes.status, 201);
  assert.deepEqual(await okRes.json(), { ok: true, data: { id: "1" } });

  const handler = withErrorHandler(async () => {
    throw new BadRequestError("Invalid filter");
  });
  const errRes = await handler();
  assert.equal(errRes.status, 400);
  assert.deepEqual(await errRes.json(), {
    ok: false,
    error: { code: "BAD_REQUEST", message: "Invalid filter" },
  });
});

test("request validation handles JSON bodies, malformed JSON, and search params", async () => {
  const schema = v.object({
    name: v.string({ minLength: 2, maxLength: 50 }),
    qty: v.number({ integer: true, min: 1 }),
  });

  const validReq = new Request("https://example.test/api", {
    method: "POST",
    body: JSON.stringify({ name: "  Widget  ", qty: 5 }),
    headers: { "content-type": "application/json" },
  });
  const parsed = await parseJsonBody(validReq, schema);
  assert.deepEqual(parsed, { name: "Widget", qty: 5 });

  const badJsonReq = new Request("https://example.test/api", {
    method: "POST",
    body: "{not-json",
  });
  await assert.rejects(
    parseJsonBody(badJsonReq, schema),
    (error: unknown) => error instanceof BadRequestError && error.statusCode === 400,
  );

  const invalidReq = new Request("https://example.test/api", {
    method: "POST",
    body: JSON.stringify({ name: " ", qty: 0 }),
  });
  await assert.rejects(
    parseJsonBody(invalidReq, schema),
    (error: unknown) =>
      error instanceof ValidationError &&
      error.statusCode === 400 &&
      (error.details?.length ?? 0) === 2,
  );

  const querySchema = v.object({
    status: v.optional(v.enum(["ACTIVE", "ARCHIVED"])),
    page: v.optional(v.number({ coerce: true, integer: true, min: 1 })),
  });
  const query = validateSearchParams(
    new URL("https://example.test/api?status=ACTIVE&page=2"),
    querySchema,
  );
  assert.deepEqual(query, { status: "ACTIVE", page: 2 });
});

test("pagination helpers parse defaults, enforce bounds, and build metadata", () => {
  assert.deepEqual(parsePaginationParams(), {
    page: 1,
    pageSize: 20,
    skip: 0,
    take: 20,
  });

  assert.deepEqual(
    parsePaginationParams(new URL("https://example.test?page=3&pageSize=25")),
    { page: 3, pageSize: 25, skip: 50, take: 25 },
  );

  assert.throws(
    () => parsePaginationParams({ page: 0 }),
    (error: unknown) => error instanceof ValidationError && error.statusCode === 400,
  );
  assert.throws(
    () => parsePaginationParams({ pageSize: 101 }),
    (error: unknown) => error instanceof ValidationError && error.statusCode === 400,
  );

  const meta = buildPaginationMeta(45, 2, 20);
  assert.deepEqual(meta, {
    page: 2,
    pageSize: 20,
    total: 45,
    totalPages: 3,
    hasNextPage: true,
    hasPreviousPage: true,
  });

  const paged = createPaginatedResult(["a", "b"], 45, { page: 2, pageSize: 20 });
  assert.equal(paged.items.length, 2);
  assert.equal(paged.meta.totalPages, 3);
});

test("runInTransactionWithRunner retries serialization conflicts up to maxRetries", async () => {
  let attempts = 0;
  const runner = {
    async $transaction<T>(fn: (tx: TransactionClient) => Promise<T>): Promise<T> {
      attempts += 1;
      if (attempts < 2) {
        throw Object.assign(new Error("Serialization failure"), { code: "P2034" });
      }
      return fn({} as TransactionClient);
    },
  };

  const result = await runInTransactionWithRunner(
    runner,
    async () => "committed",
    { maxRetries: 2 },
  );

  assert.equal(result, "committed");
  assert.equal(attempts, 2);
});
