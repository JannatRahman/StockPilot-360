-- Add a durable organization-owned Stripe customer mapping without creating
-- OrganizationSubscription rows for organizations that do not have one.
ALTER TABLE "Organization"
ADD COLUMN "stripeCustomerId" TEXT;

-- Preserve existing customer ownership where a subscription row already has
-- a Stripe customer ID. OrganizationSubscription.stripeCustomerId remains for
-- compatibility during the application rollout.
UPDATE "Organization" AS organization
SET "stripeCustomerId" = subscription."stripeCustomerId"
FROM "OrganizationSubscription" AS subscription
WHERE subscription."organizationId" = organization."id"
  AND subscription."stripeCustomerId" IS NOT NULL;

CREATE UNIQUE INDEX "Organization_stripeCustomerId_key"
ON "Organization"("stripeCustomerId");
