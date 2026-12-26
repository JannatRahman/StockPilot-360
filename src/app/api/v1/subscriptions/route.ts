import { NextResponse } from "next/server";
import { getStripeClient } from "@/lib/stripe";
import { ServiceUnavailableError } from "@/server/shared/errors/app-error";
import { requireBillingActor } from "@/lib/billing/authorization";
import {
  getStripePriceIdForPlan,
  getTrustedPlan,
  type BillingCycle,
} from "@/lib/billing/plans";
import {
  getOrgPayments,
  getOrgSubscription,
  upsertOrgSubscription,
} from "@/lib/billing/store";

export async function GET(): Promise<NextResponse> {
  const authCheck = await requireBillingActor();
  if (!authCheck.ok) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }
  const { actor } = authCheck;

  const subscription = getOrgSubscription(actor.organizationId);
  const payments = getOrgPayments(actor.organizationId);

  return NextResponse.json({
    subscription,
    payments,
    organizationId: actor.organizationId,
  });
}

export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    const authCheck = await requireBillingActor();
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }
    const { actor } = authCheck;

    const body = (await request.json().catch(() => ({}))) as {
      action?: "cancel_at_period_end" | "reactivate" | "change_plan";
      planId?: string;
      billingCycle?: BillingCycle;
    };

    const current = getOrgSubscription(actor.organizationId);

    if (body.action === "cancel_at_period_end" || body.action === "reactivate") {
      const cancelAtPeriodEnd = body.action === "cancel_at_period_end";

      if (current.stripeSubscriptionId) {
        const stripe = getStripeClient();
        await stripe.subscriptions.update(current.stripeSubscriptionId, {
          cancel_at_period_end: cancelAtPeriodEnd,
        });
      }

      const updated = upsertOrgSubscription(actor.organizationId, {
        cancelAtPeriodEnd,
        canceledAt: cancelAtPeriodEnd ? new Date().toISOString() : null,
      });

      return NextResponse.json({ subscription: updated });
    }

    if (body.action === "change_plan") {
      const planId = typeof body.planId === "string" ? body.planId : "";
      const billingCycle: BillingCycle =
        body.billingCycle === "annual" ? "annual" : "monthly";
      const plan = getTrustedPlan(planId);

      if (!plan) {
        return NextResponse.json({ error: "Invalid destination plan." }, { status: 400 });
      }

      if (!current.stripeSubscriptionId) {
        return NextResponse.json(
          {
            error:
              "No active Stripe subscription found. Please complete Stripe Checkout first.",
          },
          { status: 409 }
        );
      }

      const { priceId, envKey } = getStripePriceIdForPlan(plan.id, billingCycle);
      if (!priceId) {
        return NextResponse.json(
          {
            error: `Stripe Price ID not configured (${envKey ?? "unknown"}).`,
            missingEnvVar: envKey,
          },
          { status: 503 }
        );
      }

      const stripe = getStripeClient();
      const stripeSub = await stripe.subscriptions.retrieve(current.stripeSubscriptionId);
      const primaryItem = stripeSub.items.data[0];
      if (!primaryItem) {
        return NextResponse.json(
          { error: "Stripe subscription item not found." },
          { status: 400 }
        );
      }

      const updatedStripeSub = await stripe.subscriptions.update(
        current.stripeSubscriptionId,
        {
          items: [{ id: primaryItem.id, price: priceId }],
          proration_behavior: "create_prorations",
          metadata: {
            organizationId: actor.organizationId,
            planId: plan.id,
            billingCycle,
          },
        }
      );

      const updated = upsertOrgSubscription(actor.organizationId, {
        planId: plan.id,
        planName: plan.name,
        billingCycle,
        stripePriceId: priceId,
        status: updatedStripeSub.status as typeof current.status,
      });

      return NextResponse.json({ subscription: updated });
    }

    return NextResponse.json({ error: "Unsupported subscription action." }, { status: 400 });
  } catch (err: unknown) {
    if (err instanceof ServiceUnavailableError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const message =
      err instanceof Error ? err.message : "Failed to update subscription.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
