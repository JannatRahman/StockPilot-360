-- CreateEnum
CREATE TYPE "CheckoutAttemptStatus" AS ENUM (
    'SESSION_CREATING',
    'SESSION_CREATED',
    'COMPLETED',
    'EXPIRED',
    'RECONCILIATION_REQUIRED',
    'NO_SESSION_CONFIRMED'
);

-- CreateTable
CREATE TABLE "CheckoutAttempt" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "requestFingerprint" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "billingInterval" "BillingInterval" NOT NULL,
    "stripePriceId" TEXT NOT NULL,
    "stripeCustomerId" TEXT,
    "stripeCheckoutSessionId" TEXT,
    "status" "CheckoutAttemptStatus" NOT NULL DEFAULT 'SESSION_CREATING',
    "sessionCreateAttemptCount" INTEGER NOT NULL DEFAULT 0,
    "firstSessionCreateAttemptAt" TIMESTAMP(3),
    "lastSessionCreateAttemptAt" TIMESTAMP(3),
    "leaseExpiresAt" TIMESTAMP(3),
    "sessionCreatedAt" TIMESTAMP(3),
    "stripeSessionExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CheckoutAttempt_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CheckoutAttempt_session_status_requires_session_check" CHECK (
        "status" NOT IN ('SESSION_CREATED', 'COMPLETED', 'EXPIRED') OR "stripeCheckoutSessionId" IS NOT NULL
    ),
    CONSTRAINT "CheckoutAttempt_no_session_confirmed_invariants_check" CHECK (
        "status" <> 'NO_SESSION_CONFIRMED' OR ("stripeCheckoutSessionId" IS NULL AND "leaseExpiresAt" IS NULL)
    ),
    CONSTRAINT "CheckoutAttempt_terminal_states_clear_lease_check" CHECK (
        "status" NOT IN ('COMPLETED', 'EXPIRED', 'NO_SESSION_CONFIRMED') OR "leaseExpiresAt" IS NULL
    )
);

-- CreateTable: append-only reconciliation history (repository only inserts rows).
CREATE TABLE "CheckoutAttemptReconciliation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "actorType" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "evidenceType" TEXT NOT NULL,
    "evidenceReference" TEXT NOT NULL,
    "reconciledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CheckoutAttemptReconciliation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CheckoutAttemptReconciliation_actor_type_check" CHECK ("actorType" IN ('USER', 'SERVICE')),
    CONSTRAINT "CheckoutAttemptReconciliation_outcome_check" CHECK (
        "outcome" IN ('NO_SESSION_CONFIRMED', 'SESSION_CREATED', 'COMPLETED', 'EXPIRED')
    ),
    CONSTRAINT "CheckoutAttemptReconciliation_evidence_type_check" CHECK (
        "evidenceType" IN ('STRIPE_API', 'STRIPE_DASHBOARD', 'OPERATOR_RECORD')
    )
);

-- CreateIndex
CREATE UNIQUE INDEX "CheckoutAttempt_organizationId_requestKey_key"
ON "CheckoutAttempt"("organizationId", "requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "CheckoutAttempt_stripeCheckoutSessionId_key"
ON "CheckoutAttempt"("stripeCheckoutSessionId");

CREATE UNIQUE INDEX "CheckoutAttempt_organizationId_id_key"
ON "CheckoutAttempt"("organizationId", "id");

CREATE INDEX "CheckoutAttemptReconciliation_organizationId_attemptId_reconciledAt_idx"
ON "CheckoutAttemptReconciliation"("organizationId", "attemptId", "reconciledAt");

-- CreateIndex
CREATE INDEX "CheckoutAttempt_organizationId_status_createdAt_idx"
ON "CheckoutAttempt"("organizationId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "CheckoutAttempt_status_leaseExpiresAt_idx"
ON "CheckoutAttempt"("status", "leaseExpiresAt");

-- CreateIndex
CREATE INDEX "CheckoutAttempt_status_firstSessionCreateAttemptAt_idx"
ON "CheckoutAttempt"("status", "firstSessionCreateAttemptAt");

-- CreateIndex
CREATE INDEX "CheckoutAttempt_status_lastSessionCreateAttemptAt_idx"
ON "CheckoutAttempt"("status", "lastSessionCreateAttemptAt");

-- AddForeignKey
ALTER TABLE "CheckoutAttempt"
ADD CONSTRAINT "CheckoutAttempt_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CheckoutAttemptReconciliation"
ADD CONSTRAINT "CheckoutAttemptReconciliation_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CheckoutAttemptReconciliation"
ADD CONSTRAINT "CheckoutAttemptReconciliation_organizationId_attemptId_fkey"
FOREIGN KEY ("organizationId", "attemptId") REFERENCES "CheckoutAttempt"("organizationId", "id")
ON DELETE RESTRICT ON UPDATE CASCADE;
