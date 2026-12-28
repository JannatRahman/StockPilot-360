# Organization Stripe customer mapping rollout

This migration backfills `Organization.stripeCustomerId` from the existing
`OrganizationSubscription.stripeCustomerId` values and keeps the old column
and unique index in place for compatibility.

The payment-to-organization consistency preflight has not been completed:
the shared PostgreSQL database was unreachable during the read-only check.
Do not treat this migration as data-verified or ready to apply until the
preflight is run successfully against the intended database and any conflicting
`SubscriptionPayment.stripeCustomerId` associations are reviewed.
