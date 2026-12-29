-- Organization-owned Stripe mapping. The subscription table exists from the prior migration.
ALTER TABLE "Organization" ADD COLUMN "stripeCustomerId" TEXT;
UPDATE "Organization" AS organization
SET "stripeCustomerId" = subscription."stripeCustomerId"
FROM "OrganizationSubscription" AS subscription
WHERE subscription."organizationId" = organization."id"
  AND subscription."stripeCustomerId" IS NOT NULL;
CREATE UNIQUE INDEX "Organization_stripeCustomerId_key" ON "Organization"("stripeCustomerId");

-- Tenant-scoped target needed by subsequent invoice-allocation and return-item FKs.
-- GoodsReceivedNoteItem.id is its primary key, so this composite uniqueness cannot fail for existing rows.
CREATE UNIQUE INDEX "GoodsReceivedNoteItem_organizationId_id_key"
  ON "GoodsReceivedNoteItem"("organizationId", "id");
