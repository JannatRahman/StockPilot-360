-- Additive extensions to canonical tables. Existing canonical fields and constraints are preserved.
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'SUBMITTED';
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'APPROVED';
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'SENT_TO_SUPPLIER';
ALTER TYPE "SalesOrderStatus" ADD VALUE 'PENDING';
ALTER TYPE "SalesOrderStatus" ADD VALUE 'RESERVED';
ALTER TYPE "SalesOrderStatus" ADD VALUE 'PACKED';
ALTER TYPE "SalesOrderStatus" ADD VALUE 'DISPATCHED';
ALTER TYPE "SalesOrderStatus" ADD VALUE 'DELIVERED';

CREATE TYPE "SupplierStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'BLOCKED');
CREATE TYPE "LandedCostAllocationMethod" AS ENUM ('QUANTITY', 'VALUE', 'WEIGHT', 'VOLUME');

ALTER TABLE "Organization"
  ADD COLUMN "baseCurrencyCode" CHAR(3),
  ADD COLUMN "baseCurrencyLockedAt" TIMESTAMP(3),
  ADD COLUMN "defaultLandedCostMethod" "LandedCostAllocationMethod" NOT NULL DEFAULT 'VALUE',
  ADD COLUMN "invoicePriceTolerancePct" DECIMAL(7,4) NOT NULL DEFAULT 2,
  ADD COLUMN "invoiceQtyTolerancePct" DECIMAL(7,4) NOT NULL DEFAULT 0,
  ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'UTC';

ALTER TABLE "Product"
  ADD COLUMN "volumeM3" DECIMAL(14,4),
  ADD COLUMN "weightKg" DECIMAL(14,4);

ALTER TABLE "Supplier"
  ADD COLUMN "taxId" TEXT,
  ADD COLUMN "status" "SupplierStatus" NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN "paymentTermsDays" INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN "defaultCurrency" CHAR(3);

-- Preserve the old boolean field while deriving the new status for existing suppliers.
UPDATE "Supplier" SET "status" = 'INACTIVE' WHERE "isActive" = false;

ALTER TABLE "StockMovement" ADD COLUMN "businessDate" DATE;
