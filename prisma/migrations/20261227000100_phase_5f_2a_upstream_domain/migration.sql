-- CreateEnum
CREATE TYPE "SupplierStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'BLOCKED');

-- CreateEnum
CREATE TYPE "PurchaseOrderStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "GoodsReceivedNoteStatus" AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SalesOrderStatus" AS ENUM ('PENDING', 'RESERVED', 'PACKED', 'DISPATCHED', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "FulfillmentStatus" AS ENUM ('DRAFT', 'DISPATCHED', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "StockTransferStatus" AS ENUM ('DRAFT', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "StockAdjustmentType" AS ENUM ('INCREASE', 'DECREASE', 'WRITE_OFF', 'REVALUATION');

-- CreateEnum
CREATE TYPE "StockAdjustmentStatus" AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AuditLogStatus" AS ENUM ('SUCCESS', 'FAILED');

-- AlterTable
ALTER TABLE "StockMovement" ADD COLUMN     "businessDate" DATE,
ADD COLUMN     "createdByUserId" TEXT,
ADD COLUMN     "idempotencyKey" TEXT;

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "taxId" TEXT,
    "status" "SupplierStatus" NOT NULL DEFAULT 'ACTIVE',
    "paymentTermsDays" INTEGER NOT NULL DEFAULT 30,
    "defaultCurrency" CHAR(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "poNumber" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "currencyCode" CHAR(3) NOT NULL,
    "orderDate" DATE NOT NULL,
    "expectedDate" DATE,
    "status" "PurchaseOrderStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "approvedByUserId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrderItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "orderedQty" DECIMAL(18,4) NOT NULL,
    "receivedQty" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "unitPrice" DECIMAL(20,6) NOT NULL,
    "taxRate" DECIMAL(7,4) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoodsReceivedNote" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "grnNumber" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "purchaseOrderId" TEXT,
    "receivedDate" DATE NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "GoodsReceivedNoteStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "receivedByUserId" TEXT NOT NULL,
    "postedAt" TIMESTAMP(3),
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GoodsReceivedNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoodsReceivedNoteItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "grnId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "poItemId" TEXT,
    "receivedQty" DECIMAL(18,4) NOT NULL,
    "invoicedQty" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "estimatedUnitCost" DECIMAL(20,6) NOT NULL,
    "currencyCode" CHAR(3) NOT NULL,
    "expiryDate" DATE,
    "batchCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GoodsReceivedNoteItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesOrder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerEmail" TEXT,
    "warehouseId" TEXT NOT NULL,
    "currencyCode" CHAR(3) NOT NULL,
    "orderDate" DATE NOT NULL,
    "status" "SalesOrderStatus" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesOrderItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "salesOrderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "orderedQty" DECIMAL(18,4) NOT NULL,
    "reservedQty" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "dispatchedQty" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "backorderQty" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "unitPrice" DECIMAL(20,6) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

-- CreateTable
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

-- CreateTable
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

-- CreateTable
CREATE TABLE "StockTransferItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "stockTransferId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockTransferItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "actorUserId" TEXT,
    "actorName" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "status" "AuditLogStatus" NOT NULL,
    "reason" TEXT,
    "metadata" JSONB,
    "ipAddress" TEXT,
    "requestId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Supplier_organizationId_status_name_idx" ON "Supplier"("organizationId", "status", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_organizationId_code_key" ON "Supplier"("organizationId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_organizationId_id_key" ON "Supplier"("organizationId", "id");

-- CreateIndex
CREATE INDEX "PurchaseOrder_organizationId_supplierId_status_idx" ON "PurchaseOrder"("organizationId", "supplierId", "status");

-- CreateIndex
CREATE INDEX "PurchaseOrder_organizationId_orderDate_idx" ON "PurchaseOrder"("organizationId", "orderDate");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseOrder_organizationId_poNumber_key" ON "PurchaseOrder"("organizationId", "poNumber");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseOrder_organizationId_id_key" ON "PurchaseOrder"("organizationId", "id");

-- CreateIndex
CREATE INDEX "PurchaseOrderItem_organizationId_purchaseOrderId_idx" ON "PurchaseOrderItem"("organizationId", "purchaseOrderId");

-- CreateIndex
CREATE INDEX "PurchaseOrderItem_organizationId_productId_idx" ON "PurchaseOrderItem"("organizationId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseOrderItem_organizationId_id_key" ON "PurchaseOrderItem"("organizationId", "id");

-- CreateIndex
CREATE INDEX "GoodsReceivedNote_organizationId_supplierId_receivedDate_idx" ON "GoodsReceivedNote"("organizationId", "supplierId", "receivedDate");

-- CreateIndex
CREATE INDEX "GoodsReceivedNote_organizationId_warehouseId_status_idx" ON "GoodsReceivedNote"("organizationId", "warehouseId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "GoodsReceivedNote_organizationId_grnNumber_key" ON "GoodsReceivedNote"("organizationId", "grnNumber");

-- CreateIndex
CREATE UNIQUE INDEX "GoodsReceivedNote_organizationId_id_key" ON "GoodsReceivedNote"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "GoodsReceivedNote_organizationId_idempotencyKey_key" ON "GoodsReceivedNote"("organizationId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "GoodsReceivedNoteItem_organizationId_grnId_idx" ON "GoodsReceivedNoteItem"("organizationId", "grnId");

-- CreateIndex
CREATE INDEX "GoodsReceivedNoteItem_organizationId_productId_idx" ON "GoodsReceivedNoteItem"("organizationId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "GoodsReceivedNoteItem_organizationId_id_key" ON "GoodsReceivedNoteItem"("organizationId", "id");

-- CreateIndex
CREATE INDEX "SalesOrder_organizationId_status_orderDate_idx" ON "SalesOrder"("organizationId", "status", "orderDate");

-- CreateIndex
CREATE UNIQUE INDEX "SalesOrder_organizationId_orderNumber_key" ON "SalesOrder"("organizationId", "orderNumber");

-- CreateIndex
CREATE UNIQUE INDEX "SalesOrder_organizationId_id_key" ON "SalesOrder"("organizationId", "id");

-- CreateIndex
CREATE INDEX "SalesOrderItem_organizationId_salesOrderId_idx" ON "SalesOrderItem"("organizationId", "salesOrderId");

-- CreateIndex
CREATE INDEX "SalesOrderItem_organizationId_productId_idx" ON "SalesOrderItem"("organizationId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesOrderItem_organizationId_id_key" ON "SalesOrderItem"("organizationId", "id");

-- CreateIndex
CREATE INDEX "Fulfillment_organizationId_salesOrderId_idx" ON "Fulfillment"("organizationId", "salesOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "Fulfillment_organizationId_fulfillmentNo_key" ON "Fulfillment"("organizationId", "fulfillmentNo");

-- CreateIndex
CREATE UNIQUE INDEX "Fulfillment_organizationId_id_key" ON "Fulfillment"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Fulfillment_organizationId_idempotencyKey_key" ON "Fulfillment"("organizationId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "FulfillmentItem_organizationId_fulfillmentId_idx" ON "FulfillmentItem"("organizationId", "fulfillmentId");

-- CreateIndex
CREATE UNIQUE INDEX "FulfillmentItem_organizationId_id_key" ON "FulfillmentItem"("organizationId", "id");

-- CreateIndex
CREATE INDEX "StockTransfer_organizationId_status_transferDate_idx" ON "StockTransfer"("organizationId", "status", "transferDate");

-- CreateIndex
CREATE UNIQUE INDEX "StockTransfer_organizationId_transferNumber_key" ON "StockTransfer"("organizationId", "transferNumber");

-- CreateIndex
CREATE UNIQUE INDEX "StockTransfer_organizationId_id_key" ON "StockTransfer"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "StockTransfer_organizationId_idempotencyKey_key" ON "StockTransfer"("organizationId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "StockTransferItem_organizationId_stockTransferId_idx" ON "StockTransferItem"("organizationId", "stockTransferId");

-- CreateIndex
CREATE UNIQUE INDEX "StockTransferItem_organizationId_id_key" ON "StockTransferItem"("organizationId", "id");

-- CreateIndex
CREATE INDEX "StockAdjustment_organizationId_warehouseId_productId_adjust_idx" ON "StockAdjustment"("organizationId", "warehouseId", "productId", "adjustmentDate");

-- CreateIndex
CREATE UNIQUE INDEX "StockAdjustment_organizationId_adjustmentNumber_key" ON "StockAdjustment"("organizationId", "adjustmentNumber");

-- CreateIndex
CREATE UNIQUE INDEX "StockAdjustment_organizationId_id_key" ON "StockAdjustment"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "StockAdjustment_organizationId_idempotencyKey_key" ON "StockAdjustment"("organizationId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "AuditLog_organizationId_resourceType_resourceId_createdAt_idx" ON "AuditLog"("organizationId", "resourceType", "resourceId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_organizationId_actorUserId_createdAt_idx" ON "AuditLog"("organizationId", "actorUserId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_organizationId_status_createdAt_idx" ON "AuditLog"("organizationId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StockMovement_organizationId_id_key" ON "StockMovement"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "StockMovement_organizationId_idempotencyKey_key" ON "StockMovement"("organizationId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_organizationId_supplierId_fkey" FOREIGN KEY ("organizationId", "supplierId") REFERENCES "Supplier"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_organizationId_warehouseId_fkey" FOREIGN KEY ("organizationId", "warehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_organizationId_purchaseOrderId_fkey" FOREIGN KEY ("organizationId", "purchaseOrderId") REFERENCES "PurchaseOrder"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceivedNote" ADD CONSTRAINT "GoodsReceivedNote_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceivedNote" ADD CONSTRAINT "GoodsReceivedNote_organizationId_supplierId_fkey" FOREIGN KEY ("organizationId", "supplierId") REFERENCES "Supplier"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceivedNote" ADD CONSTRAINT "GoodsReceivedNote_organizationId_warehouseId_fkey" FOREIGN KEY ("organizationId", "warehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceivedNote" ADD CONSTRAINT "GoodsReceivedNote_organizationId_purchaseOrderId_fkey" FOREIGN KEY ("organizationId", "purchaseOrderId") REFERENCES "PurchaseOrder"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceivedNoteItem" ADD CONSTRAINT "GoodsReceivedNoteItem_organizationId_grnId_fkey" FOREIGN KEY ("organizationId", "grnId") REFERENCES "GoodsReceivedNote"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceivedNoteItem" ADD CONSTRAINT "GoodsReceivedNoteItem_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceivedNoteItem" ADD CONSTRAINT "GoodsReceivedNoteItem_organizationId_poItemId_fkey" FOREIGN KEY ("organizationId", "poItemId") REFERENCES "PurchaseOrderItem"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesOrder" ADD CONSTRAINT "SalesOrder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesOrder" ADD CONSTRAINT "SalesOrder_organizationId_warehouseId_fkey" FOREIGN KEY ("organizationId", "warehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesOrderItem" ADD CONSTRAINT "SalesOrderItem_organizationId_salesOrderId_fkey" FOREIGN KEY ("organizationId", "salesOrderId") REFERENCES "SalesOrder"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesOrderItem" ADD CONSTRAINT "SalesOrderItem_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fulfillment" ADD CONSTRAINT "Fulfillment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fulfillment" ADD CONSTRAINT "Fulfillment_organizationId_salesOrderId_fkey" FOREIGN KEY ("organizationId", "salesOrderId") REFERENCES "SalesOrder"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fulfillment" ADD CONSTRAINT "Fulfillment_organizationId_warehouseId_fkey" FOREIGN KEY ("organizationId", "warehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FulfillmentItem" ADD CONSTRAINT "FulfillmentItem_organizationId_fulfillmentId_fkey" FOREIGN KEY ("organizationId", "fulfillmentId") REFERENCES "Fulfillment"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FulfillmentItem" ADD CONSTRAINT "FulfillmentItem_organizationId_salesOrderItemId_fkey" FOREIGN KEY ("organizationId", "salesOrderItemId") REFERENCES "SalesOrderItem"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FulfillmentItem" ADD CONSTRAINT "FulfillmentItem_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockTransfer" ADD CONSTRAINT "StockTransfer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockTransfer" ADD CONSTRAINT "StockTransfer_organizationId_sourceWarehouseId_fkey" FOREIGN KEY ("organizationId", "sourceWarehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockTransfer" ADD CONSTRAINT "StockTransfer_organizationId_destWarehouseId_fkey" FOREIGN KEY ("organizationId", "destWarehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockTransferItem" ADD CONSTRAINT "StockTransferItem_organizationId_stockTransferId_fkey" FOREIGN KEY ("organizationId", "stockTransferId") REFERENCES "StockTransfer"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockTransferItem" ADD CONSTRAINT "StockTransferItem_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_organizationId_warehouseId_fkey" FOREIGN KEY ("organizationId", "warehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================================
-- PHASE 5F-2a ADDITIVE DATABASE INTEGRITY CHECK CONSTRAINTS
-- ============================================================================

ALTER TABLE "PurchaseOrderItem"
  ADD CONSTRAINT "chk_po_item_qty_positive" CHECK ("orderedQty" > 0),
  ADD CONSTRAINT "chk_po_item_received_nonneg" CHECK ("receivedQty" >= 0),
  ADD CONSTRAINT "chk_po_item_unit_price_nonneg" CHECK ("unitPrice" >= 0),
  ADD CONSTRAINT "chk_po_item_tax_rate_range" CHECK ("taxRate" >= 0 AND "taxRate" <= 100);

ALTER TABLE "GoodsReceivedNoteItem"
  ADD CONSTRAINT "chk_grn_item_received_positive" CHECK ("receivedQty" > 0),
  ADD CONSTRAINT "chk_grn_item_invoiced_nonneg" CHECK ("invoicedQty" >= 0),
  ADD CONSTRAINT "chk_grn_item_est_cost_nonneg" CHECK ("estimatedUnitCost" >= 0);

ALTER TABLE "SalesOrderItem"
  ADD CONSTRAINT "chk_so_item_ordered_positive" CHECK ("orderedQty" > 0),
  ADD CONSTRAINT "chk_so_item_reserved_nonneg" CHECK ("reservedQty" >= 0),
  ADD CONSTRAINT "chk_so_item_dispatched_nonneg" CHECK ("dispatchedQty" >= 0),
  ADD CONSTRAINT "chk_so_item_backorder_nonneg" CHECK ("backorderQty" >= 0),
  ADD CONSTRAINT "chk_so_item_price_nonneg" CHECK ("unitPrice" >= 0);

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

-- Database-level immutability guard for AuditLog (append-only)
CREATE OR REPLACE FUNCTION "reject_audit_log_mutation"()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only; UPDATE and DELETE are forbidden'
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trg_audit_log_immutable"
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION "reject_audit_log_mutation"();
