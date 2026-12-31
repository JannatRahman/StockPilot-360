import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  requestHeaders: vi.fn(),
  findMany: vi.fn(),
  findUnique: vi.fn(),
  getOrgSubscription: vi.fn(),
  findPersistedSubscription: vi.fn(),
  organizationStripeCustomerId: "cus-owner" as string | null,
  stripeClient: {
    customers: { create: vi.fn() },
    checkout: { sessions: { create: vi.fn(), retrieve: vi.fn() } },
    billingPortal: { sessions: { create: vi.fn() } },
    subscriptions: { update: vi.fn(), retrieve: vi.fn() },
    webhooks: { constructEvent: vi.fn() },
  },
}));

vi.mock("next/headers", () => ({ headers: mocks.requestHeaders }));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: mocks.getSession } },
}));
vi.mock("@/server/shared/database/prisma", () => ({
  getPrisma: () => ({
    membership: {
      findMany: mocks.findMany,
      findUnique: mocks.findUnique,
    },
    organizationSubscription: { findUnique: mocks.findPersistedSubscription },
    $queryRaw: vi.fn(async () => mocks.organizationStripeCustomerId
      ? [{ stripeCustomerId: mocks.organizationStripeCustomerId }]
      : []),
  }),
}));
vi.mock("@/lib/billing/store", () => ({
  getOrgSubscription: mocks.getOrgSubscription,
  getOrgPayments: vi.fn(() => []),
  upsertOrgSubscription: vi.fn(),
}));
vi.mock("@/lib/stripe", () => ({
  getStripeClient: () => mocks.stripeClient,
  stripe: mocks.stripeClient,
}));

import { POST as checkoutPost } from "@/app/api/checkout-sessions/route";
import {
  getTrustedBillingOrigin,
  requireBillingActor,
} from "@/lib/billing/authorization";
import { GET as subscriptionsGet, PATCH as subscriptionsPatch } from "@/app/api/v1/subscriptions/route";
import { POST as portalPost } from "@/app/api/v1/subscriptions/portal/route";
import { GET as verifyGet } from "@/app/api/v1/subscriptions/verify/route";
import { stripe } from "@/lib/stripe";

function setAuthenticatedSession(extraUserFields: Record<string, unknown> = {}) {
  mocks.getSession.mockResolvedValue({
    user: {
      id: "verified-user",
      email: "owner@example.test",
      name: "Verified Owner",
      ...extraUserFields,
    },
  });
}

function setMemberships(
  organizations: Array<{ organizationId: string; name?: string }>,
  actualRoles: string[] = ["OWNER"],
) {
  mocks.findMany.mockResolvedValue(
    organizations.map(({ organizationId, name = organizationId }) => ({
      organizationId,
      organization: { name },
    })),
  );
  mocks.findUnique.mockResolvedValue({
    id: "membership-1",
    organizationId: organizations[0]?.organizationId,
    userId: "verified-user",
    status: "ACTIVE",
    roles: actualRoles.map((key) => ({
      role: { key, permissions: [] },
    })),
  });
}

function setExpectedBillingCustomer(
  customerId: string | null = "cus-owner",
  persistedSubscriptionId: string | null = null,
  persistedStatus = "active",
) {
  mocks.organizationStripeCustomerId = customerId;
  mocks.findPersistedSubscription.mockResolvedValue({
    organizationId: "org-owner",
    planId: "plan-pro",
    status: persistedStatus.toUpperCase(),
    billingInterval: "MONTHLY",
    stripeCustomerId: customerId,
    stripeSubscriptionId: persistedSubscriptionId,
    stripePriceId: null,
    currentPeriodStart: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    canceledAt: null,
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    organization: { name: "Owner Org" },
  });
}

function setCheckoutVerificationSession(overrides: Record<string, unknown> = {}) {
  vi.mocked(stripe.checkout.sessions.retrieve).mockResolvedValue({
    id: "cs_owner",
    mode: "subscription",
    status: "complete",
    payment_status: "paid",
    customer: "cus-owner",
    metadata: {
      organizationId: "org-owner",
      planId: "plan-pro",
      billingCycle: "monthly",
    },
    subscription: {
      id: "sub-owner",
      status: "active",
      customer: "cus-owner",
    },
    ...overrides,
  } as never);
}

async function verifyForOwner(
  expectedCustomerId: string | null = "cus-owner",
  persistedSubscriptionId: string | null = null,
  persistedStatus = "active",
) {
  setAuthenticatedSession();
  setMemberships([{ organizationId: "org-owner" }], ["OWNER"]);
  setExpectedBillingCustomer(expectedCustomerId, persistedSubscriptionId, persistedStatus);
  return verifyGet(
    new Request("https://app.test/api/v1/subscriptions/verify?session_id=cs_owner"),
  );
}

function postRequest(url: string, body: unknown = {}) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  mocks.getSession.mockReset();
  mocks.requestHeaders.mockReset();
  mocks.findMany.mockReset();
  mocks.findUnique.mockReset();
  mocks.getOrgSubscription.mockReset();
  mocks.findPersistedSubscription.mockResolvedValue({
    organizationId: "org-owner",
    planId: "plan-pro",
    status: "ACTIVE",
    billingCycle: "MONTHLY",
    stripeCustomerId: "cus-owner",
    stripeSubscriptionId: null,
    stripePriceId: null,
    currentPeriodStart: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    canceledAt: null,
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    organization: { name: "Owner Org" },
  });
  vi.mocked(stripe.checkout.sessions.retrieve).mockReset();
  vi.mocked(stripe.subscriptions.retrieve).mockReset();
  mocks.requestHeaders.mockResolvedValue(new Headers());
  setExpectedBillingCustomer();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("requireBillingActor", () => {
  it("rejects an unauthenticated request even with a forged owner Referer", async () => {
    mocks.getSession.mockResolvedValue(null);
    mocks.requestHeaders.mockResolvedValue(
      new Headers({ referer: "https://attacker.test/dashboard/owner" }),
    );

    await expect(requireBillingActor()).resolves.toMatchObject({
      ok: false,
      status: 401,
    });
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("allows one active database OWNER membership and ignores session role/org fields", async () => {
    setAuthenticatedSession({ role: "viewer-auditor", organizationId: "forged-org" });
    setMemberships([{ organizationId: "org-owner" }], ["OWNER"]);

    await expect(requireBillingActor()).resolves.toMatchObject({
      ok: true,
      actor: {
        userId: "verified-user",
        organizationId: "org-owner",
        role: "OWNER",
      },
    });
    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "verified-user", status: "ACTIVE" },
      }),
    );
    expect(mocks.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId_userId: {
            organizationId: "org-owner",
            userId: "verified-user",
          },
        },
      }),
    );
  });

  it("does not let a forged session OWNER role override an active non-owner membership", async () => {
    setAuthenticatedSession({ role: "ORGANIZATION_OWNER", organizationId: "org-other" });
    setMemberships([{ organizationId: "org-member" }], ["SALES_MANAGER"]);

    await expect(requireBillingActor()).resolves.toMatchObject({
      ok: false,
      status: 403,
    });
  });

  it("rejects inactive or missing memberships", async () => {
    setAuthenticatedSession({ role: "OWNER", organizationId: "org-owner" });
    mocks.findMany.mockResolvedValue([]);

    await expect(requireBillingActor()).resolves.toMatchObject({
      ok: false,
      status: 403,
    });
    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "verified-user", status: "ACTIVE" } }),
    );
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("fails closed rather than selecting among multiple active memberships", async () => {
    setAuthenticatedSession({ role: "OWNER", organizationId: "org-forged" });
    setMemberships([
      { organizationId: "org-a", name: "Alpha" },
      { organizationId: "org-b", name: "Beta" },
    ]);

    await expect(requireBillingActor()).resolves.toMatchObject({
      ok: false,
      status: 403,
      error: expect.stringContaining("selection is required"),
    });
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("does not treat an organization-scoped SUPER_ADMIN key as platform authorization", async () => {
    setAuthenticatedSession({ role: "SUPER_ADMIN", organizationId: "org-owner" });
    setMemberships([{ organizationId: "org-owner" }], ["SUPER_ADMIN"]);

    await expect(requireBillingActor()).resolves.toMatchObject({
      ok: false,
      status: 403,
    });
  });
});

describe("billing route authorization", () => {
  const routeCases = [
    ["checkout creation", () => checkoutPost(postRequest("https://app.test/api/checkout-sessions"))],
    ["subscription read", () => subscriptionsGet()],
    ["subscription mutation", () => subscriptionsPatch(postRequest("https://app.test/api/v1/subscriptions"))],
    ["billing portal", () => portalPost()],
    ["checkout verification", () => verifyGet(new Request("https://app.test/api/v1/subscriptions/verify?session_id=cs_fake"))],
  ] as const;

  it.each(routeCases)("rejects unauthenticated %s requests despite a forged Referer", async (_name, invoke) => {
    mocks.getSession.mockResolvedValue(null);
    mocks.requestHeaders.mockResolvedValue(
      new Headers({ referer: "https://attacker.test/dashboard/owner" }),
    );

    expect((await invoke()).status).toBe(401);
  });

  it.each(routeCases)("rejects forged owner claims for %s when the database role is not OWNER", async (_name, invoke) => {
    setAuthenticatedSession({ role: "OWNER", organizationId: "org-forged" });
    setMemberships([{ organizationId: "org-real" }], ["VIEWER"]);

    expect((await invoke()).status).toBe(403);
  });

  it("rejects an untrusted Origin before creating a checkout session", async () => {
    setAuthenticatedSession();
    setMemberships([{ organizationId: "org-owner" }], ["OWNER"]);
    mocks.requestHeaders.mockResolvedValue(
      new Headers({ origin: "https://attacker.example" }),
    );
    vi.stubEnv("BETTER_AUTH_URL", "https://stockpilot.example");

    const response = await checkoutPost(
      postRequest("https://stockpilot.example/api/checkout-sessions"),
    );
    expect(response.status).toBe(400);
  });

  it.each([
    ["paid one-time payment", { mode: "payment" }],
    ["missing subscription reference", { subscription: null }],
    ["open checkout", { status: "open" }],
    ["expired checkout", { status: "expired" }],
    ["unknown checkout status", { status: null }],
    ["unpaid session", { payment_status: "unpaid" }],
    ["unexpected payment status", { payment_status: "refunded" }],
    ["incomplete subscription", { subscription: { id: "sub-owner", status: "incomplete", customer: "cus-owner" } }],
    ["canceled subscription", { subscription: { id: "sub-owner", status: "canceled", customer: "cus-owner" } }],
    ["past due subscription", { subscription: { id: "sub-owner", status: "past_due", customer: "cus-owner" } }],
    ["paused subscription", { subscription: { id: "sub-owner", status: "paused", customer: "cus-owner" } }],
  ] as const)("does not verify a %s", async (_name, overrides) => {
    setCheckoutVerificationSession(overrides);

    const response = await verifyForOwner();
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(payload.verified).not.toBe(true);
  });

  it.each([
    ["active", "paid"],
    ["trialing", "no_payment_required"],
  ] as const)("verifies a completed %s subscription", async (status, paymentStatus) => {
    setCheckoutVerificationSession({
      payment_status: paymentStatus,
      subscription: { id: "sub-owner", status, customer: "cus-owner" },
    });

    const response = await verifyForOwner();
    await expect(response.json()).resolves.toMatchObject({
      verified: true,
      stripeSubscriptionStatus: status,
      checkoutSessionStatus: "complete",
    });
  });

  it.each([
    ["missing", null],
    ["mismatched", { organizationId: "org-other" }],
  ] as const)("rejects %s organization metadata", async (_name, metadata) => {
    setCheckoutVerificationSession({ metadata });
    const response = await verifyForOwner();
    expect(response.status).toBe(403);
    expect((await response.json()).verified).not.toBe(true);
  });

  it("rejects a Checkout Session tied to another Stripe customer", async () => {
    setCheckoutVerificationSession({ customer: "cus-other" });
    const response = await verifyForOwner();
    expect(response.status).toBe(403);
    expect((await response.json()).verified).not.toBe(true);
  });

  it("fails closed when the expected Stripe customer binding is unavailable", async () => {
    setCheckoutVerificationSession();
    const response = await verifyForOwner(null);
    expect(response.status).toBe(409);
    expect((await response.json()).verified).not.toBe(true);
  });

  it("rejects a subscription tied to another Stripe customer", async () => {
    setCheckoutVerificationSession({
      subscription: { id: "sub-owner", status: "active", customer: "cus-other" },
    });
    const response = await verifyForOwner();
    expect(response.status).toBe(200);
    expect((await response.json()).verified).not.toBe(true);
  });

  it("accepts expanded Stripe Customer objects for the session and subscription", async () => {
    setCheckoutVerificationSession({
      customer: { id: "cus-owner" },
      subscription: {
        id: "sub-owner",
        status: "active",
        customer: { id: "cus-owner" },
      },
    });
    const response = await verifyForOwner();
    await expect(response.json()).resolves.toMatchObject({ verified: true });
  });

  it("does not report webhook sync for a different persisted subscription", async () => {
    setCheckoutVerificationSession();
    const response = await verifyForOwner("cus-owner", "sub-other", "active");
    await expect(response.json()).resolves.toMatchObject({
      verified: true,
      webhookSynced: false,
    });
  });

  it("does not report webhook sync when the persisted status differs from Stripe", async () => {
    setCheckoutVerificationSession();
    const response = await verifyForOwner("cus-owner", "sub-owner", "trialing");
    await expect(response.json()).resolves.toMatchObject({
      verified: true,
      webhookSynced: false,
    });
  });

  it("does not verify when Checkout Session retrieval fails", async () => {
    setAuthenticatedSession();
    setMemberships([{ organizationId: "org-owner" }], ["OWNER"]);
    vi.mocked(stripe.checkout.sessions.retrieve).mockRejectedValue(new Error("secret Stripe detail"));

    const response = await verifyForOwner();
    expect(response.status).toBe(500);
    expect((await response.json()).error).not.toContain("secret Stripe detail");
  });

  it("does not verify when subscription retrieval fails", async () => {
    setCheckoutVerificationSession({ subscription: "sub-owner" });
    vi.mocked(stripe.subscriptions.retrieve).mockRejectedValue(new Error("secret Stripe detail"));

    const response = await verifyForOwner();
    expect(response.status).toBe(500);
    expect((await response.json()).verified).not.toBe(true);
  });
});

describe("Stripe return origin validation", () => {
  it("uses the configured origin when the request origin is absent", () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://stockpilot.example/app");
    expect(getTrustedBillingOrigin(null)).toBe("https://stockpilot.example");
  });

  it("accepts only the configured origin and returns its canonical origin", () => {
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    expect(getTrustedBillingOrigin("http://localhost:3000/attacker-path")).toBe(
      "http://localhost:3000",
    );
    expect(getTrustedBillingOrigin("https://attacker.example")).toBeNull();
    expect(getTrustedBillingOrigin("https://stockpilot.example.evil.test")).toBeNull();
    expect(getTrustedBillingOrigin("not a URL")).toBeNull();
  });

  it("does not fall back to localhost in production when BETTER_AUTH_URL is absent", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BETTER_AUTH_URL", "");
    expect(getTrustedBillingOrigin(null)).toBeNull();
  });
});
