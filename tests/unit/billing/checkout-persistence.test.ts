import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireBillingActor: vi.fn(),
  getTrustedBillingOrigin: vi.fn(),
  requestHeaders: vi.fn(),
  findStripeCustomerIdForOrganization: vi.fn(),
  findOrganizationIdByStripeCustomerId: vi.fn(),
  associateStripeCustomerId: vi.fn(),
  getOrCreateCheckoutAttempt: vi.fn(),
  bindCheckoutAttemptCustomerId: vi.fn(),
  claimCheckoutAttempt: vi.fn(),
  persistCheckoutSession: vi.fn(),
  markCheckoutAttemptReconciliationRequired: vi.fn(),
  findCheckoutAttemptById: vi.fn(),
  stripeCustomerCreate: vi.fn(),
  checkoutSessionCreate: vi.fn(),
  checkoutSessionRetrieve: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: mocks.requestHeaders }));
vi.mock("@/lib/billing/authorization", () => ({
  requireBillingActor: mocks.requireBillingActor,
  getTrustedBillingOrigin: mocks.getTrustedBillingOrigin,
}));
vi.mock("@/lib/billing/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/billing/repository")>();
  return {
    ...actual,
    createBillingRepository: () => ({
    findStripeCustomerIdForOrganization: mocks.findStripeCustomerIdForOrganization,
    findOrganizationIdByStripeCustomerId: mocks.findOrganizationIdByStripeCustomerId,
    associateStripeCustomerId: mocks.associateStripeCustomerId,
    getOrCreateCheckoutAttempt: mocks.getOrCreateCheckoutAttempt,
    bindCheckoutAttemptCustomerId: mocks.bindCheckoutAttemptCustomerId,
    claimCheckoutAttempt: mocks.claimCheckoutAttempt,
    persistCheckoutSession: mocks.persistCheckoutSession,
    markCheckoutAttemptReconciliationRequired: mocks.markCheckoutAttemptReconciliationRequired,
    findCheckoutAttemptById: mocks.findCheckoutAttemptById,
    }),
  };
});
vi.mock("@/lib/stripe", () => ({
  stripe: {
    customers: { create: mocks.stripeCustomerCreate },
    checkout: { sessions: { create: mocks.checkoutSessionCreate, retrieve: mocks.checkoutSessionRetrieve } },
  },
}));

import { POST } from "@/app/api/checkout-sessions/route";
import { stripe } from "@/lib/stripe";

const actor = {
  userId: "verified-user",
  email: "owner@example.test",
  name: "Verified Owner",
  role: "OWNER" as const,
  organizationId: "org-verified",
};

const keyA = "8a3e86e4-598f-48d3-a64f-0dff6f454910";
const keyB = "8a3e86e4-598f-48d3-a64f-0dff6f454911";

function request(body: Record<string, unknown> = {}, key = keyA) {
  return new Request("https://app.test/api/checkout-sessions", {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": key },
    body: JSON.stringify({ planId: "plan-pro", billingCycle: "monthly", ...body }),
  });
}

async function responseBody(response: Response) {
  return response.json() as Promise<Record<string, unknown>>;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("STRIPE_PRICE_PRO_MONTHLY", "price-pro-monthly");
  vi.stubEnv("BETTER_AUTH_URL", "https://app.test");
  mocks.requireBillingActor.mockResolvedValue({ ok: true, actor });
  mocks.getTrustedBillingOrigin.mockImplementation((origin: string | null) =>
    origin === null || origin === "https://app.test" ? "https://app.test" : null,
  );
  mocks.requestHeaders.mockResolvedValue(new Headers({ origin: "https://app.test" }));
  mocks.findStripeCustomerIdForOrganization.mockResolvedValue(null);
  mocks.findOrganizationIdByStripeCustomerId.mockResolvedValue("org-verified");
  mocks.associateStripeCustomerId.mockResolvedValue("cus-created");
  mocks.getOrCreateCheckoutAttempt.mockImplementation(async (organizationId: string, input: Record<string, unknown>) => ({
    id: input.requestKey,
    organizationId,
    requestKey: input.requestKey,
    requestFingerprint: input.requestFingerprint,
    planId: input.planId,
    billingCycle: input.billingCycle,
    stripePriceId: input.stripePriceId,
    stripeCustomerId: null,
    stripeCheckoutSessionId: null,
    status: "SESSION_CREATING",
  }));
  mocks.bindCheckoutAttemptCustomerId.mockResolvedValue({});
  mocks.claimCheckoutAttempt.mockResolvedValue({ attempt: {}, leaseExpiresAt: "2026-12-29T00:00:30.000Z" });
  mocks.persistCheckoutSession.mockResolvedValue({});
  mocks.stripeCustomerCreate.mockResolvedValue({ id: "cus-created" });
  mocks.checkoutSessionCreate.mockResolvedValue({ id: "cs-created", url: "https://stripe.test/checkout" });
  mocks.checkoutSessionRetrieve.mockResolvedValue({ id: "cs-created", url: "https://stripe.test/checkout", customer: "cus-created" });
});

afterEach(() => vi.unstubAllEnvs());

describe("persistent Stripe customer checkout", () => {
  it("reuses an existing customer only after repository ownership verification", async () => {
    mocks.findStripeCustomerIdForOrganization.mockResolvedValue("cus-existing");
    mocks.findOrganizationIdByStripeCustomerId.mockResolvedValue("org-verified");

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(mocks.findStripeCustomerIdForOrganization).toHaveBeenCalledWith("org-verified");
    expect(mocks.findOrganizationIdByStripeCustomerId).toHaveBeenCalledWith("cus-existing");
    expect(mocks.stripeCustomerCreate).not.toHaveBeenCalled();
    expect(mocks.associateStripeCustomerId).not.toHaveBeenCalled();
    expect(mocks.checkoutSessionCreate).toHaveBeenCalledWith(
      expect.objectContaining({ customer: "cus-existing" }),
      expect.objectContaining({ idempotencyKey: `stockpilot-checkout-session-v1-${keyA}` }),
    );
  });

  it("creates and persists a new customer with stable idempotency and consistent metadata", async () => {
    const response = await POST(request({
      organizationId: "org-forged",
      customerId: "cus-forged",
      userId: "forged-user",
    }));

    expect(response.status).toBe(200);
    expect(mocks.stripeCustomerCreate).toHaveBeenCalledWith(
      { metadata: { organizationId: "org-verified" } },
      { idempotencyKey: "stockpilot-org-customer-v1-org-verified" },
    );
    expect(mocks.associateStripeCustomerId).toHaveBeenCalledWith("org-verified", "cus-created");
    const checkout = vi.mocked(stripe.checkout.sessions.create).mock.calls[0]?.[0];
    if (!checkout) throw new Error("Checkout session parameters were not recorded.");
    expect(checkout.customer).toBe("cus-created");
    expect(checkout.metadata?.organizationId).toBe("org-verified");
    expect(checkout.subscription_data?.metadata?.organizationId).toBe("org-verified");
    expect(checkout.metadata).toEqual(checkout.subscription_data?.metadata);
    expect(mocks.getOrCreateCheckoutAttempt).toHaveBeenCalledWith("org-verified", expect.objectContaining({
      requestKey: keyA,
      planId: "plan-pro",
      billingCycle: "monthly",
      stripePriceId: "price-pro-monthly",
      requestFingerprint: expect.any(String),
    }));
    expect(mocks.checkoutSessionCreate).toHaveBeenCalledWith(
      expect.any(Object),
      { idempotencyKey: `stockpilot-checkout-session-v1-${keyA}` },
    );
  });

  it("uses the same idempotency key for retries for one organization", async () => {
    await POST(request());
    await POST(request());

    const keys = vi.mocked(stripe.customers.create).mock.calls.map((call) => call[1]?.idempotencyKey);
    expect(keys).toEqual([
      "stockpilot-org-customer-v1-org-verified",
      "stockpilot-org-customer-v1-org-verified",
    ]);
  });

  it("does not create a checkout session when Stripe customer creation fails", async () => {
    mocks.stripeCustomerCreate.mockRejectedValue(new Error("Stripe unavailable"));

    const response = await POST(request());

    expect(response.status).toBe(502);
    expect(await responseBody(response)).toMatchObject({ error: "Unable to create Stripe customer." });
    expect(mocks.associateStripeCustomerId).not.toHaveBeenCalled();
    expect(mocks.checkoutSessionCreate).not.toHaveBeenCalled();
  });

  it("does not proceed when Stripe succeeds but mapping persistence fails", async () => {
    mocks.associateStripeCustomerId.mockRejectedValue(new Error("unique conflict"));

    const response = await POST(request());

    expect(response.status).toBe(500);
    expect(await responseBody(response)).toMatchObject({
      error: "Unable to persist the Stripe customer mapping.",
    });
    expect(mocks.stripeCustomerCreate).toHaveBeenCalledOnce();
    expect(mocks.checkoutSessionCreate).not.toHaveBeenCalled();
  });

  it("rejects an existing customer mapping owned by another organization", async () => {
    mocks.findStripeCustomerIdForOrganization.mockResolvedValue("cus-other");
    mocks.findOrganizationIdByStripeCustomerId.mockResolvedValue("org-other");

    const response = await POST(request());

    expect(response.status).toBe(409);
    expect(mocks.stripeCustomerCreate).not.toHaveBeenCalled();
    expect(mocks.associateStripeCustomerId).not.toHaveBeenCalled();
    expect(mocks.checkoutSessionCreate).not.toHaveBeenCalled();
  });

  it("rejects missing and malformed idempotency keys before billing work", async () => {
    const missing = await POST(new Request("https://app.test/api/checkout-sessions", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ planId: "plan-pro", billingCycle: "monthly" }),
    }));
    expect(missing.status).toBe(400);
    const malformed = await POST(request({}, "not-a-uuid"));
    expect(malformed.status).toBe(400);
    expect(mocks.getOrCreateCheckoutAttempt).not.toHaveBeenCalled();
  });

  it("returns the original session for a same-key retry without creating another", async () => {
    mocks.getOrCreateCheckoutAttempt.mockResolvedValueOnce({
      id: keyA, status: "SESSION_CREATED", stripeCheckoutSessionId: "cs-created",
      stripeCustomerId: "cus-existing", organizationId: "org-verified",
    });
    mocks.checkoutSessionRetrieve.mockResolvedValue({
      id: "cs-created", url: "https://stripe.test/checkout", customer: "cus-existing",
    });
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await responseBody(response)).toEqual({ url: "https://stripe.test/checkout", sessionId: "cs-created" });
    expect(mocks.checkoutSessionCreate).not.toHaveBeenCalled();
  });

  it("uses a different request key for a deliberately new checkout attempt", async () => {
    await POST(request());
    vi.clearAllMocks();
    vi.stubEnv("STRIPE_PRICE_PRO_MONTHLY", "price-pro-monthly");
    mocks.requireBillingActor.mockResolvedValue({ ok: true, actor });
    mocks.getTrustedBillingOrigin.mockReturnValue("https://app.test");
    mocks.requestHeaders.mockResolvedValue(new Headers({ origin: "https://app.test" }));
    mocks.getOrCreateCheckoutAttempt.mockImplementation(async (organizationId: string, input: Record<string, unknown>) => ({
      id: input.requestKey, organizationId, requestKey: input.requestKey,
      requestFingerprint: input.requestFingerprint, planId: input.planId,
      billingCycle: input.billingCycle, stripePriceId: input.stripePriceId,
      stripeCustomerId: null, stripeCheckoutSessionId: null, status: "SESSION_CREATING",
    }));
    mocks.findStripeCustomerIdForOrganization.mockResolvedValue("cus-existing");
    mocks.findOrganizationIdByStripeCustomerId.mockResolvedValue("org-verified");
    mocks.bindCheckoutAttemptCustomerId.mockResolvedValue({});
    mocks.claimCheckoutAttempt.mockResolvedValue({ attempt: {}, leaseExpiresAt: "2026-12-29T00:00:30.000Z" });
    mocks.persistCheckoutSession.mockResolvedValue({});
    mocks.checkoutSessionCreate.mockResolvedValue({ id: "cs-new", url: "https://stripe.test/new" });
    const response = await POST(request({}, keyB));
    expect(response.status).toBe(200);
    expect(mocks.getOrCreateCheckoutAttempt).toHaveBeenCalledWith("org-verified", expect.objectContaining({ requestKey: keyB }));
  });

  it("isolates attempt lookup to the authenticated organization and uses the trusted price", async () => {
    await POST(request({ organizationId: "attacker", userId: "forged", priceId: "price-attacker" }));
    expect(mocks.getOrCreateCheckoutAttempt).toHaveBeenCalledWith("org-verified", expect.objectContaining({ stripePriceId: "price-pro-monthly" }));

    mocks.requireBillingActor.mockResolvedValue({
      ok: true,
      actor: { ...actor, organizationId: "org-other" },
    });
    await POST(request());
    expect(mocks.getOrCreateCheckoutAttempt).toHaveBeenLastCalledWith(
      "org-other",
      expect.objectContaining({ requestKey: keyA, stripePriceId: "price-pro-monthly" }),
    );
  });

  it("blocks a second live intent and gates an uncertain Stripe outcome for reconciliation", async () => {
    const repositoryError = new (await import("@/lib/billing/repository")).BillingRepositoryError(
      "CHECKOUT_ATTEMPT_ACTIVE",
      "An active checkout exists.",
    );
    mocks.getOrCreateCheckoutAttempt.mockRejectedValueOnce(repositoryError);
    const active = await POST(request({}, keyB));
    expect(active.status).toBe(409);
    expect(mocks.stripeCustomerCreate).not.toHaveBeenCalled();

    mocks.getOrCreateCheckoutAttempt.mockImplementationOnce(async (organizationId: string, input: Record<string, unknown>) => ({
      id: input.requestKey, organizationId, requestKey: input.requestKey,
      requestFingerprint: input.requestFingerprint, planId: input.planId,
      billingCycle: input.billingCycle, stripePriceId: input.stripePriceId,
      stripeCustomerId: null, stripeCheckoutSessionId: null, status: "SESSION_CREATING",
    }));
    mocks.findStripeCustomerIdForOrganization.mockResolvedValue("cus-existing");
    mocks.findOrganizationIdByStripeCustomerId.mockResolvedValue("org-verified");
    mocks.bindCheckoutAttemptCustomerId.mockResolvedValue({});
    mocks.claimCheckoutAttempt.mockResolvedValue({ attempt: {}, leaseExpiresAt: "2026-12-29T00:00:30.000Z" });
    mocks.checkoutSessionCreate.mockRejectedValueOnce(new Error("network outcome uncertain"));
    const uncertain = await POST(request({}, keyB));
    expect(uncertain.status).toBe(503);
    expect(mocks.markCheckoutAttemptReconciliationRequired).toHaveBeenCalledWith(
      "org-verified", keyB, "2026-12-29T00:00:30.000Z",
    );
  });

  it("keeps OWNER authorization and canonical origin rejection ahead of customer work", async () => {
    mocks.requireBillingActor.mockResolvedValue({ ok: false, status: 403, error: "Forbidden" });
    const unauthorized = await POST(request());
    expect(unauthorized.status).toBe(403);
    expect(mocks.findStripeCustomerIdForOrganization).not.toHaveBeenCalled();

    vi.resetAllMocks();
    vi.stubEnv("STRIPE_PRICE_PRO_MONTHLY", "price-pro-monthly");
    mocks.requireBillingActor.mockResolvedValue({ ok: true, actor });
    mocks.getTrustedBillingOrigin.mockReturnValue(null);
    mocks.requestHeaders.mockResolvedValue(new Headers({ origin: "https://attacker.test" }));

    const untrustedOrigin = await POST(request());
    expect(untrustedOrigin.status).toBe(400);
    expect(mocks.findStripeCustomerIdForOrganization).not.toHaveBeenCalled();
    expect(mocks.stripeCustomerCreate).not.toHaveBeenCalled();
    expect(mocks.checkoutSessionCreate).not.toHaveBeenCalled();
  });
});
