-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('ACTIVE', 'RELEASED', 'CONSUMED');

-- CreateTable
CREATE TABLE "Reservation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "reference" TEXT,
    "note" TEXT,
    "createdByUserId" TEXT,
    "releasedByUserId" TEXT,
    "consumedByUserId" TEXT,
    "idempotencyKey" TEXT,
    "releaseIdempotencyKey" TEXT,
    "consumeIdempotencyKey" TEXT,
    "releasedAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reservation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Reservation_organizationId_status_createdAt_idx" ON "Reservation"("organizationId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Reservation_organizationId_productId_warehouseId_status_idx" ON "Reservation"("organizationId", "productId", "warehouseId", "status");

-- CreateIndex
CREATE INDEX "Reservation_createdByUserId_idx" ON "Reservation"("createdByUserId");

-- CreateIndex
CREATE UNIQUE INDEX "Reservation_organizationId_id_key" ON "Reservation"("organizationId", "id");

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_organizationId_productId_fkey" FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_organizationId_warehouseId_fkey" FOREIGN KEY ("organizationId", "warehouseId") REFERENCES "Warehouse"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_releasedByUserId_fkey" FOREIGN KEY ("releasedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_consumedByUserId_fkey" FOREIGN KEY ("consumedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CheckConstraints: enforce strictly positive reservation quantity
ALTER TABLE "Reservation"
ADD CONSTRAINT "Reservation_quantity_positive" CHECK ("quantity" > 0);

-- CreateIndex: enforce organization-scoped idempotency for reserve, release, and consume
CREATE UNIQUE INDEX "Reservation_organizationId_idempotencyKey_key"
ON "Reservation"("organizationId", "idempotencyKey")
WHERE "idempotencyKey" IS NOT NULL;

CREATE UNIQUE INDEX "Reservation_organizationId_releaseIdempotencyKey_key"
ON "Reservation"("organizationId", "releaseIdempotencyKey")
WHERE "releaseIdempotencyKey" IS NOT NULL;

CREATE UNIQUE INDEX "Reservation_organizationId_consumeIdempotencyKey_key"
ON "Reservation"("organizationId", "consumeIdempotencyKey")
WHERE "consumeIdempotencyKey" IS NOT NULL;
