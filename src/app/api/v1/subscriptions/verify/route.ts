import { NextResponse } from "next/server";
import { getStripeClient } from "@/lib/stripe";
import { ServiceUnavailableError } from "@/server/shared/errors/app-error";
import { requireBillingActor } from "@/lib/billing/authorization";
import { getOrgSubscription } from "@/lib/billing/store";
import { getTrustedPlan } from "@/lib/billing/plans";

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
    if (sessionOrgId && sessionOrgId !== actor.organizationId) {
      return NextResponse.json(
        { error: "Forbidden: Checkout session does not belong to your organization." },
        { status: 403 }
      );
    }

    const persistedSub = getOrgSubscription(actor.organizationId);
    const planId = checkoutSession.metadata?.planId ?? persistedSub.planId;
    const plan = getTrustedPlan(planId);
    const stripeSubStatus =
      typeof checkoutSession.subscription === "object" &&
      checkoutSession.subscription !== null
        ? checkoutSession.subscription.status
        : null;

    const webhookSynced =
      persistedSub.stripeSubscriptionId !== null &&
      (persistedSub.status === "active" || persistedSub.status === "trialing");

    return NextResponse.json({
      verified:
        checkoutSession.payment_status === "paid" ||
        stripeSubStatus === "active" ||
        stripeSubStatus === "trialing",
      webhookSynced,
      paymentStatus: checkoutSession.payment_status,
      stripeSubscriptionStatus: stripeSubStatus,
      organizationId: actor.organizationId,
      organizationName: persistedSub.organizationName,
      planName: plan?.name ?? persistedSub.planName,
      billingCycle:
        checkoutSession.metadata?.billingCycle ?? persistedSub.billingCycle,
      persistedSubscription: persistedSub,
    });
  } catch (err: unknown) {
    if (err instanceof ServiceUnavailableError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const message =
      err instanceof Error ? err.message : "Unable to verify Stripe Checkout session.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
