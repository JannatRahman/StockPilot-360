import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripeClient } from "@/lib/stripe";
import { ServiceUnavailableError } from "@/server/shared/errors/app-error";
import {
  getTrustedPlan,
  resolvePlanFromStripePriceId,
  type BillingCycle,
} from "@/lib/billing/plans";
import {
  findOrganizationIdByStripeIds,
  hasProcessedStripeEvent,
  markStripeEventProcessed,
  recordOrgPayment,
  upsertOrgSubscription,
  type PersistedSubscriptionStatus,
} from "@/lib/billing/store";

function toIsoFromUnix(ts?: number | null): string | null {
  return typeof ts === "number" ? new Date(ts * 1000).toISOString() : null;
}

function mapStripeStatus(status: Stripe.Subscription.Status): PersistedSubscriptionStatus {
  switch (status) {
    case "active":
      return "active";
    case "trialing":
      return "trialing";
    case "past_due":
      return "past_due";
    case "unpaid":
      return "unpaid";
    case "canceled":
      return "canceled";
    case "incomplete":
      return "incomplete";
    case "incomplete_expired":
      return "incomplete_expired";
    default:
      return "incomplete";
  }
}

async function syncSubscriptionObject(sub: Stripe.Subscription): Promise<void> {
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const orgId =
    sub.metadata?.organizationId ||
    findOrganizationIdByStripeIds(customerId, sub.id);

  if (!orgId) return;

  const firstItem = sub.items.data[0];
  const priceId = firstItem?.price?.id ?? null;
  const resolved = resolvePlanFromStripePriceId(priceId);
  const planId = sub.metadata?.planId || resolved?.planId || "plan-pro";
  const plan = getTrustedPlan(planId);
  const billingCycle: BillingCycle =
    (sub.metadata?.billingCycle as BillingCycle | undefined) ||
    resolved?.billingCycle ||
    "monthly";

  const periodStart = firstItem?.current_period_start;
  const periodEnd = firstItem?.current_period_end;

  upsertOrgSubscription(orgId, {
    stripeCustomerId: customerId,
    stripeSubscriptionId: sub.id,
    stripePriceId: priceId,
    planId: plan?.id ?? planId,
    planName: plan?.name ?? "Pro",
    status: mapStripeStatus(sub.status),
    billingCycle,
    currentPeriodStart: toIsoFromUnix(periodStart),
    currentPeriodEnd: toIsoFromUnix(periodEnd),
    cancelAtPeriodEnd: sub.cancel_at_period_end,
    canceledAt: toIsoFromUnix(sub.canceled_at),
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json(
      { error: "STRIPE_WEBHOOK_SECRET is not configured on the server." },
      { status: 500 }
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Missing stripe-signature header." },
      { status: 400 }
    );
  }

  let stripe: Stripe;
  try {
    stripe = getStripeClient();
  } catch (err: unknown) {
    if (err instanceof ServiceUnavailableError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const message =
      err instanceof Error ? err.message : "Stripe client initialization failed.";
    return NextResponse.json({ error: message }, { status: 503 });
  }

  let event: Stripe.Event;
  try {
    const rawBody = await request.text();
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Invalid Stripe webhook signature.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (hasProcessedStripeEvent(event.id)) {
    return NextResponse.json({ received: true, deduplicated: true });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const orgId = session.metadata?.organizationId;
        const customerId =
          typeof session.customer === "string"
            ? session.customer
            : session.customer?.id ?? null;
        const subscriptionId =
          typeof session.subscription === "string"
            ? session.subscription
            : session.subscription?.id ?? null;

        if (orgId && subscriptionId) {
          const subscription = await stripe.subscriptions.retrieve(subscriptionId);
          await syncSubscriptionObject(subscription);
        } else if (orgId && customerId) {
          upsertOrgSubscription(orgId, { stripeCustomerId: customerId });
        }
        break;
      }

      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        await syncSubscriptionObject(sub);
        break;
      }

      case "invoice.paid":
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId =
          typeof invoice.customer === "string"
            ? invoice.customer
            : invoice.customer?.id ?? null;
        const subRef = invoice.parent?.subscription_details?.subscription;
        const subscriptionId =
          typeof subRef === "string" ? subRef : subRef?.id ?? null;

        const orgId = findOrganizationIdByStripeIds(customerId, subscriptionId);
        if (orgId && invoice.id) {
          recordOrgPayment({
            id: `spay-${invoice.id}`,
            organizationId: orgId,
            stripeInvoiceId: invoice.id,
            stripePaymentIntentId: null,
            amountCents:
              event.type === "invoice.paid"
                ? invoice.amount_paid
                : invoice.amount_due,
            currency: invoice.currency ?? "usd",
            status: event.type === "invoice.paid" ? "paid" : "failed",
            invoiceUrl: invoice.hosted_invoice_url ?? null,
            paidAt: new Date(
              (invoice.created || Math.floor(Date.now() / 1000)) * 1000
            ).toISOString(),
          });

          if (event.type === "invoice.payment_failed") {
            upsertOrgSubscription(orgId, { status: "past_due" });
          }
        }
        break;
      }

      default:
        break;
    }

    markStripeEventProcessed(event.id);
    return NextResponse.json({ received: true });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Webhook processing failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
