-- Additive Phase 5C-1 sales schema. This migration does not alter or remove
-- existing tables, columns, indexes, constraints, or enum values.

CREATE TYPE "SalesOrderStatus" AS ENUM (
    'DRAFT',
    'CONFIRMED',
    'FULFILLED',
    'CANCELLED'
);

CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SalesOrder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "status" "SalesOrderStatus" NOT NULL DEFAULT 'DRAFT',
    "confirmedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "fulfilledAt" TIMESTAMP(3),
    "note" TEXT,
    "createdByUserId" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesOrder_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SalesOrderItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "salesOrderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "reservationId" TEXT,
    "quantity" DECIMAL(18,4) NOT NULL,
    "unitPrice" DECIMAL(18,4) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesOrderItem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SalesOrderItem_quantity_positive" CHECK ("quantity" > 0),
    CONSTRAINT "SalesOrderItem_unitPrice_non_negative" CHECK ("unitPrice" >= 0)
);

CREATE UNIQUE INDEX "Customer_organizationId_id_key"
    ON "Customer"("organizationId", "id");
CREATE INDEX "Customer_organizationId_name_idx"
    ON "Customer"("organizationId", "name");
CREATE INDEX "Customer_organizationId_email_idx"
    ON "Customer"("organizationId", "email");

CREATE UNIQUE INDEX "SalesOrder_organizationId_orderNumber_key"
    ON "SalesOrder"("organizationId", "orderNumber");
CREATE UNIQUE INDEX "SalesOrder_organizationId_id_key"
    ON "SalesOrder"("organizationId", "id");
CREATE UNIQUE INDEX "SalesOrder_organizationId_idempotencyKey_key"
    ON "SalesOrder"("organizationId", "idempotencyKey");
CREATE INDEX "SalesOrder_organizationId_status_createdAt_idx"
    ON "SalesOrder"("organizationId", "status", "createdAt");
CREATE INDEX "SalesOrder_organizationId_customerId_createdAt_idx"
    ON "SalesOrder"("organizationId", "customerId", "createdAt");
CREATE INDEX "SalesOrder_organizationId_warehouseId_status_idx"
    ON "SalesOrder"("organizationId", "warehouseId", "status");
CREATE INDEX "SalesOrder_createdByUserId_idx"
    ON "SalesOrder"("createdByUserId");

CREATE UNIQUE INDEX "SalesOrderItem_organizationId_id_key"
    ON "SalesOrderItem"("organizationId", "id");
CREATE UNIQUE INDEX "SalesOrderItem_organizationId_salesOrderId_productId_key"
    ON "SalesOrderItem"("organizationId", "salesOrderId", "productId");
CREATE UNIQUE INDEX "SalesOrderItem_organizationId_reservationId_key"
    ON "SalesOrderItem"("organizationId", "reservationId");
CREATE INDEX "SalesOrderItem_organizationId_productId_idx"
    ON "SalesOrderItem"("organizationId", "productId");

ALTER TABLE "Customer"
    ADD CONSTRAINT "Customer_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SalesOrder"
    ADD CONSTRAINT "SalesOrder_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SalesOrder"
    ADD CONSTRAINT "SalesOrder_organizationId_customerId_fkey"
    FOREIGN KEY ("organizationId", "customerId") REFERENCES "Customer"("organizationId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SalesOrder"
    ADD CONSTRAINT "SalesOrder_organizationId_warehouseId_fkey"
    FOREIGN KEY ("organizationId", "warehouseId") REFERENCES "Warehouse"("organizationId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SalesOrder"
    ADD CONSTRAINT "SalesOrder_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SalesOrderItem"
    ADD CONSTRAINT "SalesOrderItem_organizationId_salesOrderId_fkey"
    FOREIGN KEY ("organizationId", "salesOrderId") REFERENCES "SalesOrder"("organizationId", "id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SalesOrderItem"
    ADD CONSTRAINT "SalesOrderItem_organizationId_productId_fkey"
    FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SalesOrderItem"
    ADD CONSTRAINT "SalesOrderItem_organizationId_reservationId_fkey"
    FOREIGN KEY ("organizationId", "reservationId") REFERENCES "Reservation"("organizationId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
