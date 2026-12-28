import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireBillingActor: vi.fn(),
  getTrustedBillingOrigin: vi.fn(),
  requestHeaders: vi.fn(),
  findStripeCustomerIdForOrganization: vi.fn(),
  findOrganizationIdByStripeCustomerId: vi.fn(),
  associateStripeCustomerId: vi.fn(),
  stripeCustomerCreate: vi.fn(),
  checkoutSessionCreate: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: mocks.requestHeaders }));
vi.mock("@/lib/billing/authorization", () => ({
  requireBillingActor: mocks.requireBillingActor,
  getTrustedBillingOrigin: mocks.getTrustedBillingOrigin,
}));
vi.mock("@/lib/billing/repository", () => ({
  createBillingRepository: () => ({
    findStripeCustomerIdForOrganization: mocks.findStripeCustomerIdForOrganization,
    findOrganizationIdByStripeCustomerId: mocks.findOrganizationIdByStripeCustomerId,
    associateStripeCustomerId: mocks.associateStripeCustomerId,
  }),
}));
vi.mock("@/lib/stripe", () => ({
  stripe: {
    customers: { create: mocks.stripeCustomerCreate },
    checkout: { sessions: { create: mocks.checkoutSessionCreate } },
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

function request(body: Record<string, unknown> = {}) {
  return new Request("https://app.test/api/checkout-sessions", {
    method: "POST",
    headers: { "content-type": "application/json" },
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
  mocks.stripeCustomerCreate.mockResolvedValue({ id: "cus-created" });
  mocks.checkoutSessionCreate.mockResolvedValue({ id: "cs-created", url: "https://stripe.test/checkout" });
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
