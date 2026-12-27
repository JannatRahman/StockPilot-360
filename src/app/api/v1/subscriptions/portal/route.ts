import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { getStripeClient } from "@/lib/stripe";
import { ServiceUnavailableError } from "@/server/shared/errors/app-error";
import { requireBillingActor } from "@/lib/billing/authorization";
import { getOrgSubscription } from "@/lib/billing/store";

export async function POST(): Promise<NextResponse> {
  try {
    const authCheck = await requireBillingActor();
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }
    const { actor } = authCheck;

    const orgSub = getOrgSubscription(actor.organizationId);
    if (!orgSub.stripeCustomerId) {
      return NextResponse.json(
        {
          error:
            "No Stripe customer is linked to this organization yet. Complete a subscription checkout first.",
        },
        { status: 400 }
      );
    }

    const headersList = await headers();
    const origin =
      headersList.get("origin") ||
      process.env.BETTER_AUTH_URL ||
      "http://localhost:3000";

    const stripe = getStripeClient();
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: orgSub.stripeCustomerId,
      return_url: `${origin}/dashboard/owner/subscription`,
    });

    return NextResponse.json({ url: portalSession.url });
  } catch (err: unknown) {
    if (err instanceof ServiceUnavailableError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const message =
      err instanceof Error ? err.message : "Failed to open Stripe billing portal.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
