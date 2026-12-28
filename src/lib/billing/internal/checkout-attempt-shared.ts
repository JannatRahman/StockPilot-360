import type { BillingInterval as PrismaBillingInterval } from "@/generated/prisma/client";
import type { BillingCycle } from "../plans";

export type CheckoutAttemptStatus =
  | "SESSION_CREATING" | "SESSION_CREATED" | "COMPLETED" | "EXPIRED"
  | "RECONCILIATION_REQUIRED" | "NO_SESSION_CONFIRMED";

export interface CheckoutAttemptRecord {
  id: string;
  organizationId: string;
  requestKey: string;
  requestFingerprint: string;
  planId: string;
  billingCycle: BillingCycle;
  stripePriceId: string;
  stripeCustomerId: string | null;
  stripeCheckoutSessionId: string | null;
  status: CheckoutAttemptStatus;
  sessionCreateAttemptCount: number;
  lastSessionCreateAttemptAt: string | null;
  leaseExpiresAt: string | null;
  sessionCreatedAt: string | null;
  stripeSessionExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CheckoutAttemptLookup = Pick<CheckoutAttemptRecord,
  "id" | "organizationId" | "planId" | "billingCycle" | "stripePriceId" |
  "stripeCustomerId" | "stripeCheckoutSessionId" | "status" | "stripeSessionExpiresAt">;

export type CheckoutAttemptRow = {
  id: string;
  organizationId: string;
  requestKey: string;
  requestFingerprint: string;
  planId: string;
  billingInterval: PrismaBillingInterval;
  stripePriceId: string;
  stripeCustomerId: string | null;
  stripeCheckoutSessionId: string | null;
  status: CheckoutAttemptStatus;
  sessionCreateAttemptCount: number;
  firstSessionCreateAttemptAt: Date | null;
  lastSessionCreateAttemptAt: Date | null;
  leaseExpiresAt: Date | null;
  sessionCreatedAt: Date | null;
  stripeSessionExpiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CheckoutAttemptLookupRow = Pick<CheckoutAttemptRow,
  "id" | "organizationId" | "planId" | "billingInterval" | "stripePriceId" |
  "stripeCustomerId" | "stripeCheckoutSessionId" | "status" | "stripeSessionExpiresAt">;

const INTERVAL_FROM_PRISMA: Record<PrismaBillingInterval, BillingCycle> = {
  MONTHLY: "monthly",
  ANNUAL: "annual",
};

const toIso = (value: Date | null): string | null => value?.toISOString() ?? null;

export function mapCheckoutAttempt(row: CheckoutAttemptRow): CheckoutAttemptRecord {
  return {
    id: row.id, organizationId: row.organizationId, requestKey: row.requestKey,
    requestFingerprint: row.requestFingerprint, planId: row.planId,
    billingCycle: INTERVAL_FROM_PRISMA[row.billingInterval], stripePriceId: row.stripePriceId,
    stripeCustomerId: row.stripeCustomerId, stripeCheckoutSessionId: row.stripeCheckoutSessionId,
    status: row.status, sessionCreateAttemptCount: row.sessionCreateAttemptCount,
    lastSessionCreateAttemptAt: toIso(row.lastSessionCreateAttemptAt),
    leaseExpiresAt: toIso(row.leaseExpiresAt), sessionCreatedAt: toIso(row.sessionCreatedAt),
    stripeSessionExpiresAt: toIso(row.stripeSessionExpiresAt),
    createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapCheckoutAttemptLookup(row: CheckoutAttemptLookupRow): CheckoutAttemptLookup {
  return {
    id: row.id, organizationId: row.organizationId, planId: row.planId,
    billingCycle: INTERVAL_FROM_PRISMA[row.billingInterval], stripePriceId: row.stripePriceId,
    stripeCustomerId: row.stripeCustomerId, stripeCheckoutSessionId: row.stripeCheckoutSessionId,
    status: row.status, stripeSessionExpiresAt: toIso(row.stripeSessionExpiresAt),
  };
}
