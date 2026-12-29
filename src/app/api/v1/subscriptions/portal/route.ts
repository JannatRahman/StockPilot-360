import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { stripe } from "@/lib/stripe";
import {
  getTrustedBillingOrigin,
  requireBillingActor,
} from "@/lib/billing/authorization";
import { createBillingRepository } from "@/lib/billing/repository";

export async function POST(): Promise<NextResponse> {
  const authCheck = await requireBillingActor();
  if (!authCheck.ok) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }
  const { actor } = authCheck;
  const requestHeaders = await headers();
  const origin = getTrustedBillingOrigin(requestHeaders.get("origin"));
  if (!origin) {
    return NextResponse.json({ error: "Untrusted billing return URL origin." }, { status: 400 });
  }

  try {
    const repository = createBillingRepository();
    const stripeCustomerId = await repository.findStripeCustomerIdForOrganization(actor.organizationId);
    if (!stripeCustomerId) {
      return NextResponse.json({ error: "No Stripe customer is linked to this organization yet." }, { status: 400 });
    }
    const mappedOrganizationId = await repository.findOrganizationIdByStripeCustomerId(stripeCustomerId);
    if (mappedOrganizationId !== actor.organizationId) {
      return NextResponse.json({ error: "Stripe customer mapping does not belong to this organization." }, { status: 409 });
    }
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: stripeCustomerId,
      return_url: `${origin}/dashboard/owner/subscription`,
    });
    return NextResponse.json({ url: portalSession.url });
  } catch {
    return NextResponse.json({ error: "Unable to open Stripe billing portal." }, { status: 503 });
  }
}
