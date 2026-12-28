import "server-only";

/** Retry only while Stripe is expected to retain idempotency results. */
export const CHECKOUT_STRIPE_IDEMPOTENCY_SAFE_RETRY_WINDOW_MS = 20 * 60 * 60 * 1000;

/** Stable across workers and retries; do not include the lease token. */
export function checkoutSessionIdempotencyKey(attemptId: string): string {
  const normalizedAttemptId = attemptId.trim();
  if (!normalizedAttemptId) throw new Error("Checkout attempt ID is required.");
  return `stockpilot-checkout-session-v1-${normalizedAttemptId}`;
}
