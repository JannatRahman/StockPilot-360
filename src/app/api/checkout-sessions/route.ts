import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { stripe } from "@/lib/stripe";
import {
  getTrustedBillingOrigin,
  requireBillingActor,
} from "@/lib/billing/authorization";
import {
  getStripePriceIdForPlan,
  getTrustedPlan,
  type BillingCycle,
} from "@/lib/billing/plans";
import { createBillingRepository } from "@/lib/billing/repository";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const authCheck = await requireBillingActor();
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }
    const { actor } = authCheck;

    const body = (await request.json().catch(() => ({}))) as {
      planId?: string;
      billingCycle?: BillingCycle;
    };

    const planId = typeof body.planId === "string" ? body.planId : "";
    const billingCycle: BillingCycle =
      body.billingCycle === "annual" ? "annual" : "monthly";

    const plan = getTrustedPlan(planId);
    if (!plan) {
      return NextResponse.json(
        { error: "Invalid subscription plan selected." },
        { status: 400 }
      );
    }

    if (plan.id === "plan-free") {
      return NextResponse.json(
        { error: "Free plan does not require Stripe Checkout." },
        { status: 400 }
      );
    }

    const { priceId, envKey } = getStripePriceIdForPlan(plan.id, billingCycle);
    if (!priceId) {
      return NextResponse.json(
        {
          error: `Stripe Price ID is not configured on the server (${envKey ?? "unknown"}). Set ${envKey} in .env to enable live checkout for ${plan.name} (${billingCycle}).`,
          missingEnvVar: envKey,
        },
        { status: 503 }
      );
    }

    const headersList = await headers();
    const origin = getTrustedBillingOrigin(headersList.get("origin"));
    if (!origin) {
      return NextResponse.json(
        { error: "Untrusted billing return URL origin." },
        { status: 400 },
      );
    }

    const billingRepository = createBillingRepository();
    let stripeCustomerId = await billingRepository.findStripeCustomerIdForOrganization(
      actor.organizationId,
    );

    if (stripeCustomerId) {
      const mappedOrganizationId = await billingRepository.findOrganizationIdByStripeCustomerId(
        stripeCustomerId,
      );
      if (mappedOrganizationId !== actor.organizationId) {
        return NextResponse.json(
          { error: "Stripe customer mapping does not belong to the authorized organization." },
          { status: 409 },
        );
      }
    } else {
      let customer: Awaited<ReturnType<typeof stripe.customers.create>>;
      try {
        customer = await stripe.customers.create(
          { metadata: { organizationId: actor.organizationId } },
          { idempotencyKey: `stockpilot-org-customer-v1-${actor.organizationId}` },
        );
      } catch {
        return NextResponse.json(
          { error: "Unable to create Stripe customer." },
          { status: 502 },
        );
      }

      if (!customer.id) {
        return NextResponse.json(
          { error: "Stripe did not return a customer ID." },
          { status: 502 },
        );
      }
      stripeCustomerId = customer.id;

      try {
        await billingRepository.associateStripeCustomerId(actor.organizationId, stripeCustomerId);
      } catch {
        return NextResponse.json(
          { error: "Unable to persist the Stripe customer mapping." },
          { status: 500 },
        );
      }
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: stripeCustomerId,
      line_items: [{ price: priceId, quantity: 1 }],
      allow_promotion_codes: false,
      metadata: {
        organizationId: actor.organizationId,
        userId: actor.userId,
        planId: plan.id,
        billingCycle,
      },
      subscription_data: {
        metadata: {
          organizationId: actor.organizationId,
          userId: actor.userId,
          planId: plan.id,
          billingCycle,
        },
      },
      success_url: `${origin}/dashboard/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/dashboard/billing/cancel?plan=${encodeURIComponent(plan.id)}`,
    });

    if (!session.url) {
      return NextResponse.json(
        { error: "Unable to create Stripe Checkout session URL." },
        { status: 500 }
      );
    }

    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (err: unknown) {
    return NextResponse.json({ error: "Failed to create checkout session." }, { status: 500 });
  }
}
