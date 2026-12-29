-- New operations tables use canonical tenant models and final staged-transfer shape.
CREATE TYPE "FulfillmentStatus" AS ENUM ('DRAFT', 'DISPATCHED', 'DELIVERED', 'CANCELLED');
CREATE TYPE "StockTransferStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'IN_TRANSIT', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');
CREATE TYPE "StockAdjustmentType" AS ENUM ('INCREASE', 'DECREASE', 'WRITE_OFF', 'REVALUATION');
CREATE TYPE "StockAdjustmentStatus" AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');

CREATE TABLE "Fulfillment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fulfillmentNo" TEXT NOT NULL,
    "salesOrderId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "dispatchDate" DATE NOT NULL,
    "dispatchedAt" TIMESTAMP(3),
    "status" "FulfillmentStatus" NOT NULL DEFAULT 'DRAFT',
    "dispatchedByUser" TEXT NOT NULL,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Fulfillment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FulfillmentItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fulfillmentId" TEXT NOT NULL,
    "salesOrderItemId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "totalCogsBase" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FulfillmentItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StockTransfer" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "transferNumber" TEXT NOT NULL,
    "sourceWarehouseId" TEXT NOT NULL,
    "destWarehouseId" TEXT NOT NULL,
    "transferDate" DATE NOT NULL,
    "status" "StockTransferStatus" NOT NULL DEFAULT 'DRAFT',
    "createdByUserId" TEXT NOT NULL,
    "receivedByUserId" TEXT,
    "receivedAt" TIMESTAMP(3),
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockTransfer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StockTransferItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "stockTransferId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockTransferItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StockAdjustment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "adjustmentNumber" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "type" "StockAdjustmentType" NOT NULL,
    "quantityDelta" DECIMAL(18,4) NOT NULL,
    "unitCost" DECIMAL(20,6),
    "currencyCode" CHAR(3),
    "reason" TEXT NOT NULL,
    "adjustmentDate" DATE NOT NULL,
    "status" "StockAdjustmentStatus" NOT NULL DEFAULT 'DRAFT',
    "createdByUserId" TEXT NOT NULL,
    "postedByUserId" TEXT,
    "postedAt" TIMESTAMP(3),
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockAdjustment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StockTransferHistory" ("id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "transferId" TEXT NOT NULL, "actorUserId" TEXT NOT NULL, "action" TEXT NOT NULL, "fromStatus" "StockTransferStatus", "toStatus" "StockTransferStatus" NOT NULL, "reason" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "StockTransferHistory_pkey" PRIMARY KEY ("id"));

CREATE TABLE "StockTransferReceipt" ("id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "transferId" TEXT NOT NULL, "receivedByUserId" TEXT NOT NULL, "reason" TEXT, "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "StockTransferReceipt_pkey" PRIMARY KEY ("id"));

CREATE TABLE "StockTransferReceiptItem" ("id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "receiptId" TEXT NOT NULL, "transferItemId" TEXT NOT NULL, "receivedQty" DECIMAL(18,4) NOT NULL DEFAULT 0, "damagedQty" DECIMAL(18,4) NOT NULL DEFAULT 0, "missingQty" DECIMAL(18,4) NOT NULL DEFAULT 0, "reason" TEXT, CONSTRAINT "StockTransferReceiptItem_pkey" PRIMARY KEY ("id"));
ALTER TABLE "StockTransfer"
  ADD COLUMN "submittedByUserId" TEXT,
  ADD COLUMN "submittedAt" TIMESTAMP(3),
  ADD COLUMN "decidedByUserId" TEXT,
  ADD COLUMN "decidedAt" TIMESTAMP(3),
  ADD COLUMN "decisionReason" TEXT,
  ADD COLUMN "dispatchedByUserId" TEXT,
  ADD COLUMN "dispatchedAt" TIMESTAMP(3);
ALTER TABLE "StockTransferItem"
  ADD COLUMN "dispatchedQty" DECIMAL(18,4) NOT NULL DEFAULT 0,
  ADD COLUMN "receivedQty" DECIMAL(18,4) NOT NULL DEFAULT 0,
  ADD COLUMN "damagedQty" DECIMAL(18,4) NOT NULL DEFAULT 0,
  ADD COLUMN "missingQty" DECIMAL(18,4) NOT NULL DEFAULT 0;
ALTER TABLE "StockTransferReceipt" ADD COLUMN "idempotencyKey" TEXT;

CREATE INDEX "Fulfillment_organizationId_salesOrderId_idx" ON "Fulfillment"("organizationId", "salesOrderId");
CREATE UNIQUE INDEX "Fulfillment_organizationId_fulfillmentNo_key" ON "Fulfillment"("organizationId", "fulfillmentNo");
CREATE UNIQUE INDEX "Fulfillment_organizationId_id_key" ON "Fulfillment"("organizationId", "id");
CREATE UNIQUE INDEX "Fulfillment_organizationId_idempotencyKey_key" ON "Fulfillment"("organizationId", "idempotencyKey");
CREATE INDEX "FulfillmentItem_organizationId_fulfillmentId_idx" ON "FulfillmentItem"("organizationId", "fulfillmentId");
CREATE UNIQUE INDEX "FulfillmentItem_organizationId_id_key" ON "FulfillmentItem"("organizationId", "id");
CREATE INDEX "StockTransfer_organizationId_status_transferDate_idx" ON "StockTransfer"("organizationId", "status", "transferDate");
CREATE UNIQUE INDEX "StockTransfer_organizationId_transferNumber_key" ON "StockTransfer"("organizationId", "transferNumber");
CREATE UNIQUE INDEX "StockTransfer_organizationId_id_key" ON "StockTransfer"("organizationId", "id");
CREATE UNIQUE INDEX "StockTransfer_organizationId_idempotencyKey_key" ON "StockTransfer"("organizationId", "idempotencyKey");
CREATE INDEX "StockTransferItem_organizationId_stockTransferId_idx" ON "StockTransferItem"("organizationId", "stockTransferId");
CREATE UNIQUE INDEX "StockTransferItem_organizationId_id_key" ON "StockTransferItem"("organizationId", "id");
CREATE INDEX "StockAdjustment_organizationId_warehouseId_productId_adjust_idx" ON "StockAdjustment"("organizationId", "warehouseId", "productId", "adjustmentDate");
CREATE UNIQUE INDEX "StockAdjustment_organizationId_adjustmentNumber_key" ON "StockAdjustment"("organizationId", "adjustmentNumber");
CREATE UNIQUE INDEX "StockAdjustment_organizationId_id_key" ON "StockAdjustment"("organizationId", "id");
CREATE UNIQUE INDEX "StockAdjustment_organizationId_idempotencyKey_key" ON "StockAdjustment"("organizationId", "idempotencyKey");

ALTER TABLE "Fulfillment" ADD CONSTRAINT "Fulfillment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Fulfillment" ADD CONSTRAINT "Fulfillment_organizationId_salesOrderId_fkey" FOREIGN KEY ("organizationId", "salesOrderId") REFERENCES "SalesOrder"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Fulfillment" ADD CONSTRAINT "Fulfillment_organizationId_warehouseId_fkey" FOREIGN KEY ("organizationId", "warehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FulfillmentItem" ADD CONSTRAINT "FulfillmentItem_organizationId_fulfillmentId_fkey" FOREIGN KEY ("organizationId", "fulfillmentId") REFERENCES "Fulfillment"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FulfillmentItem" ADD CONSTRAINT "FulfillmentItem_organizationId_salesOrderItemId_fkey" FOREIGN KEY ("organizationId", "salesOrderItemId") REFERENCES "SalesOrderItem"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FulfillmentItem" ADD CONSTRAINT "FulfillmentItem_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockTransfer" ADD CONSTRAINT "StockTransfer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockTransfer" ADD CONSTRAINT "StockTransfer_organizationId_sourceWarehouseId_fkey" FOREIGN KEY ("organizationId", "sourceWarehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockTransfer" ADD CONSTRAINT "StockTransfer_organizationId_destWarehouseId_fkey" FOREIGN KEY ("organizationId", "destWarehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockTransferItem" ADD CONSTRAINT "StockTransferItem_organizationId_stockTransferId_fkey" FOREIGN KEY ("organizationId", "stockTransferId") REFERENCES "StockTransfer"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockTransferItem" ADD CONSTRAINT "StockTransferItem_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_organizationId_warehouseId_fkey" FOREIGN KEY ("organizationId", "warehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FulfillmentItem"
  ADD CONSTRAINT "chk_fulfillment_item_qty_positive" CHECK ("quantity" > 0),
  ADD CONSTRAINT "chk_fulfillment_item_cogs_nonneg" CHECK ("totalCogsBase" >= 0);
ALTER TABLE "StockTransfer"
  ADD CONSTRAINT "chk_stock_transfer_distinct_warehouses" CHECK ("sourceWarehouseId" <> "destWarehouseId");
ALTER TABLE "StockTransferItem"
  ADD CONSTRAINT "chk_stock_transfer_item_qty_positive" CHECK ("quantity" > 0);
ALTER TABLE "StockAdjustment"
  ADD CONSTRAINT "chk_stock_adj_reason_not_blank" CHECK (length(trim("reason")) > 0),
  ADD CONSTRAINT "chk_stock_adj_qty_nonzero" CHECK ("type" = 'REVALUATION' OR "quantityDelta" <> 0),
  ADD CONSTRAINT "chk_stock_adj_unit_cost_nonneg" CHECK ("unitCost" IS NULL OR "unitCost" >= 0);

CREATE UNIQUE INDEX "StockTransferReceipt_organizationId_id_key" ON "StockTransferReceipt"("organizationId", "id");
CREATE INDEX "StockTransferHistory_organizationId_transferId_createdAt_idx" ON "StockTransferHistory"("organizationId", "transferId", "createdAt");
CREATE INDEX "StockTransferReceipt_organizationId_transferId_receivedAt_idx" ON "StockTransferReceipt"("organizationId", "transferId", "receivedAt");
CREATE INDEX "StockTransferReceiptItem_organizationId_transferItemId_idx" ON "StockTransferReceiptItem"("organizationId", "transferItemId");
CREATE UNIQUE INDEX "StockTransferReceipt_organizationId_idempotencyKey_key" ON "StockTransferReceipt"("organizationId", "idempotencyKey");

ALTER TABLE "StockTransferHistory" ADD CONSTRAINT "StockTransferHistory_organizationId_transferId_fkey" FOREIGN KEY ("organizationId", "transferId") REFERENCES "StockTransfer"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockTransferReceipt" ADD CONSTRAINT "StockTransferReceipt_organizationId_transferId_fkey" FOREIGN KEY ("organizationId", "transferId") REFERENCES "StockTransfer"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockTransferReceiptItem" ADD CONSTRAINT "StockTransferReceiptItem_organizationId_receiptId_fkey" FOREIGN KEY ("organizationId", "receiptId") REFERENCES "StockTransferReceipt"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockTransferReceiptItem" ADD CONSTRAINT "StockTransferReceiptItem_organizationId_transferItemId_fkey" FOREIGN KEY ("organizationId", "transferItemId") REFERENCES "StockTransferItem"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

