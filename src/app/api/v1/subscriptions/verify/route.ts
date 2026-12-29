import { NextResponse } from "next/server";
import { getStripeClient } from "@/lib/stripe";
import { requireBillingActor } from "@/lib/billing/authorization";
import { createBillingRepository } from "@/lib/billing/repository";
import { getTrustedPlan } from "@/lib/billing/plans";

function stripeObjectId(value: string | { id: string } | null): string | null {
  return typeof value === "string" ? value : value?.id ?? null;
}

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const authCheck = await requireBillingActor();
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }
    const { actor } = authCheck;

    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("session_id")?.trim();
    if (!sessionId) {
      return NextResponse.json(
        { error: "Missing session_id parameter." },
        { status: 400 }
      );
    }

    const stripe = getStripeClient();
    const checkoutSession = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ["subscription"],
    });

    const sessionOrgId = checkoutSession.metadata?.organizationId;
    if (sessionOrgId !== actor.organizationId) {
      return NextResponse.json(
        { error: "Forbidden: Checkout session does not belong to your organization." },
        { status: 403 }
      );
    }

    const persistedSub = await createBillingRepository().findSubscriptionByOrganizationId(
      actor.organizationId,
    );
    if (!persistedSub) {
      return NextResponse.json(
        { error: "The organization subscription record is unavailable." },
        { status: 409 },
      );
    }
    const expectedCustomerId = persistedSub.stripeCustomerId;
    const sessionCustomerId = stripeObjectId(checkoutSession.customer);
    if (!expectedCustomerId) {
      return NextResponse.json(
        { error: "The organization Stripe customer binding is unavailable." },
        { status: 409 },
      );
    }
    if (sessionCustomerId !== expectedCustomerId) {
      return NextResponse.json(
        { error: "Checkout session does not match the organization billing customer." },
        { status: 403 },
      );
    }

    const subscriptionId = stripeObjectId(checkoutSession.subscription);
    let stripeSubscription =
      typeof checkoutSession.subscription === "object" &&
      checkoutSession.subscription !== null
        ? checkoutSession.subscription
        : null;
    if (subscriptionId && !stripeSubscription) {
      stripeSubscription = await stripe.subscriptions.retrieve(subscriptionId);
    }

    const planId = checkoutSession.metadata?.planId ?? persistedSub.planId;
    const plan = getTrustedPlan(planId);
    const stripeSubStatus = stripeSubscription?.status ?? null;
    const acceptedPaymentStatus =
      checkoutSession.payment_status === "paid" ||
      checkoutSession.payment_status === "no_payment_required";
    const subscriptionVerified =
      checkoutSession.mode === "subscription" &&
      checkoutSession.status === "complete" &&
      acceptedPaymentStatus &&
      stripeObjectId(stripeSubscription?.customer ?? null) === expectedCustomerId &&
      (stripeSubStatus === "active" || stripeSubStatus === "trialing");

    const webhookSynced =
      subscriptionVerified &&
      persistedSub.stripeSubscriptionId !== null &&
      persistedSub.stripeSubscriptionId === stripeSubscription?.id &&
      persistedSub.status === stripeSubStatus;

    let verificationMessage: string | null = null;
    if (checkoutSession.status !== "complete") {
      verificationMessage = "Stripe Checkout is not complete.";
    } else if (checkoutSession.mode !== "subscription") {
      verificationMessage = "This Checkout Session did not create a subscription.";
    } else if (!acceptedPaymentStatus) {
      verificationMessage = "Stripe reports that checkout payment is still pending.";
    } else if (!subscriptionId || !stripeSubscription) {
      verificationMessage = "Stripe has not created a subscription for this session.";
    } else if (stripeSubStatus !== "active" && stripeSubStatus !== "trialing") {
      verificationMessage = `Stripe subscription status is ${stripeSubStatus}; only active or trialing subscriptions are confirmed.`;
    } else if (stripeObjectId(stripeSubscription.customer) !== expectedCustomerId) {
      verificationMessage = "The Stripe subscription customer does not match this organization.";
    }

    return NextResponse.json({
      verified: subscriptionVerified,
      webhookSynced,
      verificationMessage,
      checkoutSessionStatus: checkoutSession.status,
      paymentStatus: checkoutSession.payment_status,
      stripeSubscriptionStatus: stripeSubStatus,
      organizationId: actor.organizationId,
      organizationName: persistedSub.organizationName,
      planName: plan?.name ?? persistedSub.planName,
      billingCycle:
        checkoutSession.metadata?.billingCycle ?? persistedSub.billingCycle,
      persistedSubscription: persistedSub,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to verify Stripe Checkout session with Stripe." },
      { status: 500 },
    );
  }
}
