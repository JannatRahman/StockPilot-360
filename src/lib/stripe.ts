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

function bindLazyStripeValue<T>(target: T): T {
  if (typeof target !== "object" || target === null) return target;
  return new Proxy(target as object, {
    get(current, property) {
      const value = Reflect.get(current, property, current) as unknown;
      if (typeof value === "function") return value.bind(current);
      return typeof value === "object" && value !== null
        ? bindLazyStripeValue(value)
        : value;
    },
  }) as T;
}

/** Compatibility view for existing Stripe imports, backed by the lazy singleton. */
export const stripe = new Proxy({} as Stripe, {
  get(_target, property) {
    const client = getStripeClient();
    const value = Reflect.get(client, property, client) as unknown;
    if (typeof value === "function") return value.bind(client);
    return typeof value === "object" && value !== null
      ? bindLazyStripeValue(value)
      : value;
  },
});
