CREATE TYPE "StockCountStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'APPLIED');
CREATE TABLE "StockCount" (
  "id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "countNumber" TEXT NOT NULL, "warehouseId" TEXT NOT NULL,
  "status" "StockCountStatus" NOT NULL DEFAULT 'DRAFT', "reason" TEXT, "createdByUserId" TEXT NOT NULL,
  "submittedByUserId" TEXT, "submittedAt" TIMESTAMP(3), "decidedByUserId" TEXT, "decidedAt" TIMESTAMP(3),
  "decisionReason" TEXT, "appliedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "StockCount_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "StockCountItem" (
  "id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "stockCountId" TEXT NOT NULL, "productId" TEXT NOT NULL,
  "systemQuantity" DECIMAL(18,4) NOT NULL, "countedQuantity" DECIMAL(18,4), "variance" DECIMAL(18,4),
  "reason" TEXT, "adjustmentId" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockCountItem_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "StockCountHistory" (
  "id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "stockCountId" TEXT NOT NULL, "actorUserId" TEXT NOT NULL,
  "action" TEXT NOT NULL, "fromStatus" "StockCountStatus", "toStatus" "StockCountStatus" NOT NULL,
  "reason" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockCountHistory_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StockCount_organizationId_countNumber_key" ON "StockCount"("organizationId", "countNumber");
CREATE UNIQUE INDEX "StockCount_organizationId_id_key" ON "StockCount"("organizationId", "id");
CREATE INDEX "StockCount_organizationId_warehouseId_status_createdAt_idx" ON "StockCount"("organizationId", "warehouseId", "status", "createdAt");
CREATE UNIQUE INDEX "StockCountItem_organizationId_id_key" ON "StockCountItem"("organizationId", "id");
CREATE UNIQUE INDEX "StockCountItem_organizationId_stockCountId_productId_key" ON "StockCountItem"("organizationId", "stockCountId", "productId");
CREATE INDEX "StockCountItem_organizationId_stockCountId_idx" ON "StockCountItem"("organizationId", "stockCountId");
CREATE INDEX "StockCountHistory_organizationId_stockCountId_createdAt_idx" ON "StockCountHistory"("organizationId", "stockCountId", "createdAt");
ALTER TABLE "StockCount" ADD CONSTRAINT "StockCount_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockCount" ADD CONSTRAINT "StockCount_organizationId_warehouseId_fkey" FOREIGN KEY ("organizationId", "warehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockCountItem" ADD CONSTRAINT "StockCountItem_organizationId_stockCountId_fkey" FOREIGN KEY ("organizationId", "stockCountId") REFERENCES "StockCount"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockCountItem" ADD CONSTRAINT "StockCountItem_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockCountHistory" ADD CONSTRAINT "StockCountHistory_organizationId_stockCountId_fkey" FOREIGN KEY ("organizationId", "stockCountId") REFERENCES "StockCount"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockCountItem" ADD CONSTRAINT "StockCountItem_organizationId_adjustmentId_fkey" FOREIGN KEY ("organizationId", "adjustmentId") REFERENCES "StockAdjustment"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
