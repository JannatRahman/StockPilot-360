import "server-only";

import Stripe from "stripe";
import { ServiceUnavailableError } from "../server/shared/errors/app-error.ts";

let cachedStripeClient: Stripe | null = null;
let cachedStripeKey: string | null = null;

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

/**
 * Lazily initializes the Stripe SDK so missing credentials never break app startup.
 */
export function getStripeClient(): Stripe {
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!stripeSecretKey) {
    throw new ServiceUnavailableError(
      "Billing is unavailable because Stripe credentials are not configured.",
    );
  }

  if (!cachedStripeClient || cachedStripeKey !== stripeSecretKey) {
    cachedStripeClient = new Stripe(stripeSecretKey);
    cachedStripeKey = stripeSecretKey;
  }

  return cachedStripeClient;
}
