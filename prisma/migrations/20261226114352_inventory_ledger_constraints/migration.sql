/*
  Warnings:

  - Added the required column `balanceAfter` to the `StockMovement` table without a default value. This is not possible if the table is not empty.
  - Added the required column `direction` to the `StockMovement` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "StockMovementDirection" AS ENUM ('IN', 'OUT');

-- AlterTable
ALTER TABLE "InventoryBalance" ADD COLUMN     "reservedQuantity" DECIMAL(18,4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "StockMovement" ADD COLUMN     "balanceAfter" DECIMAL(18,4) NOT NULL,
ADD COLUMN     "createdByUserId" TEXT,
ADD COLUMN     "direction" "StockMovementDirection" NOT NULL,
ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "transferGroupId" TEXT;

-- CreateIndex
CREATE INDEX "StockMovement_organizationId_occurredAt_idx" ON "StockMovement"("organizationId", "occurredAt");

-- CreateIndex
CREATE INDEX "StockMovement_organizationId_transferGroupId_idx" ON "StockMovement"("organizationId", "transferGroupId");

-- CreateIndex
CREATE INDEX "StockMovement_createdByUserId_idx" ON "StockMovement"("createdByUserId");

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CheckConstraints: enforce non-negative balances and strictly positive movements
ALTER TABLE "InventoryBalance"
ADD CONSTRAINT "InventoryBalance_quantity_non_negative" CHECK ("quantity" >= 0),
ADD CONSTRAINT "InventoryBalance_reservedQuantity_non_negative" CHECK ("reservedQuantity" >= 0),
ADD CONSTRAINT "InventoryBalance_reserved_lte_quantity" CHECK ("reservedQuantity" <= "quantity");

ALTER TABLE "StockMovement"
ADD CONSTRAINT "StockMovement_quantity_positive" CHECK ("quantity" > 0);

-- CreateIndex: enforce idempotency per organization, key, and movement type
CREATE UNIQUE INDEX "StockMovement_organizationId_idempotencyKey_type_key"
ON "StockMovement"("organizationId", "idempotencyKey", "type")
WHERE "idempotencyKey" IS NOT NULL;
