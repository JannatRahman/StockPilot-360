import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { stripe } from "@/lib/stripe";
import {
  getTrustedBillingOrigin,
  requireBillingActor,
} from "@/lib/billing/authorization";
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
    const origin = getTrustedBillingOrigin(headersList.get("origin"));
    if (!origin) {
      return NextResponse.json(
        { error: "Untrusted billing return URL origin." },
        { status: 400 },
      );
    }

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: orgSub.stripeCustomerId,
      return_url: `${origin}/dashboard/owner/subscription`,
    });

    return NextResponse.json({ url: portalSession.url });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to open Stripe billing portal.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
