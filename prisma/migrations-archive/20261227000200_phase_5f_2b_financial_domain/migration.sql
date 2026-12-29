-- CreateEnum
CREATE TYPE "ExchangeRateSource" AS ENUM ('PROVIDER', 'MANUAL_OVERRIDE');

-- CreateEnum
CREATE TYPE "AccountingPeriodStatus" AS ENUM ('OPEN', 'CLOSED', 'LOCKED');

-- CreateEnum
CREATE TYPE "SupplierInvoiceStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TaxMode" AS ENUM ('TAX_EXCLUSIVE', 'TAX_INCLUSIVE');

-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('FIXED', 'PERCENTAGE');

-- CreateEnum
CREATE TYPE "InvoiceApprovalDecision" AS ENUM ('APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "SupplierAdjustmentType" AS ENUM ('DEBIT_NOTE', 'CREDIT_NOTE');

-- CreateEnum
CREATE TYPE "SupplierAdjustmentStatus" AS ENUM ('DRAFT', 'APPROVED', 'POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ApLedgerEntryType" AS ENUM ('INVOICE_APPROVAL', 'ADJUSTMENT_DEBIT', 'ADJUSTMENT_CREDIT', 'PAYMENT_ALLOCATION', 'ALLOCATION_REVERSAL');

-- CreateEnum
CREATE TYPE "SupplierPaymentMethod" AS ENUM ('BANK_TRANSFER', 'CASH', 'CHEQUE', 'MOBILE_FINANCIAL_SERVICE');

-- CreateEnum
CREATE TYPE "SupplierPaymentStatus" AS ENUM ('DRAFT', 'POSTED', 'REVERSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CostLayerSourceType" AS ENUM ('OPENING', 'GRN', 'TRANSFER_IN', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "InventoryCostEventType" AS ENUM ('OPENING_COST', 'RECEIPT_COST', 'CONSUMPTION', 'TRANSFER_OUT', 'TRANSFER_IN', 'LANDED_COST_ALLOCATION', 'PRICE_VARIANCE', 'STOCK_ADJUSTMENT', 'REVERSAL');

-- CreateEnum
CREATE TYPE "FifoConsumptionSourceType" AS ENUM ('SALES_FULFILLMENT', 'TRANSFER_OUT', 'ADJUSTMENT_OUT');

-- CreateEnum
CREATE TYPE "LandedCostType" AS ENUM ('FREIGHT', 'CUSTOMS_DUTY', 'INSURANCE', 'HANDLING', 'OTHER');

-- CreateEnum
CREATE TYPE "LandedCostAllocationMethod" AS ENUM ('QUANTITY', 'VALUE', 'WEIGHT', 'VOLUME');

-- CreateEnum
CREATE TYPE "LandedCostStatus" AS ENUM ('DRAFT', 'ALLOCATED', 'CANCELLED');

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "baseCurrencyCode" CHAR(3),
ADD COLUMN     "baseCurrencyLockedAt" TIMESTAMP(3),
ADD COLUMN     "defaultLandedCostMethod" "LandedCostAllocationMethod" NOT NULL DEFAULT 'VALUE',
ADD COLUMN     "invoicePriceTolerancePct" DECIMAL(7,4) NOT NULL DEFAULT 2,
ADD COLUMN     "invoiceQtyTolerancePct" DECIMAL(7,4) NOT NULL DEFAULT 0,
ADD COLUMN     "timezone" TEXT NOT NULL DEFAULT 'UTC';

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "volumeM3" DECIMAL(14,4),
ADD COLUMN     "weightKg" DECIMAL(14,4);

-- CreateTable
CREATE TABLE "Currency" (
    "code" CHAR(3) NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "minorUnits" INTEGER NOT NULL DEFAULT 2,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Currency_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "ExchangeRate" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "fromCurrencyCode" CHAR(3) NOT NULL,
    "toCurrencyCode" CHAR(3) NOT NULL,
    "rateDate" DATE NOT NULL,
    "rate" DECIMAL(20,8) NOT NULL,
    "source" "ExchangeRateSource" NOT NULL DEFAULT 'PROVIDER',
    "providerName" TEXT,
    "overrideReason" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExchangeRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingPeriod" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "status" "AccountingPeriodStatus" NOT NULL DEFAULT 'OPEN',
    "closedAt" TIMESTAMP(3),
    "closedByUserId" TEXT,
    "reopenedAt" TIMESTAMP(3),
    "reopenedByUserId" TEXT,
    "reopenReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountingPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceApprovalThreshold" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "minBaseAmount" DECIMAL(20,4) NOT NULL,
    "maxBaseAmount" DECIMAL(20,4),
    "requiredApprovers" INTEGER NOT NULL DEFAULT 1,
    "requiredPermissionKey" TEXT NOT NULL DEFAULT 'SUPPLIER_INVOICE_APPROVE',
    "appliesToNonPo" BOOLEAN NOT NULL DEFAULT false,
    "appliesToVariance" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvoiceApprovalThreshold_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierInvoice" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "normalizedInvoiceNumber" TEXT NOT NULL,
    "isNonPo" BOOLEAN NOT NULL DEFAULT false,
    "currencyCode" CHAR(3) NOT NULL,
    "fxRate" DECIMAL(20,8),
    "fxRateDate" DATE,
    "fxRateCarriedForward" BOOLEAN NOT NULL DEFAULT false,
    "fxRateSnapshotAt" TIMESTAMP(3),
    "taxMode" "TaxMode" NOT NULL DEFAULT 'TAX_EXCLUSIVE',
    "subtotal" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "lineDiscountTotal" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "invoiceDiscountType" "DiscountType",
    "invoiceDiscountValue" DECIMAL(20,4),
    "invoiceDiscountTotal" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "taxTotal" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "baseTotalAmount" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "debitAdjustmentTotal" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "creditAdjustmentTotal" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "settledAmount" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "outstandingAmount" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "invoiceDate" DATE NOT NULL,
    "dueDate" DATE NOT NULL,
    "postingDate" DATE,
    "periodId" TEXT,
    "status" "SupplierInvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "requiresExceptionApproval" BOOLEAN NOT NULL DEFAULT false,
    "requiredApproversCount" INTEGER NOT NULL DEFAULT 1,
    "submissionRound" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "submittedByUserId" TEXT,
    "submittedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "postedByUserId" TEXT,
    "postedAt" TIMESTAMP(3),
    "postingReference" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledByUserId" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierInvoiceItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "productId" TEXT,
    "poItemId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "unitPrice" DECIMAL(20,6) NOT NULL,
    "discountType" "DiscountType",
    "discountValue" DECIMAL(20,4),
    "lineDiscountAmount" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "allocatedInvoiceDiscount" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "taxableAmount" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "taxRate" DECIMAL(7,4) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "lineTotal" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "matchedUnitPrice" DECIMAL(20,6),
    "priceVariancePct" DECIMAL(7,4),
    "qtyVariancePct" DECIMAL(7,4),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierInvoiceItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierInvoicePurchaseOrder" (
    "organizationId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupplierInvoicePurchaseOrder_pkey" PRIMARY KEY ("organizationId","invoiceId","purchaseOrderId")
);

-- CreateTable
CREATE TABLE "SupplierInvoiceReceiptAllocation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "invoiceItemId" TEXT NOT NULL,
    "grnItemId" TEXT NOT NULL,
    "allocatedQty" DECIMAL(18,4) NOT NULL,
    "allocatedAmount" DECIMAL(20,4) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupplierInvoiceReceiptAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierInvoiceApproval" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "submissionRound" INTEGER NOT NULL DEFAULT 1,
    "approverUserId" TEXT NOT NULL,
    "approverRole" TEXT NOT NULL,
    "stepNumber" INTEGER NOT NULL DEFAULT 1,
    "decision" "InvoiceApprovalDecision" NOT NULL,
    "isExceptionStep" BOOLEAN NOT NULL DEFAULT false,
    "comment" TEXT,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupplierInvoiceApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierInvoiceAdjustment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "adjustmentNumber" TEXT NOT NULL,
    "type" "SupplierAdjustmentType" NOT NULL,
    "currencyCode" CHAR(3) NOT NULL,
    "fxRate" DECIMAL(20,8) NOT NULL,
    "amount" DECIMAL(20,4) NOT NULL,
    "baseAmount" DECIMAL(20,4) NOT NULL,
    "reason" TEXT NOT NULL,
    "adjustmentDate" DATE NOT NULL,
    "periodId" TEXT,
    "status" "SupplierAdjustmentStatus" NOT NULL DEFAULT 'DRAFT',
    "createdByUserId" TEXT NOT NULL,
    "approvedByUserId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "postedAt" TIMESTAMP(3),
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierInvoiceAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApLedgerEntry" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "currencyCode" CHAR(3) NOT NULL,
    "entryType" "ApLedgerEntryType" NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "amount" DECIMAL(20,4) NOT NULL,
    "baseAmount" DECIMAL(20,4) NOT NULL,
    "fxRate" DECIMAL(20,8) NOT NULL,
    "businessDate" DATE NOT NULL,
    "periodId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApLedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierPayment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "paymentNumber" TEXT NOT NULL,
    "currencyCode" CHAR(3) NOT NULL,
    "fxRate" DECIMAL(20,8),
    "fxRateDate" DATE,
    "fxRateCarriedForward" BOOLEAN NOT NULL DEFAULT false,
    "fxRateSnapshotAt" TIMESTAMP(3),
    "amount" DECIMAL(20,4) NOT NULL,
    "baseAmount" DECIMAL(20,4),
    "allocatedAmount" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "unallocatedAmount" DECIMAL(20,4) NOT NULL,
    "paymentMethod" "SupplierPaymentMethod" NOT NULL,
    "paymentReference" TEXT NOT NULL,
    "paymentDate" DATE NOT NULL,
    "periodId" TEXT,
    "status" "SupplierPaymentStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "idempotencyKey" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "postedByUserId" TEXT,
    "postedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAllocation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "paymentCurrencyAmount" DECIMAL(20,4) NOT NULL,
    "invoiceCurrencyAmount" DECIMAL(20,4) NOT NULL,
    "settlementFxRate" DECIMAL(20,8) NOT NULL,
    "invoiceBaseAtInvoiceRate" DECIMAL(20,4) NOT NULL,
    "invoiceBaseAtPaymentRate" DECIMAL(20,4) NOT NULL,
    "realizedFxGainLossBase" DECIMAL(20,4) NOT NULL,
    "allocatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "allocatedByUserId" TEXT NOT NULL,
    "reversedAt" TIMESTAMP(3),
    "reversalId" TEXT,
    "idempotencyKey" TEXT,

    CONSTRAINT "PaymentAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentReversal" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "reversalNumber" TEXT NOT NULL,
    "reversalDate" DATE NOT NULL,
    "periodId" TEXT,
    "reason" TEXT NOT NULL,
    "reversedByUserId" TEXT NOT NULL,
    "reversedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentReversal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryCostLayer" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "sourceType" "CostLayerSourceType" NOT NULL,
    "sourceId" TEXT NOT NULL,
    "originLayerId" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "originalQty" DECIMAL(18,4) NOT NULL,
    "remainingQty" DECIMAL(18,4) NOT NULL,
    "originalUnitCost" DECIMAL(20,6) NOT NULL,
    "effectiveUnitCost" DECIMAL(20,6) NOT NULL,
    "currencyCode" CHAR(3) NOT NULL,
    "isClosed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryCostLayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryCostEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "layerId" TEXT,
    "eventType" "InventoryCostEventType" NOT NULL,
    "quantityDelta" DECIMAL(18,4) NOT NULL,
    "unitCost" DECIMAL(20,6) NOT NULL,
    "valueDelta" DECIMAL(20,4) NOT NULL,
    "stockMovementId" TEXT,
    "referenceType" TEXT NOT NULL,
    "referenceId" TEXT NOT NULL,
    "idempotencyKey" TEXT,
    "businessDate" DATE NOT NULL,
    "periodId" TEXT,
    "note" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryCostEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FifoConsumption" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "layerId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "sourceType" "FifoConsumptionSourceType" NOT NULL,
    "sourceId" TEXT NOT NULL,
    "quantityConsumed" DECIMAL(18,4) NOT NULL,
    "unitCost" DECIMAL(20,6) NOT NULL,
    "totalCost" DECIMAL(20,4) NOT NULL,
    "consumedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FifoConsumption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LandedCostDocument" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "documentNumber" TEXT NOT NULL,
    "costType" "LandedCostType" NOT NULL,
    "allocationMethod" "LandedCostAllocationMethod" NOT NULL DEFAULT 'VALUE',
    "currencyCode" CHAR(3) NOT NULL,
    "fxRate" DECIMAL(20,8) NOT NULL,
    "totalAmount" DECIMAL(20,4) NOT NULL,
    "baseTotalAmount" DECIMAL(20,4) NOT NULL,
    "documentDate" DATE NOT NULL,
    "status" "LandedCostStatus" NOT NULL DEFAULT 'DRAFT',
    "reference" TEXT,
    "notes" TEXT,
    "idempotencyKey" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "allocatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LandedCostDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LandedCostAllocation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "landedCostDocumentId" TEXT NOT NULL,
    "targetLayerId" TEXT NOT NULL,
    "basisValue" DECIMAL(20,6) NOT NULL,
    "allocatedAmountBase" DECIMAL(20,4) NOT NULL,
    "unitCostIncrement" DECIMAL(20,6) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LandedCostAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExchangeRate_organizationId_fromCurrencyCode_toCurrencyCode_idx" ON "ExchangeRate"("organizationId", "fromCurrencyCode", "toCurrencyCode", "rateDate");

-- CreateIndex
CREATE INDEX "ExchangeRate_fromCurrencyCode_toCurrencyCode_rateDate_sourc_idx" ON "ExchangeRate"("fromCurrencyCode", "toCurrencyCode", "rateDate", "source");

-- CreateIndex
CREATE INDEX "AccountingPeriod_organizationId_status_startDate_endDate_idx" ON "AccountingPeriod"("organizationId", "status", "startDate", "endDate");

-- CreateIndex
CREATE UNIQUE INDEX "AccountingPeriod_organizationId_code_key" ON "AccountingPeriod"("organizationId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "AccountingPeriod_organizationId_id_key" ON "AccountingPeriod"("organizationId", "id");

-- CreateIndex
CREATE INDEX "InvoiceApprovalThreshold_organizationId_isActive_minBaseAmo_idx" ON "InvoiceApprovalThreshold"("organizationId", "isActive", "minBaseAmount");

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceApprovalThreshold_organizationId_id_key" ON "InvoiceApprovalThreshold"("organizationId", "id");

-- CreateIndex
CREATE INDEX "SupplierInvoice_organizationId_supplierId_currencyCode_stat_idx" ON "SupplierInvoice"("organizationId", "supplierId", "currencyCode", "status", "dueDate");

-- CreateIndex
CREATE INDEX "SupplierInvoice_organizationId_status_invoiceDate_idx" ON "SupplierInvoice"("organizationId", "status", "invoiceDate");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierInvoice_organizationId_id_key" ON "SupplierInvoice"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierInvoice_organizationId_supplierId_normalizedInvoice_key" ON "SupplierInvoice"("organizationId", "supplierId", "normalizedInvoiceNumber");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierInvoice_organizationId_idempotencyKey_key" ON "SupplierInvoice"("organizationId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "SupplierInvoiceItem_organizationId_invoiceId_idx" ON "SupplierInvoiceItem"("organizationId", "invoiceId");

-- CreateIndex
CREATE INDEX "SupplierInvoiceItem_organizationId_productId_idx" ON "SupplierInvoiceItem"("organizationId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierInvoiceItem_organizationId_id_key" ON "SupplierInvoiceItem"("organizationId", "id");

-- CreateIndex
CREATE INDEX "SupplierInvoicePurchaseOrder_organizationId_purchaseOrderId_idx" ON "SupplierInvoicePurchaseOrder"("organizationId", "purchaseOrderId");

-- CreateIndex
CREATE INDEX "SupplierInvoiceReceiptAllocation_organizationId_grnItemId_idx" ON "SupplierInvoiceReceiptAllocation"("organizationId", "grnItemId");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierInvoiceReceiptAllocation_organizationId_invoiceItem_key" ON "SupplierInvoiceReceiptAllocation"("organizationId", "invoiceItemId", "grnItemId");

-- CreateIndex
CREATE INDEX "SupplierInvoiceApproval_organizationId_invoiceId_decidedAt_idx" ON "SupplierInvoiceApproval"("organizationId", "invoiceId", "decidedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierInvoiceApproval_organizationId_invoiceId_submission_key" ON "SupplierInvoiceApproval"("organizationId", "invoiceId", "submissionRound", "approverUserId");

-- CreateIndex
CREATE INDEX "SupplierInvoiceAdjustment_organizationId_invoiceId_status_idx" ON "SupplierInvoiceAdjustment"("organizationId", "invoiceId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierInvoiceAdjustment_organizationId_adjustmentNumber_key" ON "SupplierInvoiceAdjustment"("organizationId", "adjustmentNumber");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierInvoiceAdjustment_organizationId_id_key" ON "SupplierInvoiceAdjustment"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierInvoiceAdjustment_organizationId_idempotencyKey_key" ON "SupplierInvoiceAdjustment"("organizationId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "ApLedgerEntry_organizationId_supplierId_currencyCode_busine_idx" ON "ApLedgerEntry"("organizationId", "supplierId", "currencyCode", "businessDate");

-- CreateIndex
CREATE UNIQUE INDEX "ApLedgerEntry_organizationId_sourceType_sourceId_entryType_key" ON "ApLedgerEntry"("organizationId", "sourceType", "sourceId", "entryType");

-- CreateIndex
CREATE INDEX "SupplierPayment_organizationId_supplierId_currencyCode_stat_idx" ON "SupplierPayment"("organizationId", "supplierId", "currencyCode", "status", "paymentDate");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierPayment_organizationId_paymentNumber_key" ON "SupplierPayment"("organizationId", "paymentNumber");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierPayment_organizationId_id_key" ON "SupplierPayment"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierPayment_organizationId_idempotencyKey_key" ON "SupplierPayment"("organizationId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "PaymentAllocation_organizationId_paymentId_reversedAt_idx" ON "PaymentAllocation"("organizationId", "paymentId", "reversedAt");

-- CreateIndex
CREATE INDEX "PaymentAllocation_organizationId_invoiceId_reversedAt_idx" ON "PaymentAllocation"("organizationId", "invoiceId", "reversedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentAllocation_organizationId_id_key" ON "PaymentAllocation"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentAllocation_organizationId_idempotencyKey_key" ON "PaymentAllocation"("organizationId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "PaymentReversal_organizationId_reversalDate_idx" ON "PaymentReversal"("organizationId", "reversalDate");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentReversal_organizationId_paymentId_key" ON "PaymentReversal"("organizationId", "paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentReversal_organizationId_reversalNumber_key" ON "PaymentReversal"("organizationId", "reversalNumber");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentReversal_organizationId_id_key" ON "PaymentReversal"("organizationId", "id");

-- CreateIndex
CREATE INDEX "InventoryCostLayer_organizationId_warehouseId_productId_isC_idx" ON "InventoryCostLayer"("organizationId", "warehouseId", "productId", "isClosed", "receivedAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryCostLayer_organizationId_id_key" ON "InventoryCostLayer"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryCostLayer_organizationId_sourceType_sourceId_wareh_key" ON "InventoryCostLayer"("organizationId", "sourceType", "sourceId", "warehouseId", "productId");

-- CreateIndex
CREATE INDEX "InventoryCostEvent_organizationId_warehouseId_productId_bus_idx" ON "InventoryCostEvent"("organizationId", "warehouseId", "productId", "businessDate", "id");

-- CreateIndex
CREATE INDEX "InventoryCostEvent_organizationId_referenceType_referenceId_idx" ON "InventoryCostEvent"("organizationId", "referenceType", "referenceId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryCostEvent_organizationId_idempotencyKey_key" ON "InventoryCostEvent"("organizationId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "FifoConsumption_organizationId_sourceType_sourceId_idx" ON "FifoConsumption"("organizationId", "sourceType", "sourceId");

-- CreateIndex
CREATE INDEX "FifoConsumption_organizationId_warehouseId_productId_consum_idx" ON "FifoConsumption"("organizationId", "warehouseId", "productId", "consumedAt");

-- CreateIndex
CREATE INDEX "LandedCostDocument_organizationId_status_documentDate_idx" ON "LandedCostDocument"("organizationId", "status", "documentDate");

-- CreateIndex
CREATE UNIQUE INDEX "LandedCostDocument_organizationId_documentNumber_key" ON "LandedCostDocument"("organizationId", "documentNumber");

-- CreateIndex
CREATE UNIQUE INDEX "LandedCostDocument_organizationId_id_key" ON "LandedCostDocument"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "LandedCostDocument_organizationId_idempotencyKey_key" ON "LandedCostDocument"("organizationId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "LandedCostAllocation_organizationId_targetLayerId_idx" ON "LandedCostAllocation"("organizationId", "targetLayerId");

-- CreateIndex
CREATE UNIQUE INDEX "LandedCostAllocation_organizationId_landedCostDocumentId_ta_key" ON "LandedCostAllocation"("organizationId", "landedCostDocumentId", "targetLayerId");

-- AddForeignKey
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_baseCurrencyCode_fkey" FOREIGN KEY ("baseCurrencyCode") REFERENCES "Currency"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExchangeRate" ADD CONSTRAINT "ExchangeRate_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExchangeRate" ADD CONSTRAINT "ExchangeRate_fromCurrencyCode_fkey" FOREIGN KEY ("fromCurrencyCode") REFERENCES "Currency"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExchangeRate" ADD CONSTRAINT "ExchangeRate_toCurrencyCode_fkey" FOREIGN KEY ("toCurrencyCode") REFERENCES "Currency"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingPeriod" ADD CONSTRAINT "AccountingPeriod_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceApprovalThreshold" ADD CONSTRAINT "InvoiceApprovalThreshold_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoice" ADD CONSTRAINT "SupplierInvoice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoice" ADD CONSTRAINT "SupplierInvoice_organizationId_supplierId_fkey" FOREIGN KEY ("organizationId", "supplierId") REFERENCES "Supplier"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoice" ADD CONSTRAINT "SupplierInvoice_currencyCode_fkey" FOREIGN KEY ("currencyCode") REFERENCES "Currency"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoice" ADD CONSTRAINT "SupplierInvoice_organizationId_periodId_fkey" FOREIGN KEY ("organizationId", "periodId") REFERENCES "AccountingPeriod"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoiceItem" ADD CONSTRAINT "SupplierInvoiceItem_organizationId_invoiceId_fkey" FOREIGN KEY ("organizationId", "invoiceId") REFERENCES "SupplierInvoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoiceItem" ADD CONSTRAINT "SupplierInvoiceItem_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoiceItem" ADD CONSTRAINT "SupplierInvoiceItem_organizationId_poItemId_fkey" FOREIGN KEY ("organizationId", "poItemId") REFERENCES "PurchaseOrderItem"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoicePurchaseOrder" ADD CONSTRAINT "SupplierInvoicePurchaseOrder_organizationId_invoiceId_fkey" FOREIGN KEY ("organizationId", "invoiceId") REFERENCES "SupplierInvoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoicePurchaseOrder" ADD CONSTRAINT "SupplierInvoicePurchaseOrder_organizationId_purchaseOrderI_fkey" FOREIGN KEY ("organizationId", "purchaseOrderId") REFERENCES "PurchaseOrder"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoiceReceiptAllocation" ADD CONSTRAINT "SupplierInvoiceReceiptAllocation_organizationId_invoiceIte_fkey" FOREIGN KEY ("organizationId", "invoiceItemId") REFERENCES "SupplierInvoiceItem"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoiceReceiptAllocation" ADD CONSTRAINT "SupplierInvoiceReceiptAllocation_organizationId_grnItemId_fkey" FOREIGN KEY ("organizationId", "grnItemId") REFERENCES "GoodsReceivedNoteItem"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoiceApproval" ADD CONSTRAINT "SupplierInvoiceApproval_organizationId_invoiceId_fkey" FOREIGN KEY ("organizationId", "invoiceId") REFERENCES "SupplierInvoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoiceAdjustment" ADD CONSTRAINT "SupplierInvoiceAdjustment_organizationId_invoiceId_fkey" FOREIGN KEY ("organizationId", "invoiceId") REFERENCES "SupplierInvoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoiceAdjustment" ADD CONSTRAINT "SupplierInvoiceAdjustment_currencyCode_fkey" FOREIGN KEY ("currencyCode") REFERENCES "Currency"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierInvoiceAdjustment" ADD CONSTRAINT "SupplierInvoiceAdjustment_organizationId_periodId_fkey" FOREIGN KEY ("organizationId", "periodId") REFERENCES "AccountingPeriod"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApLedgerEntry" ADD CONSTRAINT "ApLedgerEntry_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApLedgerEntry" ADD CONSTRAINT "ApLedgerEntry_organizationId_supplierId_fkey" FOREIGN KEY ("organizationId", "supplierId") REFERENCES "Supplier"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApLedgerEntry" ADD CONSTRAINT "ApLedgerEntry_currencyCode_fkey" FOREIGN KEY ("currencyCode") REFERENCES "Currency"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApLedgerEntry" ADD CONSTRAINT "ApLedgerEntry_organizationId_periodId_fkey" FOREIGN KEY ("organizationId", "periodId") REFERENCES "AccountingPeriod"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_organizationId_supplierId_fkey" FOREIGN KEY ("organizationId", "supplierId") REFERENCES "Supplier"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_currencyCode_fkey" FOREIGN KEY ("currencyCode") REFERENCES "Currency"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_organizationId_periodId_fkey" FOREIGN KEY ("organizationId", "periodId") REFERENCES "AccountingPeriod"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_organizationId_paymentId_fkey" FOREIGN KEY ("organizationId", "paymentId") REFERENCES "SupplierPayment"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_organizationId_invoiceId_fkey" FOREIGN KEY ("organizationId", "invoiceId") REFERENCES "SupplierInvoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_organizationId_reversalId_fkey" FOREIGN KEY ("organizationId", "reversalId") REFERENCES "PaymentReversal"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentReversal" ADD CONSTRAINT "PaymentReversal_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentReversal" ADD CONSTRAINT "PaymentReversal_organizationId_paymentId_fkey" FOREIGN KEY ("organizationId", "paymentId") REFERENCES "SupplierPayment"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentReversal" ADD CONSTRAINT "PaymentReversal_organizationId_periodId_fkey" FOREIGN KEY ("organizationId", "periodId") REFERENCES "AccountingPeriod"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCostLayer" ADD CONSTRAINT "InventoryCostLayer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCostLayer" ADD CONSTRAINT "InventoryCostLayer_organizationId_warehouseId_fkey" FOREIGN KEY ("organizationId", "warehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCostLayer" ADD CONSTRAINT "InventoryCostLayer_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCostLayer" ADD CONSTRAINT "InventoryCostLayer_currencyCode_fkey" FOREIGN KEY ("currencyCode") REFERENCES "Currency"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCostLayer" ADD CONSTRAINT "InventoryCostLayer_organizationId_originLayerId_fkey" FOREIGN KEY ("organizationId", "originLayerId") REFERENCES "InventoryCostLayer"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCostEvent" ADD CONSTRAINT "InventoryCostEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCostEvent" ADD CONSTRAINT "InventoryCostEvent_organizationId_warehouseId_fkey" FOREIGN KEY ("organizationId", "warehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCostEvent" ADD CONSTRAINT "InventoryCostEvent_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCostEvent" ADD CONSTRAINT "InventoryCostEvent_organizationId_layerId_fkey" FOREIGN KEY ("organizationId", "layerId") REFERENCES "InventoryCostLayer"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCostEvent" ADD CONSTRAINT "InventoryCostEvent_organizationId_stockMovementId_fkey" FOREIGN KEY ("organizationId", "stockMovementId") REFERENCES "StockMovement"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCostEvent" ADD CONSTRAINT "InventoryCostEvent_organizationId_periodId_fkey" FOREIGN KEY ("organizationId", "periodId") REFERENCES "AccountingPeriod"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FifoConsumption" ADD CONSTRAINT "FifoConsumption_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FifoConsumption" ADD CONSTRAINT "FifoConsumption_organizationId_layerId_fkey" FOREIGN KEY ("organizationId", "layerId") REFERENCES "InventoryCostLayer"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FifoConsumption" ADD CONSTRAINT "FifoConsumption_organizationId_warehouseId_fkey" FOREIGN KEY ("organizationId", "warehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FifoConsumption" ADD CONSTRAINT "FifoConsumption_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LandedCostDocument" ADD CONSTRAINT "LandedCostDocument_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LandedCostDocument" ADD CONSTRAINT "LandedCostDocument_currencyCode_fkey" FOREIGN KEY ("currencyCode") REFERENCES "Currency"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LandedCostAllocation" ADD CONSTRAINT "LandedCostAllocation_organizationId_landedCostDocumentId_fkey" FOREIGN KEY ("organizationId", "landedCostDocumentId") REFERENCES "LandedCostDocument"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LandedCostAllocation" ADD CONSTRAINT "LandedCostAllocation_organizationId_targetLayerId_fkey" FOREIGN KEY ("organizationId", "targetLayerId") REFERENCES "InventoryCostLayer"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================================
-- PHASE 5F-2b ADDITIVE DATABASE INTEGRITY CONSTRAINTS & TRIGGERS
-- ============================================================================

-- Required for non-overlapping AccountingPeriod exclusion constraint
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Organization"
  ADD CONSTRAINT "chk_org_qty_tolerance_range" CHECK ("invoiceQtyTolerancePct" >= 0 AND "invoiceQtyTolerancePct" <= 100),
  ADD CONSTRAINT "chk_org_price_tolerance_range" CHECK ("invoicePriceTolerancePct" >= 0 AND "invoicePriceTolerancePct" <= 100);

ALTER TABLE "Currency"
  ADD CONSTRAINT "chk_currency_minor_units" CHECK ("minorUnits" >= 0 AND "minorUnits" <= 4);

ALTER TABLE "ExchangeRate"
  ADD CONSTRAINT "chk_exchange_rate_positive" CHECK ("rate" > 0),
  ADD CONSTRAINT "chk_exchange_rate_distinct_currencies" CHECK ("fromCurrencyCode" <> "toCurrencyCode"),
  ADD CONSTRAINT "chk_exchange_rate_override_reason" CHECK ("source" <> 'MANUAL_OVERRIDE' OR ("overrideReason" IS NOT NULL AND length(trim("overrideReason")) > 0));

-- Prevent duplicate provider/override FX rates for the same org (including NULL global), pair, date, and source
CREATE UNIQUE INDEX "uq_exchange_rate_pair_date_source"
  ON "ExchangeRate" ("organizationId", "fromCurrencyCode", "toCurrencyCode", "rateDate", "source")
  NULLS NOT DISTINCT;

ALTER TABLE "AccountingPeriod"
  ADD CONSTRAINT "chk_accounting_period_date_order" CHECK ("endDate" >= "startDate"),
  ADD CONSTRAINT "excl_accounting_period_no_overlap" EXCLUDE USING gist (
    "organizationId" WITH =,
    daterange("startDate", "endDate", '[]') WITH &&
  );

ALTER TABLE "InvoiceApprovalThreshold"
  ADD CONSTRAINT "chk_threshold_min_nonneg" CHECK ("minBaseAmount" >= 0),
  ADD CONSTRAINT "chk_threshold_range" CHECK ("maxBaseAmount" IS NULL OR "maxBaseAmount" >= "minBaseAmount"),
  ADD CONSTRAINT "chk_threshold_approvers_positive" CHECK ("requiredApprovers" >= 1);

ALTER TABLE "SupplierInvoice"
  ADD CONSTRAINT "chk_invoice_fx_positive" CHECK ("fxRate" IS NULL OR "fxRate" > 0),
  ADD CONSTRAINT "chk_invoice_amounts_nonneg" CHECK (
    "subtotal" >= 0 AND "lineDiscountTotal" >= 0 AND "invoiceDiscountTotal" >= 0 AND
    "taxTotal" >= 0 AND "totalAmount" >= 0 AND "baseTotalAmount" >= 0 AND
    "debitAdjustmentTotal" >= 0 AND "creditAdjustmentTotal" >= 0 AND
    "settledAmount" >= 0 AND "outstandingAmount" >= 0
  ),
  ADD CONSTRAINT "chk_invoice_due_date_valid" CHECK ("dueDate" >= "invoiceDate"),
  ADD CONSTRAINT "chk_invoice_round_positive" CHECK ("submissionRound" >= 1),
  ADD CONSTRAINT "chk_invoice_approved_requires_fx" CHECK (
    "status" NOT IN ('APPROVED', 'POSTED') OR ("fxRate" IS NOT NULL AND "approvedAt" IS NOT NULL)
  ),
  ADD CONSTRAINT "chk_invoice_posted_requires_timestamp" CHECK (
    "status" <> 'POSTED' OR "postedAt" IS NOT NULL
  ),
  ADD CONSTRAINT "chk_invoice_norm_number_not_blank" CHECK (length(trim("normalizedInvoiceNumber")) > 0);

ALTER TABLE "SupplierInvoiceItem"
  ADD CONSTRAINT "chk_invoice_item_qty_positive" CHECK ("quantity" > 0),
  ADD CONSTRAINT "chk_invoice_item_unit_price_nonneg" CHECK ("unitPrice" >= 0),
  ADD CONSTRAINT "chk_invoice_item_tax_rate_range" CHECK ("taxRate" >= 0 AND "taxRate" <= 100);

ALTER TABLE "SupplierInvoiceReceiptAllocation"
  ADD CONSTRAINT "chk_receipt_alloc_qty_positive" CHECK ("allocatedQty" > 0),
  ADD CONSTRAINT "chk_receipt_alloc_amount_nonneg" CHECK ("allocatedAmount" >= 0);

ALTER TABLE "SupplierInvoiceApproval"
  ADD CONSTRAINT "chk_approval_round_positive" CHECK ("submissionRound" >= 1);

ALTER TABLE "SupplierInvoiceAdjustment"
  ADD CONSTRAINT "chk_adjustment_fx_positive" CHECK ("fxRate" > 0),
  ADD CONSTRAINT "chk_adjustment_amount_positive" CHECK ("amount" > 0 AND "baseAmount" > 0),
  ADD CONSTRAINT "chk_adjustment_sod" CHECK ("approvedByUserId" IS NULL OR "approvedByUserId" <> "createdByUserId");

ALTER TABLE "ApLedgerEntry"
  ADD CONSTRAINT "chk_ap_ledger_fx_positive" CHECK ("fxRate" > 0);

ALTER TABLE "SupplierPayment"
  ADD CONSTRAINT "chk_payment_amount_positive" CHECK ("amount" > 0),
  ADD CONSTRAINT "chk_payment_alloc_bounds" CHECK (
    "allocatedAmount" >= 0 AND "unallocatedAmount" >= 0 AND
    ("allocatedAmount" + "unallocatedAmount") = "amount"
  ),
  ADD CONSTRAINT "chk_payment_fx_positive" CHECK ("fxRate" IS NULL OR "fxRate" > 0),
  ADD CONSTRAINT "chk_payment_ref_not_blank" CHECK (length(trim("paymentReference")) > 0),
  ADD CONSTRAINT "chk_payment_posted_requires_fx" CHECK (
    "status" NOT IN ('POSTED', 'REVERSED') OR ("fxRate" IS NOT NULL AND "postedAt" IS NOT NULL)
  );

ALTER TABLE "PaymentAllocation"
  ADD CONSTRAINT "chk_pay_alloc_amounts_positive" CHECK ("paymentCurrencyAmount" > 0 AND "invoiceCurrencyAmount" > 0),
  ADD CONSTRAINT "chk_pay_alloc_fx_positive" CHECK ("settlementFxRate" > 0),
  ADD CONSTRAINT "chk_pay_alloc_reversal_pair" CHECK (
    ("reversedAt" IS NULL AND "reversalId" IS NULL) OR
    ("reversedAt" IS NOT NULL AND "reversalId" IS NOT NULL)
  );

ALTER TABLE "InventoryCostLayer"
  ADD CONSTRAINT "chk_cost_layer_qty_bounds" CHECK (
    "originalQty" > 0 AND "remainingQty" >= 0 AND "remainingQty" <= "originalQty"
  ),
  ADD CONSTRAINT "chk_cost_layer_unit_cost_nonneg" CHECK (
    "originalUnitCost" >= 0 AND "effectiveUnitCost" >= 0
  ),
  ADD CONSTRAINT "chk_cost_layer_closed_matches_qty" CHECK (
    ("isClosed" = true AND "remainingQty" = 0) OR
    ("isClosed" = false AND "remainingQty" > 0)
  );

ALTER TABLE "FifoConsumption"
  ADD CONSTRAINT "chk_fifo_consumption_positive" CHECK ("quantityConsumed" > 0 AND "unitCost" >= 0 AND "totalCost" >= 0);

ALTER TABLE "LandedCostDocument"
  ADD CONSTRAINT "chk_landed_cost_fx_positive" CHECK ("fxRate" > 0),
  ADD CONSTRAINT "chk_landed_cost_total_positive" CHECK ("totalAmount" > 0 AND "baseTotalAmount" > 0);

ALTER TABLE "LandedCostAllocation"
  ADD CONSTRAINT "chk_landed_alloc_nonneg" CHECK ("basisValue" >= 0 AND "allocatedAmountBase" >= 0 AND "unitCostIncrement" >= 0);

-- Database-level immutability guard for APPROVED / POSTED SupplierInvoice records
CREATE OR REPLACE FUNCTION "enforce_supplier_invoice_immutability"()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" IN ('APPROVED', 'POSTED') THEN
      RAISE EXCEPTION 'Cannot delete % invoice (%) — use debit/credit adjustments instead',
        OLD."status", OLD."id"
        USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD."status" IN ('APPROVED', 'POSTED') THEN
    IF NEW."organizationId" IS DISTINCT FROM OLD."organizationId"
      OR NEW."supplierId" IS DISTINCT FROM OLD."supplierId"
      OR NEW."invoiceNumber" IS DISTINCT FROM OLD."invoiceNumber"
      OR NEW."normalizedInvoiceNumber" IS DISTINCT FROM OLD."normalizedInvoiceNumber"
      OR NEW."currencyCode" IS DISTINCT FROM OLD."currencyCode"
      OR NEW."fxRate" IS DISTINCT FROM OLD."fxRate"
      OR NEW."fxRateDate" IS DISTINCT FROM OLD."fxRateDate"
      OR NEW."taxMode" IS DISTINCT FROM OLD."taxMode"
      OR NEW."subtotal" IS DISTINCT FROM OLD."subtotal"
      OR NEW."lineDiscountTotal" IS DISTINCT FROM OLD."lineDiscountTotal"
      OR NEW."invoiceDiscountTotal" IS DISTINCT FROM OLD."invoiceDiscountTotal"
      OR NEW."taxTotal" IS DISTINCT FROM OLD."taxTotal"
      OR NEW."totalAmount" IS DISTINCT FROM OLD."totalAmount"
      OR NEW."baseTotalAmount" IS DISTINCT FROM OLD."baseTotalAmount"
      OR NEW."invoiceDate" IS DISTINCT FROM OLD."invoiceDate"
      OR NEW."dueDate" IS DISTINCT FROM OLD."dueDate"
      OR NEW."createdByUserId" IS DISTINCT FROM OLD."createdByUserId"
    THEN
      RAISE EXCEPTION 'Immutable financial fields on % invoice (%) cannot be modified; use debit/credit adjustments',
        OLD."status", OLD."id"
        USING ERRCODE = 'restrict_violation';
    END IF;

    IF OLD."status" = 'POSTED' AND NEW."status" <> 'POSTED' THEN
      RAISE EXCEPTION 'POSTED invoice (%) cannot transition back to %', OLD."id", NEW."status"
        USING ERRCODE = 'restrict_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trg_supplier_invoice_immutable"
  BEFORE UPDATE OR DELETE ON "SupplierInvoice"
  FOR EACH ROW
  EXECUTE FUNCTION "enforce_supplier_invoice_immutability"();

-- Database-level Separation of Duties (SoD): Invoice creator cannot approve their own invoice
CREATE OR REPLACE FUNCTION "enforce_invoice_approval_sod"()
RETURNS TRIGGER AS $$
DECLARE
  v_creator_id TEXT;
BEGIN
  SELECT "createdByUserId" INTO v_creator_id
  FROM "SupplierInvoice"
  WHERE "organizationId" = NEW."organizationId"
    AND "id" = NEW."invoiceId";

  IF v_creator_id IS NOT NULL AND v_creator_id = NEW."approverUserId" THEN
    RAISE EXCEPTION 'Separation of duties violation: invoice creator (%) cannot approve invoice (%)',
      NEW."approverUserId", NEW."invoiceId"
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trg_invoice_approval_sod"
  BEFORE INSERT OR UPDATE ON "SupplierInvoiceApproval"
  FOR EACH ROW
  EXECUTE FUNCTION "enforce_invoice_approval_sod"();

-- Database-level immutability guard for append-only financial history tables
CREATE OR REPLACE FUNCTION "reject_immutable_ledger_mutation"()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; UPDATE and DELETE are forbidden', TG_TABLE_NAME
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trg_ap_ledger_immutable"
  BEFORE UPDATE OR DELETE ON "ApLedgerEntry"
  FOR EACH ROW EXECUTE FUNCTION "reject_immutable_ledger_mutation"();

CREATE TRIGGER "trg_cost_event_immutable"
  BEFORE UPDATE OR DELETE ON "InventoryCostEvent"
  FOR EACH ROW EXECUTE FUNCTION "reject_immutable_ledger_mutation"();

CREATE TRIGGER "trg_fifo_consumption_immutable"
  BEFORE UPDATE OR DELETE ON "FifoConsumption"
  FOR EACH ROW EXECUTE FUNCTION "reject_immutable_ledger_mutation"();

CREATE TRIGGER "trg_invoice_approval_immutable"
  BEFORE UPDATE OR DELETE ON "SupplierInvoiceApproval"
  FOR EACH ROW EXECUTE FUNCTION "reject_immutable_ledger_mutation"();

CREATE TRIGGER "trg_payment_reversal_immutable"
  BEFORE UPDATE OR DELETE ON "PaymentReversal"
  FOR EACH ROW EXECUTE FUNCTION "reject_immutable_ledger_mutation"();
