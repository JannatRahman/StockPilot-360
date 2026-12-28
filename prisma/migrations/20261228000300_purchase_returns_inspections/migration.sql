CREATE TYPE "PurchaseReturnStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'COMPLETED');
CREATE TYPE "PurchaseReturnDisposition" AS ENUM ('RESTOCK', 'QUARANTINE', 'DAMAGED');
CREATE TABLE "PurchaseReturn" (
  "id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "returnNumber" TEXT NOT NULL, "grnId" TEXT NOT NULL,
  "purchaseOrderId" TEXT, "supplierId" TEXT NOT NULL, "warehouseId" TEXT NOT NULL, "requestedByUserId" TEXT NOT NULL,
  "status" "PurchaseReturnStatus" NOT NULL DEFAULT 'DRAFT', "reason" TEXT NOT NULL, "notes" TEXT,
  "submittedAt" TIMESTAMP(3), "decidedByUserId" TEXT, "decidedAt" TIMESTAMP(3), "decisionReason" TEXT,
  "completedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PurchaseReturn_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PurchaseReturnItem" (
  "id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "returnId" TEXT NOT NULL, "grnItemId" TEXT NOT NULL,
  "productId" TEXT NOT NULL, "requestedQty" DECIMAL(18,4) NOT NULL, "unitCost" DECIMAL(20,6) NOT NULL, "approvedCost" DECIMAL(20,4),
  "currencyCode" CHAR(3) NOT NULL, "reason" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseReturnItem_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PurchaseReturnInspection" (
  "id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "returnItemId" TEXT NOT NULL,
  "disposition" "PurchaseReturnDisposition" NOT NULL, "quantity" DECIMAL(18,4) NOT NULL, "reason" TEXT NOT NULL,
  "inspectorUserId" TEXT NOT NULL, "inspectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "stockAdjustmentId" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseReturnInspection_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PurchaseReturnHistory" (
  "id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "returnId" TEXT NOT NULL, "actorUserId" TEXT NOT NULL,
  "action" TEXT NOT NULL, "fromStatus" "PurchaseReturnStatus", "toStatus" "PurchaseReturnStatus" NOT NULL,
  "reason" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseReturnHistory_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PurchaseReturn_organizationId_id_key" ON "PurchaseReturn"("organizationId", "id");
CREATE UNIQUE INDEX "PurchaseReturn_organizationId_returnNumber_key" ON "PurchaseReturn"("organizationId", "returnNumber");
CREATE INDEX "PurchaseReturn_organizationId_status_createdAt_idx" ON "PurchaseReturn"("organizationId", "status", "createdAt");
CREATE INDEX "PurchaseReturn_organizationId_grnId_idx" ON "PurchaseReturn"("organizationId", "grnId");
CREATE UNIQUE INDEX "PurchaseReturnItem_organizationId_id_key" ON "PurchaseReturnItem"("organizationId", "id");
CREATE UNIQUE INDEX "PurchaseReturnItem_organizationId_returnId_grnItemId_key" ON "PurchaseReturnItem"("organizationId", "returnId", "grnItemId");
CREATE INDEX "PurchaseReturnItem_organizationId_grnItemId_idx" ON "PurchaseReturnItem"("organizationId", "grnItemId");
CREATE UNIQUE INDEX "PurchaseReturnInspection_organizationId_id_key" ON "PurchaseReturnInspection"("organizationId", "id");
CREATE INDEX "PurchaseReturnInspection_organizationId_returnItemId_inspectedAt_idx" ON "PurchaseReturnInspection"("organizationId", "returnItemId", "inspectedAt");
CREATE INDEX "PurchaseReturnHistory_organizationId_returnId_createdAt_idx" ON "PurchaseReturnHistory"("organizationId", "returnId", "createdAt");
ALTER TABLE "PurchaseReturn" ADD CONSTRAINT "PurchaseReturn_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReturn" ADD CONSTRAINT "PurchaseReturn_organizationId_grnId_fkey" FOREIGN KEY ("organizationId", "grnId") REFERENCES "GoodsReceivedNote"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReturn" ADD CONSTRAINT "PurchaseReturn_organizationId_purchaseOrderId_fkey" FOREIGN KEY ("organizationId", "purchaseOrderId") REFERENCES "PurchaseOrder"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReturn" ADD CONSTRAINT "PurchaseReturn_organizationId_supplierId_fkey" FOREIGN KEY ("organizationId", "supplierId") REFERENCES "Supplier"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReturn" ADD CONSTRAINT "PurchaseReturn_organizationId_warehouseId_fkey" FOREIGN KEY ("organizationId", "warehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReturnItem" ADD CONSTRAINT "PurchaseReturnItem_organizationId_returnId_fkey" FOREIGN KEY ("organizationId", "returnId") REFERENCES "PurchaseReturn"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PurchaseReturnItem" ADD CONSTRAINT "PurchaseReturnItem_organizationId_grnItemId_fkey" FOREIGN KEY ("organizationId", "grnItemId") REFERENCES "GoodsReceivedNoteItem"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReturnItem" ADD CONSTRAINT "PurchaseReturnItem_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReturnInspection" ADD CONSTRAINT "PurchaseReturnInspection_organizationId_returnItemId_fkey" FOREIGN KEY ("organizationId", "returnItemId") REFERENCES "PurchaseReturnItem"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReturnInspection" ADD CONSTRAINT "PurchaseReturnInspection_organizationId_stockAdjustmentId_fkey" FOREIGN KEY ("organizationId", "stockAdjustmentId") REFERENCES "StockAdjustment"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReturnHistory" ADD CONSTRAINT "PurchaseReturnHistory_organizationId_returnId_fkey" FOREIGN KEY ("organizationId", "returnId") REFERENCES "PurchaseReturn"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
