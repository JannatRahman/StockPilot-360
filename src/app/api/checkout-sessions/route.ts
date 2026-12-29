import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { stripe } from "@/lib/stripe";
import {
  getTrustedBillingOrigin,
  requireBillingActor,
} from "@/lib/billing/authorization";
import {
  checkoutSessionIdempotencyKey,
} from "@/lib/billing/checkout-policy";
import {
  getStripePriceIdForPlan,
  getTrustedPlan,
  type BillingCycle,
} from "@/lib/billing/plans";
import {
  BillingRepositoryError,
  createBillingRepository,
} from "@/lib/billing/repository";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CHECKOUT_ATTEMPT_LEASE_MS = 60_000;

function errorResponse(message: string, status: number): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

function retryableRepositoryStatus(error: BillingRepositoryError): number {
  switch (error.code) {
    case "CHECKOUT_ATTEMPT_ACTIVE":
    case "CHECKOUT_ATTEMPT_LEASE_UNAVAILABLE":
      return 409;
    case "CHECKOUT_ATTEMPT_CONFLICT":
    case "CHECKOUT_ATTEMPT_CUSTOMER_CONFLICT":
    case "STRIPE_MAPPING_CONFLICT":
    case "CHECKOUT_ATTEMPT_SESSION_CONFLICT":
      return 409;
    case "CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED":
      return 409;
    case "ORGANIZATION_NOT_FOUND":
      return 404;
    default:
      return 503;
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const authCheck = await requireBillingActor();
  if (!authCheck.ok) return errorResponse(authCheck.error, authCheck.status);

  const requestKey = request.headers.get("idempotency-key")?.trim() ?? "";
  if (!UUID_PATTERN.test(requestKey)) {
    return errorResponse(
      "A valid UUID Idempotency-Key is required. Reuse the key for retries of the same checkout intent.",
      400,
    );
  }

  const body = (await request.json().catch(() => null)) as
    | { planId?: unknown; billingCycle?: unknown }
    | null;
  const planId = typeof body?.planId === "string" ? body.planId.trim() : "";
  const billingCycle = body?.billingCycle;
  if (!planId || (billingCycle !== "monthly" && billingCycle !== "annual")) {
    return errorResponse("A valid planId and billingCycle are required.", 400);
  }
  const cycle = billingCycle as BillingCycle;

  const plan = getTrustedPlan(planId);
  if (!plan || plan.id === "plan-free") {
    return errorResponse("Invalid subscription plan selected.", 400);
  }
  const { priceId, envKey } = getStripePriceIdForPlan(plan.id, cycle);
  if (!priceId) {
    return errorResponse(
      `Stripe Price ID is not configured on the server (${envKey ?? "unknown"}).`,
      503,
    );
  }

  const headerList = await headers();
  const origin = getTrustedBillingOrigin(headerList.get("origin"));
  if (!origin) return errorResponse("Untrusted billing return URL origin.", 400);

  const actor = authCheck.actor;
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({
      organizationId: actor.organizationId,
      userId: actor.userId,
      planId: plan.id,
      billingCycle: cycle,
      stripePriceId: priceId,
    }))
    .digest("hex");
  const repository = createBillingRepository();

  try {
    const attempt = await repository.getOrCreateCheckoutAttempt(actor.organizationId, {
      requestKey,
      requestFingerprint: fingerprint,
      planId: plan.id,
      billingCycle: cycle,
      stripePriceId: priceId,
    });

    if (attempt.status === "SESSION_CREATED" && attempt.stripeCheckoutSessionId) {
      const existingSession = await stripe.checkout.sessions.retrieve(
        attempt.stripeCheckoutSessionId,
      );
      if (existingSession.customer !== attempt.stripeCustomerId || !existingSession.url) {
        return errorResponse("The existing checkout session could not be safely reused.", 503);
      }
      return NextResponse.json({ url: existingSession.url, sessionId: existingSession.id });
    }
    if (attempt.status !== "SESSION_CREATING" || attempt.stripeCheckoutSessionId) {
      return errorResponse("This checkout attempt cannot create another Stripe session.", 409);
    }

    let stripeCustomerId = await repository.findStripeCustomerIdForOrganization(
      actor.organizationId,
    );
    if (stripeCustomerId) {
      const mappedOrganizationId = await repository.findOrganizationIdByStripeCustomerId(
        stripeCustomerId,
      );
      if (mappedOrganizationId !== actor.organizationId) {
        return errorResponse("Stripe customer mapping does not belong to this organization.", 409);
      }
    } else {
      let customer;
      try {
        customer = await stripe.customers.create(
          { metadata: { organizationId: actor.organizationId } },
          { idempotencyKey: `stockpilot-org-customer-v1-${actor.organizationId}` },
        );
      } catch {
        return errorResponse("Unable to create Stripe customer.", 502);
      }
      if (!customer.id) return errorResponse("Stripe did not return a customer ID.", 502);
      stripeCustomerId = customer.id;
      try {
        await repository.associateStripeCustomerId(actor.organizationId, customer.id);
      } catch {
        return errorResponse("Unable to persist the Stripe customer mapping.", 500);
      }
    }

    if (!stripeCustomerId) {
      return errorResponse("The organization Stripe customer mapping is unavailable.", 503);
    }
    const customerId = stripeCustomerId;

    await repository.bindCheckoutAttemptCustomerId(
      actor.organizationId,
      attempt.id,
      customerId,
    );
    const claim = await repository.claimCheckoutAttempt(
      actor.organizationId,
      attempt.id,
      { leaseDurationMs: CHECKOUT_ATTEMPT_LEASE_MS },
    );

    let session;
    try {
      session = await stripe.checkout.sessions.create(
        {
          mode: "subscription",
          customer: customerId,
          line_items: [{ price: priceId, quantity: 1 }],
          allow_promotion_codes: false,
          client_reference_id: actor.organizationId,
          metadata: {
            organizationId: actor.organizationId,
            userId: actor.userId,
            planId: plan.id,
            billingCycle: cycle,
            checkoutAttemptId: attempt.id,
          },
          subscription_data: {
            metadata: {
              organizationId: actor.organizationId,
              userId: actor.userId,
              planId: plan.id,
              billingCycle: cycle,
              checkoutAttemptId: attempt.id,
            },
          },
          success_url: `${origin}/dashboard/billing/success?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}/dashboard/billing/cancel?plan=${encodeURIComponent(plan.id)}`,
        },
        { idempotencyKey: checkoutSessionIdempotencyKey(attempt.id) },
      );
    } catch {
      await repository.markCheckoutAttemptReconciliationRequired(
        actor.organizationId,
        attempt.id,
        claim.leaseExpiresAt,
      ).catch(() => null);
      return errorResponse(
        "Stripe checkout outcome is unresolved. This attempt is blocked pending reconciliation; do not start another checkout.",
        503,
      );
    }

    try {
      await repository.persistCheckoutSession(
        actor.organizationId,
        attempt.id,
        claim.leaseExpiresAt,
        session.id,
        session.expires_at ? new Date(session.expires_at * 1000).toISOString() : null,
      );
    } catch {
      await repository.markCheckoutAttemptReconciliationRequired(
        actor.organizationId,
        attempt.id,
        claim.leaseExpiresAt,
      ).catch(() => null);
      return errorResponse(
        "Stripe created a checkout session but its result could not be persisted. Reconciliation is required.",
        503,
      );
    }

    if (!session.url) {
      return errorResponse("Stripe did not return a checkout URL.", 502);
    }
    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (error) {
    if (error instanceof BillingRepositoryError) {
      return errorResponse(error.message, retryableRepositoryStatus(error));
    }
    return errorResponse("Unable to create Stripe Checkout session.", 503);
  }
}
