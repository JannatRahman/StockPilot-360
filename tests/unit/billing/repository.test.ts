import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/billing/plans", () => ({
  getTrustedPlan: (id: string) => ({
    "plan-free": { id, name: "Free" },
    "plan-pro": { id, name: "Pro" },
  }[id] ?? null),
  resolvePlanFromStripePriceId: (id: string | null | undefined) =>
    id === "price-pro-monthly" ? { planId: "plan-pro", billingCycle: "monthly" } : null,
}));

import {
  BillingRepositoryError,
  createCheckoutWebhookPersistence,
  createBillingRepository,
} from "@/lib/billing/repository";
import {
  CHECKOUT_STRIPE_IDEMPOTENCY_SAFE_RETRY_WINDOW_MS,
  checkoutSessionIdempotencyKey,
} from "@/lib/billing/checkout-policy";
import type { PrismaClient } from "@/generated/prisma/client";

const fixedDate = new Date("2026-12-01T12:30:00.000Z");

function subscriptionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "sub-row",
    organizationId: "org-a",
    stripeCustomerId: "cus-a",
    stripeSubscriptionId: "stripe-sub-a",
    stripePriceId: "price-pro-monthly",
    planId: "plan-pro",
    status: "ACTIVE",
    billingInterval: "MONTHLY",
    currentPeriodStart: fixedDate,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    canceledAt: null,
    updatedAt: fixedDate,
    organization: { name: "Org A" },
    ...overrides,
  };
}

function paymentRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "payment-a",
    organizationId: "org-a",
    stripeInvoiceId: "in-a",
    stripePaymentIntentId: "pi-a",
    amountCents: 2500,
    currency: "usd",
    status: "paid",
    invoiceUrl: "https://stripe.test/invoice",
    paidAt: fixedDate,
    ...overrides,
  };
}

function checkoutAttemptRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "attempt-a",
    organizationId: "org-a",
    requestKey: "request-a",
    requestFingerprint: "fingerprint-a",
    planId: "plan-pro",
    billingInterval: "MONTHLY",
    stripePriceId: "price-pro-monthly",
    stripeCustomerId: "cus-a",
    stripeCheckoutSessionId: null,
    status: "SESSION_CREATING",
    sessionCreateAttemptCount: 0,
    firstSessionCreateAttemptAt: null,
    lastSessionCreateAttemptAt: null,
    leaseExpiresAt: null,
    sessionCreatedAt: null,
    stripeSessionExpiresAt: null,
    createdAt: fixedDate,
    updatedAt: fixedDate,
    ...overrides,
  };
}

const checkoutRequest = {
  requestKey: "request-a",
  requestFingerprint: "fingerprint-a",
  planId: "plan-pro",
  billingCycle: "monthly" as const,
  stripePriceId: "price-pro-monthly",
};

const validReconciliationEvidence = {
  actor: { type: "SERVICE" as const, id: "checkout-reconciler" },
  evidenceType: "STRIPE_API" as const,
  evidenceReference: "stripe-session-search:attempt-a",
};

function makePrisma(overrides: Record<string, unknown> = {}) {
  const db = {
    organizationSubscription: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    subscriptionPayment: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    stripeWebhookEvent: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
    $transaction: vi.fn(async (work: (tx: unknown) => unknown, _options?: unknown) => work(db)),
    ...overrides,
  };
  return db;
}

function repository(db: ReturnType<typeof makePrisma>) {
  return createBillingRepository(db as unknown as PrismaClient);
}

function expectReadCommittedTransactions(db: ReturnType<typeof makePrisma>) {
  expect(db.$transaction).toHaveBeenCalled();
  for (const [callback, options] of db.$transaction.mock.calls) {
    expect(callback).toEqual(expect.any(Function));
    expect(options).toEqual({ isolationLevel: "ReadCommitted" });
  }
}

function rawQuerySql(call: unknown[]): string {
  return (call[0] as TemplateStringsArray).join("?");
}

beforeEach(() => vi.clearAllMocks());

describe("Prisma billing repository", () => {
  it("reads subscriptions by organization and maps enums and dates", async () => {
    const db = makePrisma();
    db.organizationSubscription.findUnique.mockResolvedValue(subscriptionRow());

    const result = await repository(db).findSubscriptionByOrganizationId("org-a");

    expect(db.organizationSubscription.findUnique).toHaveBeenCalledWith({
      where: { organizationId: "org-a" },
      include: { organization: { select: { name: true } } },
    });
    expect(result).toMatchObject({
      organizationId: "org-a",
      organizationName: "Org A",
      planName: "Pro",
      status: "active",
      billingCycle: "monthly",
      currentPeriodStart: fixedDate.toISOString(),
      currentPeriodEnd: null,
    });
  });

  it("returns null for a missing subscription without creating a free row", async () => {
    const db = makePrisma();
    db.organizationSubscription.findUnique.mockResolvedValue(null);

    await expect(repository(db).findSubscriptionByOrganizationId("org-missing")).resolves.toBeNull();
    expect(db.organizationSubscription.create).not.toHaveBeenCalled();
  });

  it("updates only the requested organization and preserves omitted Stripe IDs", async () => {
    const db = makePrisma();
    db.organizationSubscription.findUnique.mockResolvedValueOnce(subscriptionRow());
    db.organizationSubscription.update.mockResolvedValue(subscriptionRow({ status: "TRIALING" }));

    await repository(db).updateSubscription("org-a", { status: "trialing" });

    expect(db.organizationSubscription.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { organizationId: "org-a" },
      data: { status: "TRIALING" },
    }));
  });

  it("rejects an update when the organization has no subscription", async () => {
    const db = makePrisma();
    db.organizationSubscription.findUnique.mockResolvedValue(null);
    await expect(repository(db).updateSubscription("org-missing", { status: "active" }))
      .rejects.toMatchObject({ code: "SUBSCRIPTION_NOT_FOUND" });
  });

  it("scopes payment reads to the organization and keeps stable newest-first ordering", async () => {
    const db = makePrisma();
    db.subscriptionPayment.findMany.mockResolvedValue([paymentRow()]);

    await repository(db).listPaymentsForOrganization("org-a", { skip: 5, take: 10 });

    expect(db.subscriptionPayment.findMany).toHaveBeenCalledWith({
      where: { organizationId: "org-a" },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      skip: 5,
      take: 10,
    });
  });

  it("updates an existing failed invoice when it becomes paid without changing its organization", async () => {
    const db = makePrisma();
    db.subscriptionPayment.findUnique.mockResolvedValue(paymentRow({ status: "failed" }));
    db.subscriptionPayment.update.mockResolvedValue(paymentRow({ status: "paid" }));

    const result = await repository(db).upsertPaymentByInvoice("org-a", {
      stripeInvoiceId: "in-a",
      amountCents: 2500,
      currency: "usd",
      status: "paid",
      paidAt: fixedDate.toISOString(),
    });

    expect(result.status).toBe("paid");
    expect(db.subscriptionPayment.update).toHaveBeenCalledWith({
      where: { stripeInvoiceId: "in-a" },
      data: expect.objectContaining({ status: "paid", paidAt: fixedDate }),
    });
    expect(db.subscriptionPayment.update.mock.calls[0][0].data).not.toHaveProperty("organizationId");
  });

  it("rejects an invoice already associated with another organization", async () => {
    const db = makePrisma();
    db.subscriptionPayment.findUnique.mockResolvedValue(paymentRow({ organizationId: "org-b" }));

    await expect(repository(db).upsertPaymentByInvoice("org-a", {
      stripeInvoiceId: "in-a",
      amountCents: 2500,
      currency: "usd",
      status: "paid",
      paidAt: fixedDate.toISOString(),
    })).rejects.toMatchObject({ code: "PAYMENT_ORGANIZATION_CONFLICT" });
    expect(db.subscriptionPayment.update).not.toHaveBeenCalled();
  });

  it("rejects conflicting Stripe customer and subscription mappings", async () => {
    const db = makePrisma();
    db.$queryRaw.mockResolvedValueOnce([
      { organizationId: "org-a" },
      { organizationId: "org-b" },
    ]);

    await expect(repository(db).findOrganizationIdByStripeCustomerId("cus-a"))
      .rejects.toMatchObject({ code: "STRIPE_MAPPING_CONFLICT" });
  });

  it("rejects a partial Stripe mapping when both identifiers were supplied", async () => {
    const db = makePrisma();
    db.organizationSubscription.findUnique
      .mockResolvedValueOnce({ organizationId: "org-a" })
      .mockResolvedValueOnce(null);

    await expect(repository(db).findOrganizationIdByStripeIds({
      stripeCustomerId: "cus-a",
      stripeSubscriptionId: "stripe-sub-a",
    })).rejects.toMatchObject({ code: "STRIPE_MAPPING_CONFLICT" });
  });

  it("associates a customer with an organization that has no subscription", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: null }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: "org-a" }]);
    db.organizationSubscription.findUnique.mockResolvedValue(null);

    await expect(repository(db).associateStripeCustomerId("org-a", "cus-a")).resolves.toBe("cus-a");

    expect(db.$queryRaw).toHaveBeenCalledTimes(3);
    expect(db.organizationSubscription.update).not.toHaveBeenCalled();
    expect(db.organizationSubscription.create).not.toHaveBeenCalled();
  });

  it("reads an organization customer mapping without requiring a subscription", async () => {
    const db = makePrisma();
    db.$queryRaw.mockResolvedValueOnce([{ stripeCustomerId: "cus-org" }]);
    db.organizationSubscription.findUnique.mockResolvedValue(null);

    await expect(repository(db).findStripeCustomerIdForOrganization("org-a"))
      .resolves.toBe("cus-org");
  });

  it("returns null when neither Organization nor legacy subscription has a customer", async () => {
    const db = makePrisma();
    db.$queryRaw.mockResolvedValueOnce([{ stripeCustomerId: null }]);
    db.organizationSubscription.findUnique.mockResolvedValue(null);

    await expect(repository(db).findStripeCustomerIdForOrganization("org-a"))
      .resolves.toBeNull();
  });

  it("rejects divergent Organization and legacy subscription reads", async () => {
    const db = makePrisma();
    db.$queryRaw.mockResolvedValueOnce([{ stripeCustomerId: "cus-org" }]);
    db.organizationSubscription.findUnique.mockResolvedValue({ stripeCustomerId: "cus-legacy" });

    await expect(repository(db).findStripeCustomerIdForOrganization("org-a"))
      .rejects.toMatchObject({ code: "STRIPE_MAPPING_CONFLICT" });
  });

  it("allows confirming the same organization customer mapping", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-a" }])
      .mockResolvedValueOnce([{ organizationId: "org-a" }])
      .mockResolvedValueOnce([{ id: "org-a" }]);
    db.organizationSubscription.findUnique.mockResolvedValue({ stripeCustomerId: "cus-a" });
    db.organizationSubscription.update.mockResolvedValue({});

    await expect(repository(db).associateStripeCustomerId("org-a", "cus-a")).resolves.toBe("cus-a");
    expect(db.organizationSubscription.update).toHaveBeenCalledWith({
      where: { organizationId: "org-a" },
      data: { stripeCustomerId: "cus-a" },
    });
  });

  it("rejects reassignment of an organization's existing customer ID", async () => {
    const db = makePrisma();
    db.$queryRaw.mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-old" }]);
    db.organizationSubscription.findUnique.mockResolvedValue({ stripeCustomerId: "cus-old" });

    await expect(repository(db).associateStripeCustomerId("org-a", "cus-new"))
      .rejects.toMatchObject({ code: "STRIPE_MAPPING_CONFLICT" });
    expect(db.$queryRaw).toHaveBeenCalledOnce();
  });

  it("rejects a customer ID owned by another organization", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: null }])
      .mockResolvedValueOnce([{ organizationId: "org-b" }]);
    db.organizationSubscription.findUnique.mockResolvedValue(null);

    await expect(repository(db).associateStripeCustomerId("org-a", "cus-b"))
      .rejects.toMatchObject({ code: "STRIPE_MAPPING_CONFLICT" });
    expect(db.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it("rejects conflicting new and legacy customer mappings", async () => {
    const db = makePrisma();
    db.$queryRaw.mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-new" }]);
    db.organizationSubscription.findUnique.mockResolvedValue({ stripeCustomerId: "cus-old" });

    await expect(repository(db).associateStripeCustomerId("org-a", "cus-new"))
      .rejects.toMatchObject({ code: "STRIPE_MAPPING_CONFLICT" });
  });

  it("maps an Organization unique-index conflict to a Stripe mapping conflict", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: null }])
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce({ code: "P2010", meta: { code: "23505" } });
    db.organizationSubscription.findUnique.mockResolvedValue(null);

    await expect(repository(db).associateStripeCustomerId("org-a", "cus-race"))
      .rejects.toMatchObject({ code: "STRIPE_MAPPING_CONFLICT" });
  });

  it("resolves customer ownership through Organization and rejects a subscription mismatch", async () => {
    const db = makePrisma();
    db.$queryRaw.mockResolvedValueOnce([{ organizationId: "org-a" }]);
    db.organizationSubscription.findUnique.mockResolvedValue({ organizationId: "org-b" });

    await expect(repository(db).findOrganizationIdByStripeIds({
      stripeCustomerId: "cus-a",
      stripeSubscriptionId: "sub-b",
    })).rejects.toMatchObject({ code: "STRIPE_MAPPING_CONFLICT" });
  });

  it("maps subscription customer IDs from Organization when both columns exist", async () => {
    const db = makePrisma();
    db.organizationSubscription.findUnique.mockResolvedValue(
      subscriptionRow({ stripeCustomerId: null }),
    );
    db.$queryRaw.mockResolvedValueOnce([{ stripeCustomerId: "cus-organization" }]);

    await expect(repository(db).findSubscriptionByOrganizationId("org-a"))
      .resolves.toMatchObject({ stripeCustomerId: "cus-organization" });
  });

  it("rejects plan-price mismatch and maps unique conflicts explicitly", async () => {
    const db = makePrisma();
    await expect(repository(db).createSubscription("org-a", {
      planId: "plan-pro",
      status: "active",
      billingCycle: "monthly",
      stripePriceId: "price-other",
    })).rejects.toMatchObject({ code: "STRIPE_PRICE_MISMATCH" });
    expect(db.organizationSubscription.create).not.toHaveBeenCalled();

    db.organizationSubscription.create.mockRejectedValue({ code: "P2002" });
    await expect(repository(db).createSubscription("org-a", {
      planId: "plan-pro",
      status: "active",
      billingCycle: "monthly",
    })).rejects.toMatchObject({
      code: "UNIQUE_CONSTRAINT_CONFLICT",
      name: new BillingRepositoryError("UNIQUE_CONSTRAINT_CONFLICT", "test").name,
    });
  });

  it("uses only transaction-scoped delegates inside the callback", async () => {
    const db = makePrisma();
    const tx = makePrisma();
    tx.stripeWebhookEvent.findUnique.mockResolvedValue(null);
    tx.stripeWebhookEvent.create.mockResolvedValue({
      stripeEventId: "evt-a",
      eventType: "invoice.paid",
      status: "PROCESSED",
      processedAt: fixedDate,
    });
    db.$transaction.mockImplementation(async (work) => work(tx));

    const repo = repository(db);
    await expect(repo.transaction(async (transactionRepo) => {
      expect(transactionRepo).not.toHaveProperty("stripe");
      for (const operationName of [
        "getOrCreateCheckoutAttempt",
        "claimCheckoutAttempt",
        "claimCheckoutAttemptForReconciliation",
        "persistCheckoutSession",
        "markCheckoutAttemptReconciliationRequired",
        "transitionCheckoutAttempt",
        "confirmCheckoutAttemptHasNoSession",
        "reconcileCheckoutAttemptWithSession",
      ]) {
        expect(transactionRepo).not.toHaveProperty(operationName);
      }
      expect(await transactionRepo.hasProcessedWebhookEvent("evt-a")).toBe(false);
      return transactionRepo.createProcessedWebhookEvent("evt-a", "invoice.paid");
    }))
      .resolves.toMatchObject({ stripeEventId: "evt-a", status: "PROCESSED" });
    expect(db.$transaction).toHaveBeenCalledWith(expect.any(Function));
    expect(db.$transaction.mock.calls[0]).toHaveLength(1);
    expect(tx.stripeWebhookEvent.findUnique).toHaveBeenCalledOnce();
    expect(tx.stripeWebhookEvent.create).toHaveBeenCalledOnce();
    expect(db.stripeWebhookEvent.findUnique).not.toHaveBeenCalled();
    expect(db.stripeWebhookEvent.create).not.toHaveBeenCalled();
  });

  it("propagates callback failures to Prisma so the interactive transaction can roll back", async () => {
    const db = makePrisma();
    const tx = makePrisma();
    tx.stripeWebhookEvent.create.mockResolvedValue({
      stripeEventId: "evt-rollback",
      eventType: "invoice.paid",
      status: "PROCESSED",
      processedAt: fixedDate,
    });
    db.$transaction.mockImplementation(async (work) => work(tx));
    const failure = new Error("force rollback");

    await expect(repository(db).transaction(async (transactionRepo) => {
      await transactionRepo.createProcessedWebhookEvent("evt-rollback", "invoice.paid");
      throw failure;
    })).rejects.toBe(failure);

    expect(tx.stripeWebhookEvent.create).toHaveBeenCalledOnce();
    expect(db.stripeWebhookEvent.create).not.toHaveBeenCalled();
    expect(db.$transaction).toHaveBeenCalledOnce();
  });

  it("maps duplicate Stripe event IDs to a recognizable conflict", async () => {
    const db = makePrisma();
    const tx = makePrisma();
    tx.stripeWebhookEvent.create.mockRejectedValue({ code: "P2002" });
    db.$transaction.mockImplementation(async (work) => work(tx));

    await expect(repository(db).transaction((transactionRepo) =>
      transactionRepo.createProcessedWebhookEvent("evt-duplicate", "invoice.paid"),
    )).rejects.toMatchObject({
      name: "BillingRepositoryError",
      code: "WEBHOOK_EVENT_ALREADY_PROCESSED",
    });
    expect(tx.stripeWebhookEvent.create).toHaveBeenCalledOnce();
    expect(db.stripeWebhookEvent.create).not.toHaveBeenCalled();
  });

  it("creates and retrieves the same organization-scoped attempt for the same immutable request", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow()])
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([checkoutAttemptRow()]);
    const repo = repository(db);

    await expect(repo.getOrCreateCheckoutAttempt("org-a", checkoutRequest)).resolves.toMatchObject({
      id: "attempt-a",
      organizationId: "org-a",
      requestKey: "request-a",
      billingCycle: "monthly",
      status: "SESSION_CREATING",
    });
    await expect(repo.getOrCreateCheckoutAttempt("org-a", checkoutRequest)).resolves.toMatchObject({
      id: "attempt-a",
      requestFingerprint: "fingerprint-a",
    });
    expect(db.$queryRaw).toHaveBeenCalledTimes(6);
  });

  it("rejects reuse of a request key with changed immutable details", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([checkoutAttemptRow()]);

    await expect(repository(db).getOrCreateCheckoutAttempt("org-a", {
      ...checkoutRequest,
      requestFingerprint: "fingerprint-changed",
    })).rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_CONFLICT" });
  });

  it("blocks a new attempt key while the organization has unresolved reconciliation", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: "ambiguous-attempt", status: "RECONCILIATION_REQUIRED" }]);

    await expect(repository(db).getOrCreateCheckoutAttempt("org-a", {
      ...checkoutRequest,
      requestKey: "new-request-key",
    })).rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED" });
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain('"status" =');
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain("'RECONCILIATION_REQUIRED'");
  });

  it("blocks different request keys while SESSION_CREATING or a Stripe session is open", async () => {
    for (const active of [
      { status: "SESSION_CREATING" },
      { status: "SESSION_CREATED" },
    ]) {
      const db = makePrisma();
      db.$queryRaw
        .mockResolvedValueOnce([{ id: "org-a" }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: "active-attempt", ...active }]);
      await expect(repository(db).getOrCreateCheckoutAttempt("org-a", {
        ...checkoutRequest,
        requestKey: "another-key",
      })).rejects.toMatchObject({ name: "BillingRepositoryError", code: "CHECKOUT_ATTEMPT_ACTIVE" });
      const gateSql = rawQuerySql(db.$queryRaw.mock.calls[2]);
      expect(gateSql).toContain("'SESSION_CREATING'");
      expect(gateSql).toContain('"stripeSessionExpiresAt" > clock_timestamp()');
    }
  });

  it("lets new keys proceed after terminal attempts and expired sessions", async () => {
    for (const terminalStatus of ["COMPLETED", "EXPIRED", "NO_SESSION_CONFIRMED"]) {
      const db = makePrisma();
      db.$queryRaw
        .mockResolvedValueOnce([{ id: "org-a" }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([checkoutAttemptRow({ requestKey: "another-key" })]);
      await expect(repository(db).getOrCreateCheckoutAttempt("org-a", {
        ...checkoutRequest,
        requestKey: "another-key",
      })).resolves.toMatchObject({ requestKey: "another-key" });
      const gateSql = rawQuerySql(db.$queryRaw.mock.calls[2]);
      expect(gateSql).toContain("'RECONCILIATION_REQUIRED'");
      expect(gateSql).not.toContain(`'${terminalStatus}'`);
    }

    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow({ requestKey: "another-key" })]);
    await expect(repository(db).getOrCreateCheckoutAttempt("org-a", {
      ...checkoutRequest,
      requestKey: "another-key",
    })).resolves.toMatchObject({ requestKey: "another-key" });
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain('"stripeSessionExpiresAt" > clock_timestamp()');
  });

  it("binds an associated Stripe customer to an attempt once", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-a" }])
      .mockResolvedValueOnce([{ organizationId: "org-a" }])
      .mockResolvedValueOnce([checkoutAttemptRow({ stripeCustomerId: "cus-a" })]);

    await expect(repository(db).bindCheckoutAttemptCustomerId("org-a", "attempt-a", "cus-a"))
      .resolves.toMatchObject({ id: "attempt-a", stripeCustomerId: "cus-a" });
    expectReadCommittedTransactions(db);
    expect(rawQuerySql(db.$queryRaw.mock.calls[0])).toContain("FOR UPDATE");
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain('"stripeCustomerId" IS NULL');
  });

  it("makes the same customer binding idempotent after the attempt advances", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-a" }])
      .mockResolvedValueOnce([{ organizationId: "org-a" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "SESSION_CREATED",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-a",
      })]);

    await expect(repository(db).bindCheckoutAttemptCustomerId("org-a", "attempt-a", "cus-a"))
      .resolves.toMatchObject({ status: "SESSION_CREATED", stripeCustomerId: "cus-a" });
  });

  it("rejects changing an attempt's existing customer binding", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-a" }])
      .mockResolvedValueOnce([{ organizationId: "org-a" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow({ stripeCustomerId: "cus-old" })]);

    await expect(repository(db).bindCheckoutAttemptCustomerId("org-a", "attempt-a", "cus-a"))
      .rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_CUSTOMER_CONFLICT" });
  });

  it("rejects empty and unassociated customer bindings", async () => {
    const db = makePrisma();
    await expect(repository(db).bindCheckoutAttemptCustomerId("org-a", "attempt-a", " "))
      .rejects.toMatchObject({ code: "INVALID_INPUT" });
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-a" }])
      .mockResolvedValueOnce([{ organizationId: "org-b" }]);
    await expect(repository(db).bindCheckoutAttemptCustomerId("org-a", "attempt-a", "cus-b"))
      .rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_CUSTOMER_CONFLICT" });
  });

  it("returns only an organization-scoped attempt projection for ID and session lookups", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{
        id: "attempt-a",
        organizationId: "org-a",
        planId: "plan-pro",
        billingInterval: "MONTHLY",
        stripePriceId: "price-pro-monthly",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-a",
        status: "SESSION_CREATED",
        stripeSessionExpiresAt: fixedDate,
      }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    const repo = repository(db);

    await expect(repo.findCheckoutAttemptById("org-a", "attempt-a"))
      .resolves.toMatchObject({ id: "attempt-a", stripeCheckoutSessionId: "cs-a" });
    await expect(repo.findCheckoutAttemptById("org-b", "attempt-a")).resolves.toBeNull();
    await expect(repo.findCheckoutAttemptByStripeSessionId("org-b", "cs-a")).resolves.toBeNull();
    expect(rawQuerySql(db.$queryRaw.mock.calls[0])).toContain('"organizationId" =');
    expect(rawQuerySql(db.$queryRaw.mock.calls[0])).not.toContain('"requestFingerprint"');
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain('"stripeCheckoutSessionId" =');
    expect(db.$queryRaw.mock.calls[0].slice(1)).toContain("org-a");
    expect(db.$queryRaw.mock.calls[1].slice(1)).toContain("org-b");
  });

  it("returns null for an attempt ID or session ID not owned by the requested organization", async () => {
    const db = makePrisma();
    db.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    const repo = repository(db);

    await expect(repo.findCheckoutAttemptById("org-a", "missing")).resolves.toBeNull();
    await expect(repo.findCheckoutAttemptByStripeSessionId("org-a", "cs-missing")).resolves.toBeNull();
  });

  it("applies a verified webhook completion before the route persists the session", async () => {
    const db = makePrisma();
    expect(repository(db)).not.toHaveProperty("applyCheckoutLifecycleEvent");
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-a" }])
      .mockResolvedValueOnce([{ organizationId: "org-a" }])
      .mockResolvedValueOnce([checkoutAttemptRow({ stripeCustomerId: "cus-a" })])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "COMPLETED",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-a",
        stripeSessionExpiresAt: fixedDate,
        leaseExpiresAt: null,
      })]);

    await expect(createCheckoutWebhookPersistence(db as unknown as PrismaClient)
      .applyCheckoutLifecycleEvent({
        organizationId: "org-a",
        attemptId: "attempt-a",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-a",
        nextStatus: "COMPLETED",
        stripeSessionExpiresAt: fixedDate.toISOString(),
      })).resolves.toMatchObject({
        organizationId: "org-a",
        stripeCheckoutSessionId: "cs-a",
        status: "COMPLETED",
      });
    expectReadCommittedTransactions(db);
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain("FOR UPDATE");
    expect(rawQuerySql(db.$queryRaw.mock.calls[3])).toContain('"stripeCheckoutSessionId" =');
  });

  it("applies webhook completion after the route already persisted the same session", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-a" }])
      .mockResolvedValueOnce([{ organizationId: "org-a" }])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "SESSION_CREATED",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-a",
      })])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "COMPLETED",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-a",
        leaseExpiresAt: null,
      })]);

    await expect(createCheckoutWebhookPersistence(db as unknown as PrismaClient)
      .applyCheckoutLifecycleEvent({
        organizationId: "org-a",
        attemptId: "attempt-a",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-a",
        nextStatus: "COMPLETED",
      })).resolves.toMatchObject({ status: "COMPLETED", stripeCheckoutSessionId: "cs-a" });
  });

  it("replays a duplicate webhook transition without a second update or audit row", async () => {
    const completed = checkoutAttemptRow({
      status: "COMPLETED",
      stripeCustomerId: "cus-a",
      stripeCheckoutSessionId: "cs-a",
      leaseExpiresAt: null,
    });
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-a" }])
      .mockResolvedValueOnce([{ organizationId: "org-a" }])
      .mockResolvedValueOnce([checkoutAttemptRow({ stripeCustomerId: "cus-a" })])
      .mockResolvedValueOnce([completed])
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-a" }])
      .mockResolvedValueOnce([{ organizationId: "org-a" }])
      .mockResolvedValueOnce([completed]);
    const persistence = createCheckoutWebhookPersistence(db as unknown as PrismaClient);
    const event = {
      organizationId: "org-a",
      attemptId: "attempt-a",
      stripeCustomerId: "cus-a",
      stripeCheckoutSessionId: "cs-a",
      nextStatus: "COMPLETED" as const,
    };

    await persistence.applyCheckoutLifecycleEvent(event);
    await expect(persistence.applyCheckoutLifecycleEvent(event))
      .resolves.toMatchObject({ status: "COMPLETED", stripeCheckoutSessionId: "cs-a" });
    expect(db.$queryRaw).toHaveBeenCalledTimes(7);
  });

  it("rejects conflicting webhook customer, organization, and session associations", async () => {
    const customerDb = makePrisma();
    customerDb.$queryRaw.mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-other" }]);
    await expect(createCheckoutWebhookPersistence(customerDb as unknown as PrismaClient)
      .applyCheckoutLifecycleEvent({
        organizationId: "org-a",
        attemptId: "attempt-a",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-a",
        nextStatus: "COMPLETED",
      })).rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_CUSTOMER_CONFLICT" });

    const organizationDb = makePrisma();
    organizationDb.$queryRaw.mockResolvedValueOnce([]);
    await expect(createCheckoutWebhookPersistence(organizationDb as unknown as PrismaClient)
      .applyCheckoutLifecycleEvent({
        organizationId: "org-other",
        attemptId: "attempt-a",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-a",
        nextStatus: "COMPLETED",
      })).rejects.toMatchObject({ code: "ORGANIZATION_NOT_FOUND" });

    const crossOrganizationAttemptDb = makePrisma();
    crossOrganizationAttemptDb.$queryRaw
      .mockResolvedValueOnce([{ id: "org-b", stripeCustomerId: "cus-a" }])
      .mockResolvedValueOnce([{ organizationId: "org-b" }])
      .mockResolvedValueOnce([]);
    await expect(createCheckoutWebhookPersistence(crossOrganizationAttemptDb as unknown as PrismaClient)
      .applyCheckoutLifecycleEvent({
        organizationId: "org-b",
        attemptId: "attempt-from-org-a",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-a",
        nextStatus: "COMPLETED",
      })).rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_NOT_FOUND" });

    const sessionDb = makePrisma();
    sessionDb.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-a" }])
      .mockResolvedValueOnce([{ organizationId: "org-a" }])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "SESSION_CREATED",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-existing",
      })]);
    await expect(createCheckoutWebhookPersistence(sessionDb as unknown as PrismaClient)
      .applyCheckoutLifecycleEvent({
        organizationId: "org-a",
        attemptId: "attempt-a",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-other",
        nextStatus: "COMPLETED",
      })).rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_SESSION_CONFLICT" });
  });

  it("records expiration and refuses to overwrite an opposite terminal state", async () => {
    const expired = checkoutAttemptRow({
      status: "EXPIRED",
      stripeCustomerId: "cus-a",
      stripeCheckoutSessionId: "cs-a",
      leaseExpiresAt: null,
    });
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-a" }])
      .mockResolvedValueOnce([{ organizationId: "org-a" }])
      .mockResolvedValueOnce([checkoutAttemptRow({ stripeCustomerId: "cus-a" })])
      .mockResolvedValueOnce([expired]);
    const persistence = createCheckoutWebhookPersistence(db as unknown as PrismaClient);
    await expect(persistence.applyCheckoutLifecycleEvent({
      organizationId: "org-a",
      attemptId: "attempt-a",
      stripeCustomerId: "cus-a",
      stripeCheckoutSessionId: "cs-a",
      nextStatus: "EXPIRED",
    })).resolves.toMatchObject({ status: "EXPIRED", stripeCheckoutSessionId: "cs-a" });

    const terminalDb = makePrisma();
    terminalDb.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-a" }])
      .mockResolvedValueOnce([{ organizationId: "org-a" }])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "COMPLETED",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-a",
        leaseExpiresAt: null,
      })]);
    await expect(createCheckoutWebhookPersistence(terminalDb as unknown as PrismaClient)
      .applyCheckoutLifecycleEvent({
        organizationId: "org-a",
        attemptId: "attempt-a",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-a",
        nextStatus: "EXPIRED",
      })).rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_INVALID_TRANSITION" });
  });

  it("requires the trusted reconciliation flow for an ambiguous attempt", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a", stripeCustomerId: "cus-a" }])
      .mockResolvedValueOnce([{ organizationId: "org-a" }])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "RECONCILIATION_REQUIRED",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: null,
      })]);

    await expect(createCheckoutWebhookPersistence(db as unknown as PrismaClient)
      .applyCheckoutLifecycleEvent({
        organizationId: "org-a",
        attemptId: "attempt-a",
        stripeCustomerId: "cus-a",
        stripeCheckoutSessionId: "cs-recovered",
        nextStatus: "COMPLETED",
      })).rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED" });
    expect(db.$queryRaw).toHaveBeenCalledTimes(3);
  });

  it("serializes different-key claims on the organization row", async () => {
    const db = makePrisma();
    const tx = makePrisma();
    tx.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow()]);
    db.$transaction.mockImplementation(async (work: (tx: unknown) => unknown) => work(tx));
    await expect(repository(db).getOrCreateCheckoutAttempt("org-a", checkoutRequest))
      .resolves.toMatchObject({ requestKey: "request-a" });
    expect(db.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "ReadCommitted",
    });
    expect(rawQuerySql(tx.$queryRaw.mock.calls[0])).toContain('FROM "Organization"');
    expect(rawQuerySql(tx.$queryRaw.mock.calls[0])).toContain("FOR UPDATE");
    expect(rawQuerySql(tx.$queryRaw.mock.calls[2])).toContain('"organizationId" =');
  });

  it("runs grouped checkout-attempt work at ReadCommitted and keeps organization locking", async () => {
    const db = makePrisma();
    const tx = makePrisma();
    tx.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow()]);
    db.$transaction.mockImplementation(async (work: (tx: unknown) => unknown) => work(tx));

    await expect(repository(db).checkoutAttemptTransaction((attemptRepo) =>
      attemptRepo.getOrCreateCheckoutAttempt("org-a", checkoutRequest),
    )).resolves.toMatchObject({ requestKey: "request-a" });

    expect(db.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "ReadCommitted",
    });
    expect(rawQuerySql(tx.$queryRaw.mock.calls[0])).toContain("FOR UPDATE");
  });

  it("keeps attempts independent across organizations", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a" }]).mockResolvedValueOnce([]).mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow({ organizationId: "org-a" })])
      .mockResolvedValueOnce([{ id: "org-b" }]).mockResolvedValueOnce([]).mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow({ organizationId: "org-b" })]);
    const repo = repository(db);
    await expect(repo.getOrCreateCheckoutAttempt("org-a", checkoutRequest)).resolves.toMatchObject({ organizationId: "org-a" });
    await expect(repo.getOrCreateCheckoutAttempt("org-b", checkoutRequest)).resolves.toMatchObject({ organizationId: "org-b" });
    expect(db.$queryRaw.mock.calls[2].slice(1)).toContain("org-a");
    expect(db.$queryRaw.mock.calls[6].slice(1)).toContain("org-b");
  });

  it("claims with database wall-clock conditions and lets only one mocked claimant win", async () => {
    const db = makePrisma();
    const lease = new Date("2026-12-01T12:31:00.000Z");
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([checkoutAttemptRow({ leaseExpiresAt: lease, sessionCreateAttemptCount: 1 })])
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow({ leaseExpiresAt: lease, sessionCreateAttemptCount: 1 })]);

    const repo = repository(db);
    const winner = await repo.claimCheckoutAttempt("org-a", "attempt-a", {
      leaseDurationMs: 30_000,
    });
    await expect(repo.claimCheckoutAttempt("org-a", "attempt-a", {
      leaseDurationMs: 30_000,
    })).rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_LEASE_UNAVAILABLE" });
    expectReadCommittedTransactions(db);

    expect(winner.leaseExpiresAt).toBe(lease.toISOString());
    const claimSql = rawQuerySql(db.$queryRaw.mock.calls[1]);
    expect(claimSql).toContain("clock_timestamp()");
    expect(claimSql).toContain('"organizationId"');
    expect(claimSql).toContain('"leaseExpiresAt" <= clock_timestamp()');
  });

  it("allows an expired lease to be reclaimed using database time", async () => {
    const db = makePrisma();
    const reclaimedLease = new Date("2026-12-01T12:32:00.000Z");
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([
        checkoutAttemptRow({ leaseExpiresAt: reclaimedLease, sessionCreateAttemptCount: 2 }),
      ]);

    await expect(repository(db).claimCheckoutAttempt("org-a", "attempt-a", {
      leaseDurationMs: 30_000,
    })).resolves.toMatchObject({ leaseExpiresAt: reclaimedLease.toISOString() });
    expect(rawQuerySql(db.$queryRaw.mock.calls[1])).toContain('"leaseExpiresAt" <= clock_timestamp()');
  });

  it("does not let a stale lease holder persist after reclamation", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow({
        sessionCreateAttemptCount: 2,
        leaseExpiresAt: new Date("2026-12-01T12:32:00.000Z"),
      })]);

    await expect(repository(db).persistCheckoutSession(
      "org-a", "attempt-a", "2026-12-01T12:31:00.000Z", "cs-a",
    )).rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_LEASE_EXPIRED" });
    expect(rawQuerySql(db.$queryRaw.mock.calls[0])).toContain('"leaseExpiresAt" =');
    expect(rawQuerySql(db.$queryRaw.mock.calls[0])).toContain('"leaseExpiresAt" > clock_timestamp()');
  });

  it("persists one session ID and rejects changing it", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "SESSION_CREATED",
        stripeCheckoutSessionId: "cs-a",
        sessionCreatedAt: fixedDate,
      })])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "SESSION_CREATED",
        stripeCheckoutSessionId: "cs-a",
        leaseExpiresAt: null,
        sessionCreatedAt: fixedDate,
      })]);
    const repo = repository(db);
    await expect(repo.persistCheckoutSession("org-a", "attempt-a", fixedDate.toISOString(), "cs-a"))
      .resolves.toMatchObject({ status: "SESSION_CREATED", stripeCheckoutSessionId: "cs-a" });
    await expect(repo.persistCheckoutSession("org-a", "attempt-a", fixedDate.toISOString(), "cs-b"))
      .rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_SESSION_CONFLICT" });
  });

  it("rejects invalid transitions and enforces session and lease requirements for no-session confirmation", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow({ stripeCheckoutSessionId: "cs-a" })])
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow({ status: "SESSION_CREATING" })]);
    const repo = repository(db);

    await expect(repo.transitionCheckoutAttempt(
      "org-a", "attempt-a", fixedDate.toISOString(), "cs-a", "COMPLETED",
    ))
      .rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_INVALID_TRANSITION" });
    await expect(repo.confirmCheckoutAttemptHasNoSession("org-a", "attempt-a", fixedDate.toISOString(), {
      evidence: validReconciliationEvidence,
    })).rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_INVALID_TRANSITION" });
    expect(rawQuerySql(db.$queryRaw.mock.calls[3])).toContain('"stripeCheckoutSessionId" IS NULL');
    expect(rawQuerySql(db.$queryRaw.mock.calls[3])).toContain('"leaseExpiresAt" > clock_timestamp()');
  });

  it("requires and applies a live reconciliation lease before confirming no session", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "RECONCILIATION_REQUIRED",
        leaseExpiresAt: fixedDate,
      })])
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "NO_SESSION_CONFIRMED",
        leaseExpiresAt: null,
      })]);
    const repo = repository(db);
    const claim = await repo.claimCheckoutAttemptForReconciliation("org-a", "attempt-a", 30_000);
    await expect(repo.confirmCheckoutAttemptHasNoSession(
      "org-a", "attempt-a", claim.leaseExpiresAt, {
        evidence: validReconciliationEvidence,
      },
    )).resolves.toMatchObject({ status: "NO_SESSION_CONFIRMED", stripeCheckoutSessionId: null, leaseExpiresAt: null });
    expectReadCommittedTransactions(db);
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain('"leaseExpiresAt" > clock_timestamp()');
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain('"stripeCheckoutSessionId" IS NULL');
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain('INSERT INTO "CheckoutAttemptReconciliation"');
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain("clock_timestamp()");
    expect(db.$queryRaw.mock.calls[2].slice(1)).toContain("checkout-reconciler");
    expect(db.$queryRaw.mock.calls[2].slice(1)).toContain("stripe-session-search:attempt-a");
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain("'NO_SESSION_CONFIRMED'");
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain("WITH transitioned AS");
  });

  it("fences completed and expired transitions with the exact live claim", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "SESSION_CREATED",
        stripeCheckoutSessionId: "cs-a",
        leaseExpiresAt: fixedDate,
      })])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "COMPLETED",
        stripeCheckoutSessionId: "cs-a",
        leaseExpiresAt: null,
      })]);
    const repo = repository(db);
    const claim = await repo.claimCheckoutAttempt("org-a", "attempt-a", {
      leaseDurationMs: 30_000,
    });
    await expect(repo.transitionCheckoutAttempt(
      "org-a", "attempt-a", claim.leaseExpiresAt, "cs-a", "COMPLETED",
    )).resolves.toMatchObject({ status: "COMPLETED", stripeCheckoutSessionId: "cs-a" });
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain('"leaseExpiresAt" =');
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain('"leaseExpiresAt" > clock_timestamp()');
  });

  it("moves ambiguous attempts to reconciliation after the safe retry window and blocks automatic claims", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow({ status: "RECONCILIATION_REQUIRED" })]);

    await expect(repository(db).claimCheckoutAttempt("org-a", "attempt-a", {
      leaseDurationMs: 30_000,
    })).rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED" });
    expect(rawQuerySql(db.$queryRaw.mock.calls[1])).toContain('"firstSessionCreateAttemptAt" >');
    expect(db.$queryRaw.mock.calls[1].slice(1)).toContain(CHECKOUT_STRIPE_IDEMPOTENCY_SAFE_RETRY_WINDOW_MS);
    expect(rawQuerySql(db.$queryRaw.mock.calls[1])).toContain('COALESCE("firstSessionCreateAttemptAt", clock_timestamp())');
    expect(rawQuerySql(db.$queryRaw.mock.calls[2])).toContain('"firstSessionCreateAttemptAt" <=');
    expect(db.$queryRaw.mock.calls[2].slice(1)).toContain(CHECKOUT_STRIPE_IDEMPOTENCY_SAFE_RETRY_WINDOW_MS);
  });

  it("uses a fixed retry window even when a runtime caller supplies a shorter or longer value", async () => {
    for (const suppliedWindow of [1, Number.MAX_SAFE_INTEGER]) {
      const db = makePrisma();
      db.$queryRaw
        .mockResolvedValueOnce([{ id: "org-a" }])
        .mockResolvedValueOnce([checkoutAttemptRow({
          sessionCreateAttemptCount: 1,
          lastSessionCreateAttemptAt: fixedDate,
          leaseExpiresAt: new Date(fixedDate.getTime() + 30_000),
        })]);
      const runtimeOptions = {
        leaseDurationMs: 30_000,
        safeRetryWindowMs: suppliedWindow,
      } as unknown as { leaseDurationMs: number };

      await repository(db).claimCheckoutAttempt("org-a", "attempt-a", runtimeOptions);
      expect(db.$queryRaw.mock.calls[1].slice(1)).toContain(CHECKOUT_STRIPE_IDEMPOTENCY_SAFE_RETRY_WINDOW_MS);
      expect(db.$queryRaw.mock.calls[1].slice(1)).not.toContain(suppliedWindow);
    }
  });

  it("keeps the Stripe idempotency key stable for one persisted attempt", () => {
    expect(checkoutSessionIdempotencyKey("attempt-a")).toBe("stockpilot-checkout-session-v1-attempt-a");
    expect(checkoutSessionIdempotencyKey(" attempt-a ")).toBe(checkoutSessionIdempotencyKey("attempt-a"));
  });

  it("rejects malformed reconciliation actor and evidence before database access", async () => {
    const db = makePrisma();
    const malformed = [
      { actor: { type: "USER", id: " " }, evidenceType: "STRIPE_API", evidenceReference: "ref" },
      { actor: { type: "ROBOT", id: "worker" }, evidenceType: "STRIPE_API", evidenceReference: "ref" },
      { actor: { type: "SERVICE", id: "worker" }, evidenceType: "UNKNOWN", evidenceReference: "ref" },
      { actor: { type: "SERVICE", id: "worker" }, evidenceType: "STRIPE_API", evidenceReference: " " },
      null,
    ];

    for (const evidence of malformed) {
      await expect(repository(db).confirmCheckoutAttemptHasNoSession(
        "org-a", "attempt-a", fixedDate.toISOString(), { evidence } as never,
      )).rejects.toMatchObject({
        name: "BillingRepositoryError",
        code: "CHECKOUT_ATTEMPT_RECONCILIATION_EVIDENCE_REQUIRED",
      });
    }
    expect(db.$queryRaw).not.toHaveBeenCalled();
  });

  it("fences stale reconciliation leases and writes audit plus transition in one statement", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "RECONCILIATION_REQUIRED",
        leaseExpiresAt: new Date(fixedDate.getTime() + 30_000),
      })]);

    await expect(repository(db).confirmCheckoutAttemptHasNoSession(
      "org-a", "attempt-a", fixedDate.toISOString(), { evidence: validReconciliationEvidence },
    )).rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_LEASE_EXPIRED" });
    const atomicSql = rawQuerySql(db.$queryRaw.mock.calls[1]);
    expect(atomicSql).toContain('"leaseExpiresAt" =');
    expect(atomicSql).toContain('"leaseExpiresAt" > clock_timestamp()');
    expect(atomicSql).toContain('INSERT INTO "CheckoutAttemptReconciliation"');
    expect(atomicSql).toContain("clock_timestamp()");
    expect(atomicSql).toContain("WITH transitioned AS");
  });

  it("replays an already confirmed no-session outcome without changing its terminal state", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "NO_SESSION_CONFIRMED",
        stripeCheckoutSessionId: null,
        leaseExpiresAt: null,
      })])
      .mockResolvedValueOnce([{ id: "audit-a" }]);

    await expect(repository(db).confirmCheckoutAttemptHasNoSession(
      "org-a", "attempt-a", fixedDate.toISOString(), { evidence: validReconciliationEvidence },
    )).resolves.toMatchObject({ status: "NO_SESSION_CONFIRMED", leaseExpiresAt: null });
    expect(db.$queryRaw).toHaveBeenCalledTimes(4);
  });

  it("ships database lifecycle checks for session and terminal lease invariants", () => {
    const migration = readFileSync(new URL(
      "../../../prisma/migrations-archive/20261227000400_checkout_attempts/migration.sql",
      import.meta.url,
    ), "utf8");
    expect(migration).toContain('"status" NOT IN (\'SESSION_CREATED\', \'COMPLETED\', \'EXPIRED\') OR "stripeCheckoutSessionId" IS NOT NULL');
    expect(migration).toContain('"status" <> \'NO_SESSION_CONFIRMED\' OR ("stripeCheckoutSessionId" IS NULL AND "leaseExpiresAt" IS NULL)');
    expect(migration).toContain('"status" NOT IN (\'COMPLETED\', \'EXPIRED\', \'NO_SESSION_CONFIRMED\') OR "leaseExpiresAt" IS NULL');
  });

  it("records found-session reconciliation atomically and makes a repeated result read-only", async () => {
    const db = makePrisma();
    db.$queryRaw
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "SESSION_CREATED",
        stripeCheckoutSessionId: "cs-recovered",
        leaseExpiresAt: null,
      })])
      .mockResolvedValueOnce([{ id: "org-a" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkoutAttemptRow({
        status: "SESSION_CREATED",
        stripeCheckoutSessionId: "cs-recovered",
        leaseExpiresAt: null,
      })])
      .mockResolvedValueOnce([{ id: "audit-session-a" }]);
    const repo = repository(db);

    await expect(repo.reconcileCheckoutAttemptWithSession(
      "org-a", "attempt-a", fixedDate.toISOString(), "cs-recovered", "SESSION_CREATED",
      { evidence: validReconciliationEvidence },
    )).resolves.toMatchObject({ status: "SESSION_CREATED", stripeCheckoutSessionId: "cs-recovered" });
    expectReadCommittedTransactions(db);
    await expect(repo.reconcileCheckoutAttemptWithSession(
      "org-a", "attempt-a", fixedDate.toISOString(), "cs-recovered", "SESSION_CREATED",
      { evidence: validReconciliationEvidence },
    )).resolves.toMatchObject({ status: "SESSION_CREATED", stripeCheckoutSessionId: "cs-recovered" });

    const firstTransition = rawQuerySql(db.$queryRaw.mock.calls[1]);
    expect(firstTransition).toContain('INSERT INTO "CheckoutAttemptReconciliation"');
    expect(firstTransition).toContain('"stripeCheckoutSessionId" IS NULL');
    expect(firstTransition).toContain('"leaseExpiresAt" > clock_timestamp()');
    expect(db.$queryRaw.mock.calls[1].slice(1)).toContain("SESSION_CREATED");
    expect(db.$queryRaw).toHaveBeenCalledTimes(6);
  });

  it("keeps every read and write organization-scoped", async () => {
    const db = makePrisma();
    db.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    await expect(repository(db).persistCheckoutSession(
      "org-b", "attempt-a", fixedDate.toISOString(), "cs-a",
    )).rejects.toMatchObject({ code: "CHECKOUT_ATTEMPT_NOT_FOUND" });
    expect(rawQuerySql(db.$queryRaw.mock.calls[0])).toContain('"organizationId" =');
    expect(db.$queryRaw.mock.calls[1].slice(1)).toContain("org-b");
  });

  it("propagates raw query errors from a transaction-scoped attempt operation", async () => {
    const db = makePrisma();
    const tx = makePrisma();
    const failure = new Error("database unavailable");
    tx.$queryRaw.mockRejectedValueOnce(failure);
    db.$transaction.mockImplementation(async (work) => work(tx));

    await expect(repository(db).checkoutAttemptTransaction((transactionRepo) =>
      transactionRepo.getOrCreateCheckoutAttempt("org-a", checkoutRequest),
    )).rejects.toBe(failure);
    expect(db.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "ReadCommitted",
    });
    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(db.$queryRaw).not.toHaveBeenCalled();
  });
});
