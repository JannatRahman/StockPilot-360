import { PERMISSIONS } from "@/lib/permissions";
import { getStripeClient } from "@/lib/stripe";
import { authorizeRequest } from "@/server/middleware/authorize";
import { parseJsonBody, v } from "@/server/middleware/validate-request";
import {
  BadRequestError,
  ServiceUnavailableError,
} from "@/server/shared/errors/app-error";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";

const checkoutSessionSchema = v.object({
  priceId: v.optional(v.string({ minLength: 1, maxLength: 200 })),
  successPath: v.optional(
    v.string({
      minLength: 1,
      maxLength: 200,
      pattern: /^\/(?!\/)/,
      patternMessage: "Redirect path must be a relative path starting with '/'.",
    }),
  ),
  cancelPath: v.optional(
    v.string({
      minLength: 1,
      maxLength: 200,
      pattern: /^\/(?!\/)/,
      patternMessage: "Redirect path must be a relative path starting with '/'.",
    }),
  ),
});

function resolveAppOrigin(request: Request): string {
  const configuredUrl = process.env.BETTER_AUTH_URL?.trim();
  if (configuredUrl) {
    try {
      return new URL(configuredUrl).origin;
    } catch {
      // Fall back to the request origin when BETTER_AUTH_URL is not a full URL.
    }
  }
  return new URL(request.url).origin;
}

export const POST = withErrorHandler(async (request: Request) => {
  const context = await authorizeRequest(PERMISSIONS.BILLING_MANAGE, {
    request,
  });

  const body = await parseJsonBody(request, checkoutSessionSchema);
  const priceId = body.priceId ?? process.env.STRIPE_DEFAULT_PRICE_ID?.trim();

  if (!priceId || priceId.includes("{{")) {
    throw new BadRequestError("A valid Stripe priceId is required.");
  }

  const stripe = getStripeClient();
  const origin = resolveAppOrigin(request);
  const successPath = body.successPath ?? "/dashboard/owner/subscription";
  const cancelPath = body.cancelPath ?? "/dashboard/owner/subscription";

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [
      {
        price: priceId,
        quantity: 1,
      },
    ],
    client_reference_id: context.organization.id,
    metadata: {
      organizationId: context.organization.id,
      userId: context.user.id,
    },
    success_url: `${origin}${successPath}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}${cancelPath}`,
  });

  if (!session.url) {
    throw new ServiceUnavailableError("Unable to create Stripe checkout session.");
  }

  return apiSuccess(
    {
      sessionId: session.id,
      url: session.url,
    },
    { status: 201 },
  );
});
