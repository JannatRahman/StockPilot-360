import "server-only";

import { randomUUID } from "node:crypto";

import {
  BillingInterval as PrismaBillingInterval,
  SubscriptionStatus as PrismaSubscriptionStatus,
} from "@/generated/prisma/client";
import type {
  OrganizationSubscription,
  Prisma,
  PrismaClient,
  SubscriptionPayment,
} from "@/generated/prisma/client";
import { getPrisma } from "@/server/shared/database/prisma";
import { CHECKOUT_STRIPE_IDEMPOTENCY_SAFE_RETRY_WINDOW_MS } from "./checkout-policy";
import {
  mapCheckoutAttempt,
  mapCheckoutAttemptLookup,
  type CheckoutAttemptLookupRow,
  type CheckoutAttemptRow,
  type CheckoutAttemptStatus,
  type CheckoutAttemptRecord,
  type CheckoutAttemptLookup,
} from "./internal/checkout-attempt-shared";
export type { CheckoutAttemptStatus, CheckoutAttemptRecord, CheckoutAttemptLookup } from "./internal/checkout-attempt-shared";
import { getTrustedPlan, resolvePlanFromStripePriceId, type BillingCycle } from "./plans";
import type {
  PersistedOrgSubscription,
  PersistedSubscriptionPayment,
  PersistedSubscriptionStatus,
} from "./store";

export type BillingRepositoryErrorCode =
  | "INVALID_INPUT"
  | "UNKNOWN_PLAN"
  | "STRIPE_PRICE_MISMATCH"
  | "SUBSCRIPTION_NOT_FOUND"
  | "ORGANIZATION_NOT_FOUND"
  | "UNIQUE_CONSTRAINT_CONFLICT"
  | "STRIPE_MAPPING_CONFLICT"
  | "PAYMENT_ORGANIZATION_CONFLICT"
  | "WEBHOOK_EVENT_ALREADY_PROCESSED"
  | "CHECKOUT_ATTEMPT_CONFLICT"
  | "CHECKOUT_ATTEMPT_ACTIVE"
  | "CHECKOUT_ATTEMPT_NOT_FOUND"
  | "CHECKOUT_ATTEMPT_LEASE_UNAVAILABLE"
  | "CHECKOUT_ATTEMPT_LEASE_EXPIRED"
  | "CHECKOUT_ATTEMPT_SESSION_CONFLICT"
  | "CHECKOUT_ATTEMPT_CUSTOMER_CONFLICT"
  | "CHECKOUT_ATTEMPT_INVALID_TRANSITION"
  | "CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED"
  | "CHECKOUT_ATTEMPT_RECONCILIATION_EVIDENCE_REQUIRED";

export class BillingRepositoryError extends Error {
  readonly code: BillingRepositoryErrorCode;

  constructor(code: BillingRepositoryErrorCode, message: string) {
    super(message);
    this.name = "BillingRepositoryError";
    this.code = code;
  }
}

const STATUS_TO_PRISMA: Record<PersistedSubscriptionStatus, PrismaSubscriptionStatus> = {
  active: "ACTIVE",
  trialing: "TRIALING",
  past_due: "PAST_DUE",
  unpaid: "UNPAID",
  canceled: "CANCELED",
  incomplete: "INCOMPLETE",
  incomplete_expired: "INCOMPLETE_EXPIRED",
};

const STATUS_FROM_PRISMA: Record<PrismaSubscriptionStatus, PersistedSubscriptionStatus> = {
  ACTIVE: "active",
  TRIALING: "trialing",
  PAST_DUE: "past_due",
  UNPAID: "unpaid",
  CANCELED: "canceled",
  INCOMPLETE: "incomplete",
  INCOMPLETE_EXPIRED: "incomplete_expired",
};

const INTERVAL_TO_PRISMA: Record<BillingCycle, PrismaBillingInterval> = {
  monthly: "MONTHLY",
  annual: "ANNUAL",
};

const INTERVAL_FROM_PRISMA: Record<PrismaBillingInterval, BillingCycle> = {
  MONTHLY: "monthly",
  ANNUAL: "annual",
};

export interface CreateSubscriptionInput {
  planId: string;
  status: PersistedSubscriptionStatus;
  billingCycle: BillingCycle;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  stripePriceId?: string | null;
  currentPeriodStart?: string | null;
  currentPeriodEnd?: string | null;
  cancelAtPeriodEnd?: boolean;
  canceledAt?: string | null;
}

/** Stripe identifiers are set only when a caller has validated the Stripe result. */
export interface UpdateSubscriptionInput {
  planId?: string;
  status?: PersistedSubscriptionStatus;
  billingCycle?: BillingCycle;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  stripePriceId?: string | null;
  currentPeriodStart?: string | null;
  currentPeriodEnd?: string | null;
  cancelAtPeriodEnd?: boolean;
  canceledAt?: string | null;
}

export interface UpsertPaymentInput {
  stripeInvoiceId: string;
  stripeCustomerId?: string | null;
  stripePaymentIntentId?: string | null;
  amountCents: number;
  currency: string;
  status: string;
  invoiceUrl?: string | null;
  /** Must be supplied from a Stripe timestamp or an explicitly defined business timestamp. */
  paidAt: string;
}

export interface PaymentReadOptions {
  skip?: number;
  take?: number;
}

export interface ProcessedWebhookEvent {
  stripeEventId: string;
  eventType: string;
  status: string;
  processedAt: string;
}

export interface CheckoutAttemptRequest {
  requestKey: string;
  requestFingerprint: string;
  planId: string;
  billingCycle: BillingCycle;
  stripePriceId: string;
}

export interface CheckoutLifecycleEventInput {
  organizationId: string;
  attemptId: string;
  stripeCustomerId: string;
  stripeCheckoutSessionId: string;
  nextStatus: "COMPLETED" | "EXPIRED";
  stripeSessionExpiresAt?: string | null;
}

export type CheckoutLifecycleEventResult = Pick<
  CheckoutAttemptLookup,
  "id" | "organizationId" | "stripeCustomerId" | "stripeCheckoutSessionId" | "status"
>;

/**
 * Persistence-only webhook adapter. It does not verify Stripe signatures;
 * callers must pass an event only after server-side signature verification.
 */
export interface CheckoutWebhookPersistence {
  applyCheckoutLifecycleEvent(
    event: CheckoutLifecycleEventInput,
  ): Promise<CheckoutLifecycleEventResult>;
}

export interface CheckoutAttemptClaim {
  attempt: CheckoutAttemptRecord;
  /** Exact database-returned lease expiry, used as the fencing token. */
  leaseExpiresAt: string;
}

export interface CheckoutAttemptClaimOptions {
  leaseDurationMs: number;
}

export type CheckoutReconciliationActor =
  | { type: "USER"; id: string }
  | { type: "SERVICE"; id: string };

/** Server verified identity plus a reference to authoritative reconciliation evidence. */
export interface CheckoutReconciliationEvidence {
  actor: CheckoutReconciliationActor;
  evidenceType: "STRIPE_API" | "STRIPE_DASHBOARD" | "OPERATOR_RECORD";
  evidenceReference: string;
}

export interface CheckoutNoSessionConfirmation {
  evidence: CheckoutReconciliationEvidence;
}

export interface CheckoutSessionReconciliation {
  evidence: CheckoutReconciliationEvidence;
}

export interface BillingRepositoryOperations {
  findSubscriptionByOrganizationId(
    organizationId: string,
  ): Promise<PersistedOrgSubscription | null>;
  createSubscription(
    organizationId: string,
    input: CreateSubscriptionInput,
  ): Promise<PersistedOrgSubscription>;
  updateSubscription(
    organizationId: string,
    input: UpdateSubscriptionInput,
  ): Promise<PersistedOrgSubscription>;
  associateStripeCustomerId(
    organizationId: string,
    stripeCustomerId: string,
  ): Promise<string>;
  findStripeCustomerIdForOrganization(organizationId: string): Promise<string | null>;
  listPaymentsForOrganization(
    organizationId: string,
    options?: PaymentReadOptions,
  ): Promise<PersistedSubscriptionPayment[]>;
  upsertPaymentByInvoice(
    organizationId: string,
    input: UpsertPaymentInput,
  ): Promise<PersistedSubscriptionPayment>;
  findOrganizationIdByStripeCustomerId(stripeCustomerId: string): Promise<string | null>;
  findOrganizationIdByStripeSubscriptionId(stripeSubscriptionId: string): Promise<string | null>;
  findOrganizationIdByStripeIds(input: {
    stripeCustomerId?: string | null;
    stripeSubscriptionId?: string | null;
  }): Promise<string | null>;
  hasProcessedWebhookEvent(stripeEventId: string): Promise<boolean>;
  createProcessedWebhookEvent(
    stripeEventId: string,
    eventType: string,
  ): Promise<ProcessedWebhookEvent>;
  getOrCreateCheckoutAttempt(
    organizationId: string,
    request: CheckoutAttemptRequest,
  ): Promise<CheckoutAttemptRecord>;
  bindCheckoutAttemptCustomerId(
    organizationId: string,
    attemptId: string,
    stripeCustomerId: string,
  ): Promise<CheckoutAttemptLookup>;
  findCheckoutAttemptById(
    organizationId: string,
    attemptId: string,
  ): Promise<CheckoutAttemptLookup | null>;
  findCheckoutAttemptByStripeSessionId(
    organizationId: string,
    stripeCheckoutSessionId: string,
  ): Promise<CheckoutAttemptLookup | null>;
  claimCheckoutAttempt(
    organizationId: string,
    attemptId: string,
    options: CheckoutAttemptClaimOptions,
  ): Promise<CheckoutAttemptClaim>;
  claimCheckoutAttemptForReconciliation(
    organizationId: string,
    attemptId: string,
    leaseDurationMs: number,
  ): Promise<CheckoutAttemptClaim>;
  persistCheckoutSession(
    organizationId: string,
    attemptId: string,
    leaseExpiresAt: string,
    stripeCheckoutSessionId: string,
    stripeSessionExpiresAt?: string | null,
  ): Promise<CheckoutAttemptRecord>;
  markCheckoutAttemptReconciliationRequired(
    organizationId: string,
    attemptId: string,
    leaseExpiresAt: string,
  ): Promise<CheckoutAttemptRecord>;
  transitionCheckoutAttempt(
    organizationId: string,
    attemptId: string,
    leaseExpiresAt: string,
    stripeCheckoutSessionId: string,
    nextStatus: "COMPLETED" | "EXPIRED",
  ): Promise<CheckoutAttemptRecord>;
  confirmCheckoutAttemptHasNoSession(
    organizationId: string,
    attemptId: string,
    leaseExpiresAt: string,
    confirmation: CheckoutNoSessionConfirmation,
  ): Promise<CheckoutAttemptRecord>;
  reconcileCheckoutAttemptWithSession(
    organizationId: string,
    attemptId: string,
    leaseExpiresAt: string,
    stripeCheckoutSessionId: string,
    nextStatus: "SESSION_CREATED" | "COMPLETED" | "EXPIRED",
    reconciliation: CheckoutSessionReconciliation,
    stripeSessionExpiresAt?: string | null,
  ): Promise<CheckoutAttemptRecord>;
}

type CheckoutAttemptOperationName =
  | "getOrCreateCheckoutAttempt"
  | "bindCheckoutAttemptCustomerId"
  | "findCheckoutAttemptById"
  | "findCheckoutAttemptByStripeSessionId"
  | "claimCheckoutAttempt"
  | "claimCheckoutAttemptForReconciliation"
  | "persistCheckoutSession"
  | "markCheckoutAttemptReconciliationRequired"
  | "transitionCheckoutAttempt"
  | "confirmCheckoutAttemptHasNoSession"
  | "reconcileCheckoutAttemptWithSession";

export type CheckoutAttemptTransactionOperations = Pick<
  BillingRepositoryOperations,
  CheckoutAttemptOperationName
>;

export type GeneralBillingTransactionOperations = Omit<
  BillingRepositoryOperations,
  CheckoutAttemptOperationName
>;

type InternalBillingRepositoryOperations = BillingRepositoryOperations & {
  applyCheckoutLifecycleEvent(
    event: CheckoutLifecycleEventInput,
  ): Promise<CheckoutLifecycleEventResult>;
};

export interface BillingRepository extends BillingRepositoryOperations {
  /**
   * Runs local billing writes and the processed-event insert atomically. Do not
   * perform Stripe network requests inside this callback.
   */
  transaction<T>(work: (tx: GeneralBillingTransactionOperations) => Promise<T>): Promise<T>;
  /** Runs checkout-attempt persistence under the isolation required by its organization lock. */
  checkoutAttemptTransaction<T>(
    work: (tx: CheckoutAttemptTransactionOperations) => Promise<T>,
  ): Promise<T>;
}

type BillingDbClient = PrismaClient | Prisma.TransactionClient;
type TransactionRunner = <T>(
  work: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { isolationLevel?: Prisma.TransactionIsolationLevel },
) => Promise<T>;

function repoError(code: BillingRepositoryErrorCode, message: string): BillingRepositoryError {
  return new BillingRepositoryError(code, message);
}

function withoutCheckoutAttemptOperations(
  operations: InternalBillingRepositoryOperations,
): GeneralBillingTransactionOperations {
  const {
    getOrCreateCheckoutAttempt: _getOrCreateCheckoutAttempt,
    bindCheckoutAttemptCustomerId: _bindCheckoutAttemptCustomerId,
    findCheckoutAttemptById: _findCheckoutAttemptById,
    findCheckoutAttemptByStripeSessionId: _findCheckoutAttemptByStripeSessionId,
    claimCheckoutAttempt: _claimCheckoutAttempt,
    claimCheckoutAttemptForReconciliation: _claimCheckoutAttemptForReconciliation,
    persistCheckoutSession: _persistCheckoutSession,
    markCheckoutAttemptReconciliationRequired: _markCheckoutAttemptReconciliationRequired,
    transitionCheckoutAttempt: _transitionCheckoutAttempt,
    confirmCheckoutAttemptHasNoSession: _confirmCheckoutAttemptHasNoSession,
    reconcileCheckoutAttemptWithSession: _reconcileCheckoutAttemptWithSession,
    applyCheckoutLifecycleEvent: _applyCheckoutLifecycleEvent,
    ...generalOperations
  } = operations;
  return generalOperations;
}

function checkoutAttemptOperations(
  operations: BillingRepositoryOperations,
): CheckoutAttemptTransactionOperations {
  return {
    getOrCreateCheckoutAttempt: operations.getOrCreateCheckoutAttempt,
    bindCheckoutAttemptCustomerId: operations.bindCheckoutAttemptCustomerId,
    findCheckoutAttemptById: operations.findCheckoutAttemptById,
    findCheckoutAttemptByStripeSessionId: operations.findCheckoutAttemptByStripeSessionId,
    claimCheckoutAttempt: operations.claimCheckoutAttempt,
    claimCheckoutAttemptForReconciliation: operations.claimCheckoutAttemptForReconciliation,
    persistCheckoutSession: operations.persistCheckoutSession,
    markCheckoutAttemptReconciliationRequired: operations.markCheckoutAttemptReconciliationRequired,
    transitionCheckoutAttempt: operations.transitionCheckoutAttempt,
    confirmCheckoutAttemptHasNoSession: operations.confirmCheckoutAttemptHasNoSession,
    reconcileCheckoutAttemptWithSession: operations.reconcileCheckoutAttemptWithSession,
  };
}

function hasPrismaCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === code
  );
}

function isUniqueConstraintError(error: unknown): boolean {
  if (hasPrismaCode(error, "P2002") || hasPrismaCode(error, "23505")) return true;
  if (typeof error !== "object" || error === null || !("meta" in error)) return false;
  const meta = (error as { meta?: unknown }).meta;
  return (
    typeof meta === "object" &&
    meta !== null &&
    "code" in meta &&
    (meta as { code?: unknown }).code === "23505"
  );
}

function trustedPlanName(planId: string): string {
  const plan = getTrustedPlan(planId);
  if (!plan) {
    throw repoError("UNKNOWN_PLAN", `Unknown server-configured billing plan: ${planId}.`);
  }
  return plan.name;
}

function validatePriceMapping(planId: string, billingCycle: BillingCycle, stripePriceId: string | null) {
  trustedPlanName(planId);
  if (stripePriceId === null) return;

  const resolved = resolvePlanFromStripePriceId(stripePriceId);
  if (!resolved || resolved.planId !== planId || resolved.billingCycle !== billingCycle) {
    throw repoError(
      "STRIPE_PRICE_MISMATCH",
      "Stripe price ID does not match the server-configured plan and billing interval.",
    );
  }
}

function toDate(value: string | null | undefined, field: string): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw repoError("INVALID_INPUT", `${field} must be a valid ISO-compatible date.`);
  }
  return date;
}

function toIso(value: Date | null): string | null {
  return value?.toISOString() ?? null;
}

function mapSubscription(
  row: OrganizationSubscription & { organization: { name: string } },
  stripeCustomerId: string | null,
): PersistedOrgSubscription {
  return {
    organizationId: row.organizationId,
    organizationName: row.organization.name,
    stripeCustomerId,
    stripeSubscriptionId: row.stripeSubscriptionId,
    stripePriceId: row.stripePriceId,
    planId: row.planId,
    planName: trustedPlanName(row.planId),
    status: STATUS_FROM_PRISMA[row.status],
    billingCycle: INTERVAL_FROM_PRISMA[row.billingInterval],
    currentPeriodStart: toIso(row.currentPeriodStart),
    currentPeriodEnd: toIso(row.currentPeriodEnd),
    cancelAtPeriodEnd: row.cancelAtPeriodEnd,
    canceledAt: toIso(row.canceledAt),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function readOrganizationStripeCustomerId(
  db: BillingDbClient,
  organizationId: string,
): Promise<string | null> {
  // Raw SQL keeps this repository compatible with the checked-in generated
  // client until it is regenerated after the schema migration is approved.
  const rows = await db.$queryRaw<Array<{ stripeCustomerId: string | null }>>`
    SELECT "stripeCustomerId"
    FROM "Organization"
    WHERE "id" = ${organizationId}
  `;
  return rows[0]?.stripeCustomerId ?? null;
}

async function resolveSubscriptionStripeCustomerId(
  db: BillingDbClient,
  row: OrganizationSubscription,
): Promise<string | null> {
  const organizationCustomerId = await readOrganizationStripeCustomerId(db, row.organizationId);
  if (
    organizationCustomerId && row.stripeCustomerId &&
    organizationCustomerId !== row.stripeCustomerId
  ) {
    throw repoError(
      "STRIPE_MAPPING_CONFLICT",
      "Organization and subscription Stripe customer mappings disagree.",
    );
  }
  return organizationCustomerId ?? row.stripeCustomerId;
}

async function findStripeCustomerOwners(
  db: BillingDbClient,
  stripeCustomerId: string,
): Promise<string[]> {
  const rows = await db.$queryRaw<Array<{ organizationId: string }>>`
    SELECT "id" AS "organizationId"
    FROM "Organization"
    WHERE "stripeCustomerId" = ${stripeCustomerId}
    UNION
    SELECT "organizationId"
    FROM "OrganizationSubscription"
    WHERE "stripeCustomerId" = ${stripeCustomerId}
  `;
  return rows.map((row) => row.organizationId);
}

async function associateStripeCustomerIdInClient(
  db: BillingDbClient,
  organizationId: string,
  stripeCustomerId: string,
): Promise<string> {
  const normalizedCustomerId = stripeCustomerId.trim();
  if (!normalizedCustomerId) {
    throw repoError("INVALID_INPUT", "Stripe customer ID is required.");
  }

  const organizationRows = await db.$queryRaw<Array<{
    id: string;
    stripeCustomerId: string | null;
  }>>`
    SELECT "id", "stripeCustomerId"
    FROM "Organization"
    WHERE "id" = ${organizationId}
    FOR UPDATE
  `;
  const organization = organizationRows[0];
  if (!organization) {
    throw repoError("ORGANIZATION_NOT_FOUND", "Organization does not exist.");
  }

  const legacySubscription = await db.organizationSubscription.findUnique({
    where: { organizationId },
    select: { stripeCustomerId: true },
  });
  if (
    (organization.stripeCustomerId && organization.stripeCustomerId !== normalizedCustomerId) ||
    (legacySubscription?.stripeCustomerId &&
      legacySubscription.stripeCustomerId !== normalizedCustomerId)
  ) {
    throw repoError(
      "STRIPE_MAPPING_CONFLICT",
      "Organization already has a different Stripe customer ID.",
    );
  }

  const owners = await findStripeCustomerOwners(db, normalizedCustomerId);
  if (owners.some((ownerId) => ownerId !== organizationId)) {
    throw repoError(
      "STRIPE_MAPPING_CONFLICT",
      "Stripe customer ID is already associated with another organization.",
    );
  }

  try {
    const updatedOrganizations = await db.$queryRaw<Array<{ id: string }>>`
      UPDATE "Organization"
      SET "stripeCustomerId" = ${normalizedCustomerId}, "updatedAt" = CURRENT_TIMESTAMP
      WHERE "id" = ${organizationId}
        AND ("stripeCustomerId" IS NULL OR "stripeCustomerId" = ${normalizedCustomerId})
      RETURNING "id"
    `;
    if (updatedOrganizations.length === 0) {
      throw repoError(
        "STRIPE_MAPPING_CONFLICT",
        "Organization already has a different Stripe customer ID.",
      );
    }

    if (legacySubscription) {
      await db.organizationSubscription.update({
        where: { organizationId },
        data: { stripeCustomerId: normalizedCustomerId },
      });
    }
    return normalizedCustomerId;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw repoError(
        "STRIPE_MAPPING_CONFLICT",
        "Stripe customer ID is already associated with another organization.",
      );
    }
    throw error;
  }
}

function mapPayment(row: SubscriptionPayment): PersistedSubscriptionPayment {
  return {
    id: row.id,
    organizationId: row.organizationId,
    stripeInvoiceId: row.stripeInvoiceId,
    stripePaymentIntentId: row.stripePaymentIntentId,
    amountCents: row.amountCents,
    currency: row.currency,
    status: row.status,
    invoiceUrl: row.invoiceUrl,
    paidAt: row.paidAt.toISOString(),
  };
}

function mapWebhookEvent(row: {
  stripeEventId: string;
  eventType: string;
  status: string;
  processedAt: Date;
}): ProcessedWebhookEvent {
  return {
    stripeEventId: row.stripeEventId,
    eventType: row.eventType,
    status: row.status,
    processedAt: row.processedAt.toISOString(),
  };
}

function mapAttemptToLookup(attempt: CheckoutAttemptRecord): CheckoutAttemptLookup {
  return {
    id: attempt.id,
    organizationId: attempt.organizationId,
    planId: attempt.planId,
    billingCycle: attempt.billingCycle,
    stripePriceId: attempt.stripePriceId,
    stripeCustomerId: attempt.stripeCustomerId,
    stripeCheckoutSessionId: attempt.stripeCheckoutSessionId,
    status: attempt.status,
    stripeSessionExpiresAt: attempt.stripeSessionExpiresAt,
  };
}

function validateCheckoutAttemptRequest(request: CheckoutAttemptRequest): void {
  const fields: Array<[string, string]> = [
    ["requestKey", request.requestKey],
    ["requestFingerprint", request.requestFingerprint],
    ["planId", request.planId],
    ["stripePriceId", request.stripePriceId],
  ];
  if (fields.some(([, value]) => typeof value !== "string" || !value.trim())) {
    throw repoError("INVALID_INPUT", "Checkout attempt request fields must be non-empty strings.");
  }
  validatePriceMapping(request.planId, request.billingCycle, request.stripePriceId);
}

function dateToken(value: string, field: string): Date {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw repoError("INVALID_INPUT", `${field} must be a valid ISO-compatible date.`);
  }
  return parsed;
}

function validatePositiveMilliseconds(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw repoError("INVALID_INPUT", `${field} must be a positive safe integer.`);
  }
}

function validateReconciliationEvidence(evidence: CheckoutReconciliationEvidence): void {
  const actor = evidence?.actor;
  const validActor = actor && (actor.type === "USER" || actor.type === "SERVICE") &&
    typeof actor.id === "string" && actor.id.trim().length > 0 && actor.id.trim().length <= 200;
  const validType = ["STRIPE_API", "STRIPE_DASHBOARD", "OPERATOR_RECORD"].includes(evidence?.evidenceType);
  const reference = evidence?.evidenceReference;
  if (!validActor || !validType || typeof reference !== "string" ||
      !reference.trim() || reference.trim().length > 500) {
    throw repoError(
      "CHECKOUT_ATTEMPT_RECONCILIATION_EVIDENCE_REQUIRED",
      "A verified actor identity and valid authoritative reconciliation evidence are required.",
    );
  }
}

function validateStripeIdentifierOwner(
  owner: { organizationId: string } | null,
  organizationId: string,
  identifierType: "customer" | "subscription",
): void {
  if (owner && owner.organizationId !== organizationId) {
    throw repoError(
      "STRIPE_MAPPING_CONFLICT",
      `Stripe ${identifierType} ID is already associated with another organization.`,
    );
  }
}

function createOperations(
  db: BillingDbClient,
  runTransaction?: TransactionRunner,
): InternalBillingRepositoryOperations {
  const findSubscriptionByOrganizationId = async (organizationId: string) => {
    const row = await db.organizationSubscription.findUnique({
      where: { organizationId },
      include: { organization: { select: { name: true } } },
    });
    return row
      ? mapSubscription(row, await resolveSubscriptionStripeCustomerId(db, row))
      : null;
  };

  const createSubscription = async (
    organizationId: string,
    input: CreateSubscriptionInput,
  ) => {
    if (runTransaction) {
      return runTransaction((tx) =>
        createOperations(tx).createSubscription(organizationId, input),
      );
    }
    validatePriceMapping(input.planId, input.billingCycle, input.stripePriceId ?? null);
    const data: Prisma.OrganizationSubscriptionUncheckedCreateInput = {
      organizationId,
      planId: input.planId,
      status: STATUS_TO_PRISMA[input.status],
      billingInterval: INTERVAL_TO_PRISMA[input.billingCycle],
      stripeCustomerId: input.stripeCustomerId ?? null,
      stripeSubscriptionId: input.stripeSubscriptionId ?? null,
      stripePriceId: input.stripePriceId ?? null,
      currentPeriodStart: toDate(input.currentPeriodStart, "currentPeriodStart") ?? null,
      currentPeriodEnd: toDate(input.currentPeriodEnd, "currentPeriodEnd") ?? null,
      cancelAtPeriodEnd: input.cancelAtPeriodEnd ?? false,
      canceledAt: toDate(input.canceledAt, "canceledAt") ?? null,
    };

    try {
      if (input.stripeCustomerId) {
        await associateStripeCustomerIdInClient(db, organizationId, input.stripeCustomerId);
      }
      const row = await db.organizationSubscription.create({
        data,
        include: { organization: { select: { name: true } } },
      });
      return mapSubscription(row, await resolveSubscriptionStripeCustomerId(db, row));
    } catch (error) {
      if (hasPrismaCode(error, "P2002")) {
        throw repoError(
          "UNIQUE_CONSTRAINT_CONFLICT",
          "Organization or Stripe subscription mapping already exists.",
        );
      }
      if (hasPrismaCode(error, "P2003")) {
        throw repoError("ORGANIZATION_NOT_FOUND", "Organization does not exist.");
      }
      throw error;
    }
  };

  const updateSubscriptionInClient = async (
    client: BillingDbClient,
    organizationId: string,
    input: UpdateSubscriptionInput,
  ) => {
    const current = await client.organizationSubscription.findUnique({
      where: { organizationId },
      include: { organization: { select: { name: true } } },
    });
    if (!current) {
      throw repoError("SUBSCRIPTION_NOT_FOUND", "Organization subscription does not exist.");
    }

    const nextPlanId = input.planId ?? current.planId;
    const nextInterval = input.billingCycle ?? INTERVAL_FROM_PRISMA[current.billingInterval];
    const nextPriceId = input.stripePriceId === undefined
      ? current.stripePriceId
      : input.stripePriceId;
    validatePriceMapping(nextPlanId, nextInterval, nextPriceId);

    if (input.stripeCustomerId !== undefined) {
      await associateStripeCustomerIdInClient(client, organizationId, input.stripeCustomerId);
    }
    if (input.stripeSubscriptionId !== undefined) {
      const owner = await client.organizationSubscription.findUnique({
        where: { stripeSubscriptionId: input.stripeSubscriptionId },
        select: { organizationId: true },
      });
      validateStripeIdentifierOwner(owner, organizationId, "subscription");
    }

    const data: Prisma.OrganizationSubscriptionUncheckedUpdateInput = {};
    if (input.planId !== undefined) data.planId = input.planId;
    if (input.status !== undefined) data.status = STATUS_TO_PRISMA[input.status];
    if (input.billingCycle !== undefined) {
      data.billingInterval = INTERVAL_TO_PRISMA[input.billingCycle];
    }
    // associateStripeCustomerIdInClient keeps the new Organization mapping and
    // the legacy subscription column synchronized within this transaction.
    if (input.stripeSubscriptionId !== undefined) {
      data.stripeSubscriptionId = input.stripeSubscriptionId;
    }
    if (input.stripePriceId !== undefined) data.stripePriceId = input.stripePriceId;
    const currentPeriodStart = toDate(input.currentPeriodStart, "currentPeriodStart");
    const currentPeriodEnd = toDate(input.currentPeriodEnd, "currentPeriodEnd");
    const canceledAt = toDate(input.canceledAt, "canceledAt");
    if (currentPeriodStart !== undefined) data.currentPeriodStart = currentPeriodStart;
    if (currentPeriodEnd !== undefined) data.currentPeriodEnd = currentPeriodEnd;
    if (input.cancelAtPeriodEnd !== undefined) {
      data.cancelAtPeriodEnd = input.cancelAtPeriodEnd;
    }
    if (canceledAt !== undefined) data.canceledAt = canceledAt;

    if (Object.keys(data).length === 0) {
      return mapSubscription(current, await resolveSubscriptionStripeCustomerId(client, current));
    }

    try {
      const row = await client.organizationSubscription.update({
        where: { organizationId },
        data,
        include: { organization: { select: { name: true } } },
      });
      return mapSubscription(row, await resolveSubscriptionStripeCustomerId(client, row));
    } catch (error) {
      if (hasPrismaCode(error, "P2002")) {
        throw repoError(
          "STRIPE_MAPPING_CONFLICT",
          "Stripe customer or subscription ID is already associated with another organization.",
        );
      }
      if (hasPrismaCode(error, "P2025")) {
        throw repoError("SUBSCRIPTION_NOT_FOUND", "Organization subscription does not exist.");
      }
      throw error;
    }
  };

  const updateSubscription = (organizationId: string, input: UpdateSubscriptionInput) =>
    runTransaction
      ? runTransaction((tx) => updateSubscriptionInClient(tx, organizationId, input))
      : updateSubscriptionInClient(db, organizationId, input);

  const associateStripeCustomerId = (organizationId: string, stripeCustomerId: string) =>
    runTransaction
      ? runTransaction((tx) =>
          associateStripeCustomerIdInClient(tx, organizationId, stripeCustomerId),
        )
      : associateStripeCustomerIdInClient(db, organizationId, stripeCustomerId);

  const findStripeCustomerIdForOrganization = async (organizationId: string) => {
    const organizationCustomerId = await readOrganizationStripeCustomerId(db, organizationId);
    const legacySubscription = await db.organizationSubscription.findUnique({
      where: { organizationId },
      select: { stripeCustomerId: true },
    });
    if (
      organizationCustomerId && legacySubscription?.stripeCustomerId &&
      organizationCustomerId !== legacySubscription.stripeCustomerId
    ) {
      throw repoError(
        "STRIPE_MAPPING_CONFLICT",
        "Organization and subscription Stripe customer mappings disagree.",
      );
    }
    return organizationCustomerId ?? legacySubscription?.stripeCustomerId ?? null;
  };

  const listPaymentsForOrganization = async (
    organizationId: string,
    options: PaymentReadOptions = {},
  ) => {
    if (options.skip !== undefined && (!Number.isInteger(options.skip) || options.skip < 0)) {
      throw repoError("INVALID_INPUT", "Payment skip must be a non-negative integer.");
    }
    if (options.take !== undefined && (!Number.isInteger(options.take) || options.take < 1)) {
      throw repoError("INVALID_INPUT", "Payment take must be a positive integer.");
    }
    const rows = await db.subscriptionPayment.findMany({
      where: { organizationId },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      ...(options.skip !== undefined ? { skip: options.skip } : {}),
      ...(options.take !== undefined ? { take: options.take } : {}),
    });
    return rows.map(mapPayment);
  };

  const upsertPaymentInClient = async (
    client: BillingDbClient,
    organizationId: string,
    input: UpsertPaymentInput,
  ) => {
    if (!input.stripeInvoiceId.trim()) {
      throw repoError("INVALID_INPUT", "Stripe invoice ID is required.");
    }
    if (!Number.isSafeInteger(input.amountCents)) {
      throw repoError("INVALID_INPUT", "Payment amount must be an integer number of cents.");
    }
    const paidAt = toDate(input.paidAt, "paidAt");
    if (!paidAt) throw repoError("INVALID_INPUT", "Payment timestamp is required.");

    const existing = await client.subscriptionPayment.findUnique({
      where: { stripeInvoiceId: input.stripeInvoiceId },
    });
    if (existing && existing.organizationId !== organizationId) {
      throw repoError(
        "PAYMENT_ORGANIZATION_CONFLICT",
        "Stripe invoice is already associated with another organization.",
      );
    }

    const updateData: Prisma.SubscriptionPaymentUncheckedUpdateInput = {
      amountCents: input.amountCents,
      currency: input.currency,
      status: input.status,
      paidAt,
      ...(input.invoiceUrl !== undefined ? { invoiceUrl: input.invoiceUrl } : {}),
      ...(input.stripeCustomerId !== undefined
        ? { stripeCustomerId: input.stripeCustomerId }
        : {}),
      ...(input.stripePaymentIntentId !== undefined
        ? { stripePaymentIntentId: input.stripePaymentIntentId }
        : {}),
    };

    try {
      const row = existing
        ? await client.subscriptionPayment.update({
            where: { stripeInvoiceId: input.stripeInvoiceId },
            data: updateData,
          })
        : await client.subscriptionPayment.create({
            data: {
              organizationId,
              stripeInvoiceId: input.stripeInvoiceId,
              stripeCustomerId: input.stripeCustomerId ?? null,
              stripePaymentIntentId: input.stripePaymentIntentId ?? null,
              amountCents: input.amountCents,
              currency: input.currency,
              status: input.status,
              invoiceUrl: input.invoiceUrl ?? null,
              paidAt,
            },
          });
      return mapPayment(row);
    } catch (error) {
      if (hasPrismaCode(error, "P2002")) {
        throw repoError(
          "UNIQUE_CONSTRAINT_CONFLICT",
          "Another payment record already uses this Stripe invoice ID.",
        );
      }
      throw error;
    }
  };

  const upsertPaymentByInvoice = (organizationId: string, input: UpsertPaymentInput) => {
    if (!runTransaction) return upsertPaymentInClient(db, organizationId, input);
    return runTransaction((tx) => upsertPaymentInClient(tx, organizationId, input));
  };

  const findOrganizationIdByStripeCustomerId = async (stripeCustomerId: string) => {
    const normalizedCustomerId = stripeCustomerId.trim();
    if (!normalizedCustomerId) {
      throw repoError("INVALID_INPUT", "Stripe customer ID is required.");
    }
    const owners = await findStripeCustomerOwners(db, normalizedCustomerId);
    if (owners.length > 1) {
      throw repoError(
        "STRIPE_MAPPING_CONFLICT",
        "Stripe customer ID is associated with multiple organizations.",
      );
    }
    return owners[0] ?? null;
  };

  const findOrganizationIdByStripeSubscriptionId = async (stripeSubscriptionId: string) => {
    const row = await db.organizationSubscription.findUnique({
      where: { stripeSubscriptionId },
      select: { organizationId: true },
    });
    return row?.organizationId ?? null;
  };

  const findOrganizationIdByStripeIds = async (input: {
    stripeCustomerId?: string | null;
    stripeSubscriptionId?: string | null;
  }) => {
    const customerId = input.stripeCustomerId?.trim() || null;
    const subscriptionId = input.stripeSubscriptionId?.trim() || null;
    if (!customerId && !subscriptionId) {
      throw repoError("INVALID_INPUT", "At least one Stripe ID is required.");
    }
    if (!customerId) return findOrganizationIdByStripeSubscriptionId(subscriptionId!);
    if (!subscriptionId) return findOrganizationIdByStripeCustomerId(customerId);

    const [customerOrganizationId, subscriptionOrganizationId] = await Promise.all([
      findOrganizationIdByStripeCustomerId(customerId),
      findOrganizationIdByStripeSubscriptionId(subscriptionId),
    ]);
    if (!customerOrganizationId && !subscriptionOrganizationId) return null;
    if (
      !customerOrganizationId ||
      !subscriptionOrganizationId ||
      customerOrganizationId !== subscriptionOrganizationId
    ) {
      throw repoError(
        "STRIPE_MAPPING_CONFLICT",
        "Stripe customer and subscription IDs do not resolve to the same organization.",
      );
    }
    return customerOrganizationId;
  };

  const hasProcessedWebhookEvent = async (stripeEventId: string) => {
    const row = await db.stripeWebhookEvent.findUnique({
      where: { stripeEventId },
      select: { status: true },
    });
    return row?.status === "PROCESSED";
  };

  const createProcessedWebhookEvent = async (stripeEventId: string, eventType: string) => {
    try {
      const row = await db.stripeWebhookEvent.create({
        data: { stripeEventId, eventType, status: "PROCESSED" },
      });
      return mapWebhookEvent(row);
    } catch (error) {
      if (hasPrismaCode(error, "P2002")) {
        throw repoError(
          "WEBHOOK_EVENT_ALREADY_PROCESSED",
          "Stripe webhook event has already been recorded.",
        );
      }
      throw error;
    }
  };

  const readCheckoutAttempt = async (
    organizationId: string,
    attemptId: string,
  ): Promise<CheckoutAttemptRecord | null> => {
    const rows = await db.$queryRaw<CheckoutAttemptRow[]>`
      SELECT *
      FROM "CheckoutAttempt"
      WHERE "organizationId" = ${organizationId} AND "id" = ${attemptId}
      LIMIT 1
    `;
    return rows[0] ? mapCheckoutAttempt(rows[0]) : null;
  };

  const findCheckoutAttemptById = async (
    organizationId: string,
    attemptId: string,
  ): Promise<CheckoutAttemptLookup | null> => {
    if (!organizationId.trim() || !attemptId.trim()) {
      throw repoError("INVALID_INPUT", "Organization ID and checkout attempt ID are required.");
    }
    const rows = await db.$queryRaw<CheckoutAttemptLookupRow[]>`
      SELECT
        "id", "organizationId", "planId", "billingInterval", "stripePriceId",
        "stripeCustomerId", "stripeCheckoutSessionId", "status", "stripeSessionExpiresAt"
      FROM "CheckoutAttempt"
      WHERE "organizationId" = ${organizationId.trim()}
        AND "id" = ${attemptId.trim()}
      LIMIT 1
    `;
    return rows[0] ? mapCheckoutAttemptLookup(rows[0]) : null;
  };

  const findCheckoutAttemptByStripeSessionId = async (
    organizationId: string,
    stripeCheckoutSessionId: string,
  ): Promise<CheckoutAttemptLookup | null> => {
    const normalizedSessionId = stripeCheckoutSessionId.trim();
    if (!organizationId.trim() || !normalizedSessionId) {
      throw repoError("INVALID_INPUT", "Organization ID and Stripe Checkout Session ID are required.");
    }
    const rows = await db.$queryRaw<CheckoutAttemptLookupRow[]>`
      SELECT
        "id", "organizationId", "planId", "billingInterval", "stripePriceId",
        "stripeCustomerId", "stripeCheckoutSessionId", "status", "stripeSessionExpiresAt"
      FROM "CheckoutAttempt"
      WHERE "organizationId" = ${organizationId.trim()}
        AND "stripeCheckoutSessionId" = ${normalizedSessionId}
      LIMIT 1
    `;
    return rows[0] ? mapCheckoutAttemptLookup(rows[0]) : null;
  };

  const bindCheckoutAttemptCustomerId = async (
    organizationId: string,
    attemptId: string,
    stripeCustomerId: string,
  ): Promise<CheckoutAttemptLookup> => {
    const normalizedOrganizationId = organizationId.trim();
    const normalizedAttemptId = attemptId.trim();
    const normalizedCustomerId = stripeCustomerId.trim();
    if (!normalizedOrganizationId || !normalizedAttemptId || !normalizedCustomerId) {
      throw repoError(
        "INVALID_INPUT",
        "Organization ID, checkout attempt ID, and Stripe customer ID are required.",
      );
    }
    if (runTransaction) {
      return runTransaction(
        (tx) => createOperations(tx).bindCheckoutAttemptCustomerId(
          normalizedOrganizationId,
          normalizedAttemptId,
          normalizedCustomerId,
        ),
        { isolationLevel: "ReadCommitted" },
      );
    }

    const organizations = await db.$queryRaw<Array<{ id: string; stripeCustomerId: string | null }>>`
      SELECT "id", "stripeCustomerId"
      FROM "Organization"
      WHERE "id" = ${normalizedOrganizationId}
      FOR UPDATE
    `;
    const organization = organizations[0];
    if (!organization) throw repoError("ORGANIZATION_NOT_FOUND", "Organization does not exist.");
    if (organization.stripeCustomerId && organization.stripeCustomerId !== normalizedCustomerId) {
      throw repoError(
        "CHECKOUT_ATTEMPT_CUSTOMER_CONFLICT",
        "Stripe customer is not the organization’s associated billing customer.",
      );
    }

    const customerOwners = await findStripeCustomerOwners(db, normalizedCustomerId);
    if (customerOwners.some((ownerId) => ownerId !== normalizedOrganizationId)) {
      throw repoError(
        "STRIPE_MAPPING_CONFLICT",
        "Stripe customer ID is associated with another organization.",
      );
    }
    if (!customerOwners.includes(normalizedOrganizationId)) {
      throw repoError(
        "CHECKOUT_ATTEMPT_CUSTOMER_CONFLICT",
        "Stripe customer is not associated with this organization.",
      );
    }

    const updated = await db.$queryRaw<CheckoutAttemptRow[]>`
      UPDATE "CheckoutAttempt"
      SET "stripeCustomerId" = ${normalizedCustomerId},
          "updatedAt" = clock_timestamp()
      WHERE "organizationId" = ${normalizedOrganizationId}
        AND "id" = ${normalizedAttemptId}
        AND "status" = 'SESSION_CREATING'::"CheckoutAttemptStatus"
        AND "stripeCheckoutSessionId" IS NULL
        AND "stripeCustomerId" IS NULL
      RETURNING *
    `;
    if (updated[0]) return mapCheckoutAttemptLookup(updated[0]);

    const existing = await readCheckoutAttempt(normalizedOrganizationId, normalizedAttemptId);
    if (!existing) throw repoError("CHECKOUT_ATTEMPT_NOT_FOUND", "Checkout attempt does not exist.");
    if (existing.stripeCustomerId !== null && existing.stripeCustomerId !== normalizedCustomerId) {
      throw repoError(
        "CHECKOUT_ATTEMPT_CUSTOMER_CONFLICT",
        "Checkout attempt is already bound to a different Stripe customer.",
      );
    }
    if (existing.stripeCustomerId === normalizedCustomerId) return mapAttemptToLookup(existing);
    throw repoError(
      "CHECKOUT_ATTEMPT_INVALID_TRANSITION",
      "Stripe customer can only be bound before a Checkout Session is created.",
    );
  };

  const getOrCreateCheckoutAttempt = async (
    organizationId: string,
    request: CheckoutAttemptRequest,
  ): Promise<CheckoutAttemptRecord> => {
    // Serialize attempt creation for one organization with reconciliation state
    // changes so an unresolved ambiguous session cannot be bypassed with a new key.
    if (runTransaction) {
      return runTransaction(
        (tx) => createOperations(tx).getOrCreateCheckoutAttempt(organizationId, request),
        { isolationLevel: "ReadCommitted" },
      );
    }
    if (!organizationId.trim()) {
      throw repoError("INVALID_INPUT", "Organization ID is required.");
    }
    validateCheckoutAttemptRequest(request);

    try {
      const organizationRows = await db.$queryRaw<Array<{ id: string }>>`
        SELECT "id", "status"
        FROM "Organization"
        WHERE "id" = ${organizationId}
        FOR UPDATE
      `;
      if (!organizationRows[0]) {
        throw repoError("ORGANIZATION_NOT_FOUND", "Organization does not exist.");
      }

      const existingRows = await db.$queryRaw<CheckoutAttemptRow[]>`
        SELECT *
        FROM "CheckoutAttempt"
        WHERE "organizationId" = ${organizationId}
          AND "requestKey" = ${request.requestKey.trim()}
        LIMIT 1
      `;
      const existing = existingRows[0];
      if (existing) {
        const attempt = mapCheckoutAttempt(existing);
        if (
          attempt.requestFingerprint !== request.requestFingerprint.trim() ||
          attempt.planId !== request.planId.trim() ||
          attempt.billingCycle !== request.billingCycle ||
          attempt.stripePriceId !== request.stripePriceId.trim()
        ) {
          throw repoError(
            "CHECKOUT_ATTEMPT_CONFLICT",
            "Checkout request key was already used with different immutable request details.",
          );
        }
        return attempt;
      }

      const activeRows = await db.$queryRaw<Array<{ id: string; status: CheckoutAttemptStatus }>>`
        SELECT "id", "status"
        FROM "CheckoutAttempt"
        WHERE "organizationId" = ${organizationId}
          AND (
            "status" IN (
              'SESSION_CREATING'::"CheckoutAttemptStatus",
              'RECONCILIATION_REQUIRED'::"CheckoutAttemptStatus"
            )
            OR (
              "status" = 'SESSION_CREATED'::"CheckoutAttemptStatus"
              AND ("stripeSessionExpiresAt" IS NULL OR "stripeSessionExpiresAt" > clock_timestamp())
            )
          )
        ORDER BY "createdAt" ASC
        LIMIT 1
      `;
      if (activeRows[0]?.status === "RECONCILIATION_REQUIRED") {
        throw repoError(
          "CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED",
          "Resolve the organization's checkout attempt before starting another attempt.",
        );
      }
      if (activeRows[0]) {
        throw repoError(
          "CHECKOUT_ATTEMPT_ACTIVE",
          "The organization already has a live checkout attempt.",
        );
      }

      const inserted = await db.$queryRaw<CheckoutAttemptRow[]>`
        INSERT INTO "CheckoutAttempt" (
          "id", "organizationId", "requestKey", "requestFingerprint", "planId",
          "billingInterval", "stripePriceId", "status", "createdAt", "updatedAt"
        ) VALUES (
          ${randomUUID()}, ${organizationId}, ${request.requestKey.trim()},
          ${request.requestFingerprint.trim()}, ${request.planId.trim()},
          ${INTERVAL_TO_PRISMA[request.billingCycle]}::"BillingInterval",
          ${request.stripePriceId.trim()}, 'SESSION_CREATING'::"CheckoutAttemptStatus",
          clock_timestamp(), clock_timestamp()
        )
        ON CONFLICT ("organizationId", "requestKey") DO NOTHING
        RETURNING *
      `;
      const row = inserted[0] ?? (await db.$queryRaw<CheckoutAttemptRow[]>`
        SELECT *
        FROM "CheckoutAttempt"
        WHERE "organizationId" = ${organizationId}
          AND "requestKey" = ${request.requestKey.trim()}
        LIMIT 1
      `)[0];
      if (!row) {
        throw repoError("ORGANIZATION_NOT_FOUND", "Organization does not exist.");
      }
      const attempt = mapCheckoutAttempt(row);
      if (
        attempt.requestFingerprint !== request.requestFingerprint.trim() ||
        attempt.planId !== request.planId.trim() ||
        attempt.billingCycle !== request.billingCycle ||
        attempt.stripePriceId !== request.stripePriceId.trim()
      ) {
        throw repoError(
          "CHECKOUT_ATTEMPT_CONFLICT",
          "Checkout request key was already used with different immutable request details.",
        );
      }
      return attempt;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw repoError(
          "CHECKOUT_ATTEMPT_CONFLICT",
          "Checkout attempt conflicts with an existing unique identifier.",
        );
      }
      if (hasPrismaCode(error, "P2003") || hasPrismaCode(error, "23503")) {
        throw repoError("ORGANIZATION_NOT_FOUND", "Organization does not exist.");
      }
      throw error;
    }
  };

  const claimCheckoutAttempt = async (
    organizationId: string,
    attemptId: string,
    options: CheckoutAttemptClaimOptions,
  ): Promise<CheckoutAttemptClaim> => {
    if (runTransaction) {
      return runTransaction(async (tx) => {
        const organizations = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE
        `;
        if (!organizations[0]) {
          throw repoError("ORGANIZATION_NOT_FOUND", "Organization does not exist.");
        }
        return createOperations(tx).claimCheckoutAttempt(organizationId, attemptId, options);
      }, { isolationLevel: "ReadCommitted" });
    }
    validatePositiveMilliseconds(options.leaseDurationMs, "leaseDurationMs");
    const claimed = await db.$queryRaw<CheckoutAttemptRow[]>`
      UPDATE "CheckoutAttempt"
      SET "leaseExpiresAt" = clock_timestamp() + (${options.leaseDurationMs} * INTERVAL '1 millisecond'),
          "firstSessionCreateAttemptAt" = CASE
            WHEN "status" = 'SESSION_CREATING'::"CheckoutAttemptStatus"
              THEN COALESCE("firstSessionCreateAttemptAt", clock_timestamp())
            ELSE "firstSessionCreateAttemptAt"
          END,
          "lastSessionCreateAttemptAt" = CASE
            WHEN "status" = 'SESSION_CREATING'::"CheckoutAttemptStatus" THEN clock_timestamp()
            ELSE "lastSessionCreateAttemptAt"
          END,
          "sessionCreateAttemptCount" = CASE
            WHEN "status" = 'SESSION_CREATING'::"CheckoutAttemptStatus"
              THEN "sessionCreateAttemptCount" + 1
            ELSE "sessionCreateAttemptCount"
          END,
          "updatedAt" = clock_timestamp()
      WHERE "organizationId" = ${organizationId}
        AND "id" = ${attemptId}
        AND "status" IN (
          'SESSION_CREATING'::"CheckoutAttemptStatus",
          'SESSION_CREATED'::"CheckoutAttemptStatus"
        )
        AND ("leaseExpiresAt" IS NULL OR "leaseExpiresAt" <= clock_timestamp())
        AND (
          "status" = 'SESSION_CREATED'::"CheckoutAttemptStatus"
          OR
          "sessionCreateAttemptCount" = 0
          OR "firstSessionCreateAttemptAt" >
             clock_timestamp() - (${CHECKOUT_STRIPE_IDEMPOTENCY_SAFE_RETRY_WINDOW_MS} * INTERVAL '1 millisecond')
        )
      RETURNING *
    `;
    if (claimed[0]) {
      const attempt = mapCheckoutAttempt(claimed[0]);
      if (!attempt.leaseExpiresAt) {
        throw repoError("CHECKOUT_ATTEMPT_LEASE_UNAVAILABLE", "Database did not return a lease.");
      }
      return { attempt, leaseExpiresAt: attempt.leaseExpiresAt };
    }

    // Once the Stripe idempotency window is over, fail closed and persist the
    // reconciliation gate. This conditional update also uses database time.
    const movedToReconciliation = await db.$queryRaw<CheckoutAttemptRow[]>`
      UPDATE "CheckoutAttempt"
      SET "status" = 'RECONCILIATION_REQUIRED'::"CheckoutAttemptStatus",
          "leaseExpiresAt" = NULL,
          "updatedAt" = clock_timestamp()
      WHERE "organizationId" = ${organizationId}
        AND "id" = ${attemptId}
        AND "status" = 'SESSION_CREATING'::"CheckoutAttemptStatus"
        AND "stripeCheckoutSessionId" IS NULL
        AND "sessionCreateAttemptCount" > 0
        AND "firstSessionCreateAttemptAt" <=
            clock_timestamp() - (${CHECKOUT_STRIPE_IDEMPOTENCY_SAFE_RETRY_WINDOW_MS} * INTERVAL '1 millisecond')
        AND ("leaseExpiresAt" IS NULL OR "leaseExpiresAt" <= clock_timestamp())
      RETURNING *
    `;
    if (movedToReconciliation[0]) {
      throw repoError(
        "CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED",
        "Stripe idempotency retry window elapsed; reconcile before creating another session.",
      );
    }

    const existing = await readCheckoutAttempt(organizationId, attemptId);
    if (!existing) {
      throw repoError("CHECKOUT_ATTEMPT_NOT_FOUND", "Checkout attempt does not exist.");
    }
    if (existing.status === "RECONCILIATION_REQUIRED") {
      throw repoError(
        "CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED",
        "Checkout attempt requires explicit reconciliation.",
      );
    }
    if (existing.status !== "SESSION_CREATING") {
      throw repoError("CHECKOUT_ATTEMPT_LEASE_UNAVAILABLE", "Checkout attempt cannot be claimed now.");
    }
    throw repoError("CHECKOUT_ATTEMPT_LEASE_UNAVAILABLE", "Checkout attempt could not be claimed.");
  };

  const claimCheckoutAttemptForReconciliation = async (
    organizationId: string,
    attemptId: string,
    leaseDurationMs: number,
  ): Promise<CheckoutAttemptClaim> => {
    validatePositiveMilliseconds(leaseDurationMs, "leaseDurationMs");
    const rows = await db.$queryRaw<CheckoutAttemptRow[]>`
      UPDATE "CheckoutAttempt"
      SET "leaseExpiresAt" = clock_timestamp() + (${leaseDurationMs} * INTERVAL '1 millisecond'),
          "updatedAt" = clock_timestamp()
      WHERE "organizationId" = ${organizationId}
        AND "id" = ${attemptId}
        AND "status" = 'RECONCILIATION_REQUIRED'::"CheckoutAttemptStatus"
        AND "stripeCheckoutSessionId" IS NULL
        AND ("leaseExpiresAt" IS NULL OR "leaseExpiresAt" <= clock_timestamp())
      RETURNING *
    `;
    if (rows[0]?.leaseExpiresAt) {
      const attempt = mapCheckoutAttempt(rows[0]);
      return { attempt, leaseExpiresAt: attempt.leaseExpiresAt! };
    }
    const existing = await readCheckoutAttempt(organizationId, attemptId);
    if (!existing) throw repoError("CHECKOUT_ATTEMPT_NOT_FOUND", "Checkout attempt does not exist.");
    if (existing.status !== "RECONCILIATION_REQUIRED") {
      throw repoError("CHECKOUT_ATTEMPT_INVALID_TRANSITION", "Attempt is not awaiting reconciliation.");
    }
    throw repoError("CHECKOUT_ATTEMPT_LEASE_UNAVAILABLE", "Another reconciliation worker holds the lease.");
  };

  const persistCheckoutSession = async (
    organizationId: string,
    attemptId: string,
    leaseExpiresAt: string,
    stripeCheckoutSessionId: string,
    stripeSessionExpiresAt?: string | null,
  ): Promise<CheckoutAttemptRecord> => {
    const leaseToken = dateToken(leaseExpiresAt, "leaseExpiresAt");
    const sessionId = stripeCheckoutSessionId.trim();
    if (!sessionId) throw repoError("INVALID_INPUT", "Stripe Checkout Session ID is required.");
    const sessionExpiry = toDate(stripeSessionExpiresAt, "stripeSessionExpiresAt");
    const rows = await db.$queryRaw<CheckoutAttemptRow[]>`
      UPDATE "CheckoutAttempt"
      SET "stripeCheckoutSessionId" = ${sessionId},
          "status" = 'SESSION_CREATED'::"CheckoutAttemptStatus",
          "sessionCreatedAt" = COALESCE("sessionCreatedAt", clock_timestamp()),
          "stripeSessionExpiresAt" = ${sessionExpiry ?? null},
          "leaseExpiresAt" = NULL,
          "updatedAt" = clock_timestamp()
      WHERE "organizationId" = ${organizationId}
        AND "id" = ${attemptId}
        AND "status" = 'SESSION_CREATING'::"CheckoutAttemptStatus"
        AND "leaseExpiresAt" = ${leaseToken}
        AND "leaseExpiresAt" > clock_timestamp()
        AND ("stripeCheckoutSessionId" IS NULL OR "stripeCheckoutSessionId" = ${sessionId})
      RETURNING *
    `;
    if (rows[0]) return mapCheckoutAttempt(rows[0]);

    const existing = await readCheckoutAttempt(organizationId, attemptId);
    if (!existing) throw repoError("CHECKOUT_ATTEMPT_NOT_FOUND", "Checkout attempt does not exist.");
    if (existing.stripeCheckoutSessionId && existing.stripeCheckoutSessionId !== sessionId) {
      throw repoError("CHECKOUT_ATTEMPT_SESSION_CONFLICT", "Checkout Session ID cannot be changed.");
    }
    // Confirmation of an already-persisted identical ID is a read-only,
    // idempotent result; it cannot overwrite a newer worker's state.
    if (existing.stripeCheckoutSessionId === sessionId &&
        ["SESSION_CREATED", "COMPLETED", "EXPIRED"].includes(existing.status)) {
      return existing;
    }
    if (existing.status === "RECONCILIATION_REQUIRED") {
      throw repoError("CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED", "Checkout attempt requires reconciliation.");
    }
    throw repoError("CHECKOUT_ATTEMPT_LEASE_EXPIRED", "Claim lease is expired or has been replaced.");
  };

  const markCheckoutAttemptReconciliationRequired = async (
    organizationId: string,
    attemptId: string,
    leaseExpiresAt: string,
  ): Promise<CheckoutAttemptRecord> => {
    if (runTransaction) {
      return runTransaction(async (tx) => {
        const organizations = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE
        `;
        if (!organizations[0]) {
          throw repoError("ORGANIZATION_NOT_FOUND", "Organization does not exist.");
        }
        return createOperations(tx).markCheckoutAttemptReconciliationRequired(
          organizationId, attemptId, leaseExpiresAt,
        );
      }, { isolationLevel: "ReadCommitted" });
    }
    const leaseToken = dateToken(leaseExpiresAt, "leaseExpiresAt");
    const rows = await db.$queryRaw<CheckoutAttemptRow[]>`
      UPDATE "CheckoutAttempt"
      SET "status" = 'RECONCILIATION_REQUIRED'::"CheckoutAttemptStatus",
          "leaseExpiresAt" = NULL,
          "updatedAt" = clock_timestamp()
      WHERE "organizationId" = ${organizationId}
        AND "id" = ${attemptId}
        AND "status" = 'SESSION_CREATING'::"CheckoutAttemptStatus"
        AND "stripeCheckoutSessionId" IS NULL
        AND "leaseExpiresAt" = ${leaseToken}
        AND "leaseExpiresAt" > clock_timestamp()
      RETURNING *
    `;
    if (rows[0]) return mapCheckoutAttempt(rows[0]);
    const existing = await readCheckoutAttempt(organizationId, attemptId);
    if (!existing) throw repoError("CHECKOUT_ATTEMPT_NOT_FOUND", "Checkout attempt does not exist.");
    if (existing.status === "RECONCILIATION_REQUIRED") return existing;
    throw repoError("CHECKOUT_ATTEMPT_LEASE_EXPIRED", "Claim lease is expired or has been replaced.");
  };

  const transitionCheckoutAttempt = async (
    organizationId: string,
    attemptId: string,
    leaseExpiresAt: string,
    stripeCheckoutSessionId: string,
    nextStatus: "COMPLETED" | "EXPIRED",
  ): Promise<CheckoutAttemptRecord> => {
    const leaseToken = dateToken(leaseExpiresAt, "leaseExpiresAt");
    const sessionId = stripeCheckoutSessionId.trim();
    if (!sessionId) throw repoError("INVALID_INPUT", "Stripe Checkout Session ID is required.");
    const rows = await db.$queryRaw<CheckoutAttemptRow[]>`
      UPDATE "CheckoutAttempt"
      SET "status" = ${nextStatus}::"CheckoutAttemptStatus",
          "leaseExpiresAt" = NULL,
          "updatedAt" = clock_timestamp()
      WHERE "organizationId" = ${organizationId}
        AND "id" = ${attemptId}
        AND "status" = 'SESSION_CREATED'::"CheckoutAttemptStatus"
        AND "stripeCheckoutSessionId" = ${sessionId}
        AND "leaseExpiresAt" = ${leaseToken}
        AND "leaseExpiresAt" > clock_timestamp()
      RETURNING *
    `;
    if (rows[0]) return mapCheckoutAttempt(rows[0]);
    const existing = await readCheckoutAttempt(organizationId, attemptId);
    if (!existing) throw repoError("CHECKOUT_ATTEMPT_NOT_FOUND", "Checkout attempt does not exist.");
    if (existing.stripeCheckoutSessionId !== sessionId) {
      throw repoError("CHECKOUT_ATTEMPT_SESSION_CONFLICT", "Stripe Session does not match this attempt.");
    }
    if (existing.status === nextStatus) return existing;
    if (existing.status === "SESSION_CREATED") {
      throw repoError("CHECKOUT_ATTEMPT_LEASE_EXPIRED", "Claim lease is expired or has been replaced.");
    }
    throw repoError("CHECKOUT_ATTEMPT_INVALID_TRANSITION", "Checkout attempt lifecycle transition is not allowed.");
  };

  const confirmCheckoutAttemptHasNoSession = async (
    organizationId: string,
    attemptId: string,
    leaseExpiresAt: string,
    confirmation: CheckoutNoSessionConfirmation,
  ): Promise<CheckoutAttemptRecord> => {
    const leaseToken = dateToken(leaseExpiresAt, "leaseExpiresAt");
    validateReconciliationEvidence(confirmation?.evidence);
    if (runTransaction) {
      return runTransaction(async (tx) => {
        const organizations = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE
        `;
        if (!organizations[0]) throw repoError("ORGANIZATION_NOT_FOUND", "Organization does not exist.");
        return createOperations(tx).confirmCheckoutAttemptHasNoSession(
          organizationId, attemptId, leaseExpiresAt, confirmation,
        );
      }, { isolationLevel: "ReadCommitted" });
    }
    const evidence = confirmation.evidence;
    const rows = await db.$queryRaw<CheckoutAttemptRow[]>`
      WITH transitioned AS (
        UPDATE "CheckoutAttempt"
        SET "status" = 'NO_SESSION_CONFIRMED'::"CheckoutAttemptStatus",
            "leaseExpiresAt" = NULL,
            "updatedAt" = clock_timestamp()
        WHERE "organizationId" = ${organizationId}
          AND "id" = ${attemptId}
          AND "status" = 'RECONCILIATION_REQUIRED'::"CheckoutAttemptStatus"
          AND "stripeCheckoutSessionId" IS NULL
          AND "leaseExpiresAt" = ${leaseToken}
          AND "leaseExpiresAt" > clock_timestamp()
        RETURNING *
      ), audited AS (
        INSERT INTO "CheckoutAttemptReconciliation" (
          "id", "organizationId", "attemptId", "actorType", "actorId",
          "outcome", "evidenceType", "evidenceReference", "reconciledAt"
        )
        SELECT ${randomUUID()}, transitioned."organizationId", transitioned."id",
          ${evidence.actor.type}, ${evidence.actor.id.trim()}, 'NO_SESSION_CONFIRMED',
          ${evidence.evidenceType}, ${evidence.evidenceReference.trim()}, clock_timestamp()
        FROM transitioned
        RETURNING "attemptId"
      )
      SELECT transitioned.* FROM transitioned
      INNER JOIN audited ON audited."attemptId" = transitioned."id"
    `;
    if (rows[0]) return mapCheckoutAttempt(rows[0]);
    const existing = await readCheckoutAttempt(organizationId, attemptId);
    if (!existing) throw repoError("CHECKOUT_ATTEMPT_NOT_FOUND", "Checkout attempt does not exist.");
    if (existing.status === "NO_SESSION_CONFIRMED" && !existing.stripeCheckoutSessionId && !existing.leaseExpiresAt) {
      const priorAudit = await db.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "CheckoutAttemptReconciliation"
        WHERE "organizationId" = ${organizationId}
          AND "attemptId" = ${attemptId}
          AND "outcome" = 'NO_SESSION_CONFIRMED'
          AND "actorType" = ${confirmation.evidence.actor.type}
          AND "actorId" = ${confirmation.evidence.actor.id.trim()}
          AND "evidenceType" = ${confirmation.evidence.evidenceType}
          AND "evidenceReference" = ${confirmation.evidence.evidenceReference.trim()}
        LIMIT 1
      `;
      if (priorAudit[0]) return existing;
      throw repoError("CHECKOUT_ATTEMPT_INVALID_TRANSITION", "No matching prior reconciliation result exists.");
    }
    if (existing.status === "RECONCILIATION_REQUIRED") {
      throw repoError("CHECKOUT_ATTEMPT_LEASE_EXPIRED", "Reconciliation lease is expired or has been replaced.");
    }
    throw repoError("CHECKOUT_ATTEMPT_INVALID_TRANSITION", "Only an ambiguous sessionless attempt can be confirmed absent.");
  };

  const reconcileCheckoutAttemptWithSession = async (
    organizationId: string,
    attemptId: string,
    leaseExpiresAt: string,
    stripeCheckoutSessionId: string,
    nextStatus: "SESSION_CREATED" | "COMPLETED" | "EXPIRED",
    reconciliation: CheckoutSessionReconciliation,
    stripeSessionExpiresAt?: string | null,
  ): Promise<CheckoutAttemptRecord> => {
    const leaseToken = dateToken(leaseExpiresAt, "leaseExpiresAt");
    validateReconciliationEvidence(reconciliation?.evidence);
    const sessionId = stripeCheckoutSessionId.trim();
    if (!sessionId) throw repoError("INVALID_INPUT", "Stripe Checkout Session ID is required.");
    const sessionExpiry = toDate(stripeSessionExpiresAt, "stripeSessionExpiresAt");
    if (runTransaction) {
      return runTransaction(async (tx) => {
        const organizations = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE
        `;
        if (!organizations[0]) throw repoError("ORGANIZATION_NOT_FOUND", "Organization does not exist.");
        return createOperations(tx).reconcileCheckoutAttemptWithSession(
          organizationId, attemptId, leaseExpiresAt, stripeCheckoutSessionId,
          nextStatus, reconciliation, stripeSessionExpiresAt,
        );
      }, { isolationLevel: "ReadCommitted" });
    }
    const evidence = reconciliation.evidence;
    const rows = await db.$queryRaw<CheckoutAttemptRow[]>`
      WITH transitioned AS (
        UPDATE "CheckoutAttempt"
        SET "stripeCheckoutSessionId" = ${sessionId},
            "status" = ${nextStatus}::"CheckoutAttemptStatus",
            "sessionCreatedAt" = COALESCE("sessionCreatedAt", clock_timestamp()),
            "stripeSessionExpiresAt" = ${sessionExpiry ?? null},
            "leaseExpiresAt" = NULL,
            "updatedAt" = clock_timestamp()
        WHERE "organizationId" = ${organizationId}
          AND "id" = ${attemptId}
          AND "status" = 'RECONCILIATION_REQUIRED'::"CheckoutAttemptStatus"
          AND "leaseExpiresAt" = ${leaseToken}
          AND "leaseExpiresAt" > clock_timestamp()
          AND "stripeCheckoutSessionId" IS NULL
        RETURNING *
      ), audited AS (
        INSERT INTO "CheckoutAttemptReconciliation" (
          "id", "organizationId", "attemptId", "actorType", "actorId",
          "outcome", "evidenceType", "evidenceReference", "reconciledAt"
        )
        SELECT ${randomUUID()}, transitioned."organizationId", transitioned."id",
          ${evidence.actor.type}, ${evidence.actor.id.trim()}, ${nextStatus},
          ${evidence.evidenceType}, ${evidence.evidenceReference.trim()}, clock_timestamp()
        FROM transitioned
        RETURNING "attemptId"
      )
      SELECT transitioned.* FROM transitioned
      INNER JOIN audited ON audited."attemptId" = transitioned."id"
    `;
    if (rows[0]) return mapCheckoutAttempt(rows[0]);
    const existing = await readCheckoutAttempt(organizationId, attemptId);
    if (!existing) throw repoError("CHECKOUT_ATTEMPT_NOT_FOUND", "Checkout attempt does not exist.");
    if (existing.stripeCheckoutSessionId && existing.stripeCheckoutSessionId !== sessionId) {
      throw repoError("CHECKOUT_ATTEMPT_SESSION_CONFLICT", "Checkout Session ID cannot be changed.");
    }
    if (existing.status === nextStatus && existing.stripeCheckoutSessionId === sessionId) {
      const priorAudit = await db.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "CheckoutAttemptReconciliation"
        WHERE "organizationId" = ${organizationId}
          AND "attemptId" = ${attemptId}
          AND "outcome" = ${nextStatus}
          AND "actorType" = ${evidence.actor.type}
          AND "actorId" = ${evidence.actor.id.trim()}
          AND "evidenceType" = ${evidence.evidenceType}
          AND "evidenceReference" = ${evidence.evidenceReference.trim()}
        LIMIT 1
      `;
      if (priorAudit[0]) return existing;
      throw repoError("CHECKOUT_ATTEMPT_INVALID_TRANSITION", "No matching prior reconciliation result exists.");
    }
    if (existing.status === "RECONCILIATION_REQUIRED") {
      throw repoError("CHECKOUT_ATTEMPT_LEASE_EXPIRED", "Reconciliation lease is expired or has been replaced.");
    }
    throw repoError("CHECKOUT_ATTEMPT_INVALID_TRANSITION", "Checkout attempt cannot be reconciled to that state.");
  };

  const applyCheckoutLifecycleEvent = async (
    event: CheckoutLifecycleEventInput,
  ): Promise<CheckoutLifecycleEventResult> => {
    if (!event || typeof event !== "object") {
      throw repoError("INVALID_INPUT", "A valid checkout lifecycle event is required.");
    }
    const rawFields = [
      event.organizationId,
      event.attemptId,
      event.stripeCustomerId,
      event.stripeCheckoutSessionId,
    ];
    if (rawFields.some((value) => typeof value !== "string")) {
      throw repoError("INVALID_INPUT", "A valid checkout lifecycle event is required.");
    }
    if (event.stripeSessionExpiresAt != null && typeof event.stripeSessionExpiresAt !== "string") {
      throw repoError("INVALID_INPUT", "Stripe Checkout Session expiry must be a valid date string.");
    }
    const organizationId = event?.organizationId?.trim();
    const attemptId = event?.attemptId?.trim();
    const customerId = event?.stripeCustomerId?.trim();
    const sessionId = event?.stripeCheckoutSessionId?.trim();
    if (!organizationId || !attemptId || !customerId || !sessionId ||
        !["COMPLETED", "EXPIRED"].includes(event?.nextStatus)) {
      throw repoError("INVALID_INPUT", "A valid checkout lifecycle event is required.");
    }
    const sessionExpiry = toDate(event.stripeSessionExpiresAt, "stripeSessionExpiresAt");
    const input: CheckoutLifecycleEventInput = {
      organizationId,
      attemptId,
      stripeCustomerId: customerId,
      stripeCheckoutSessionId: sessionId,
      nextStatus: event.nextStatus,
      stripeSessionExpiresAt: sessionExpiry instanceof Date ? sessionExpiry.toISOString() : null,
    };

    if (runTransaction) {
      return runTransaction(
        (tx) => createOperations(tx).applyCheckoutLifecycleEvent(input),
        { isolationLevel: "ReadCommitted" },
      );
    }

    const organizations = await db.$queryRaw<Array<{ id: string; stripeCustomerId: string | null }>>`
      SELECT "id", "stripeCustomerId"
      FROM "Organization"
      WHERE "id" = ${organizationId}
      FOR UPDATE
    `;
    const organization = organizations[0];
    if (!organization) throw repoError("ORGANIZATION_NOT_FOUND", "Organization does not exist.");
    if (organization.stripeCustomerId && organization.stripeCustomerId !== customerId) {
      throw repoError(
        "CHECKOUT_ATTEMPT_CUSTOMER_CONFLICT",
        "Stripe event customer does not match the organization’s billing customer.",
      );
    }
    const customerOwners = await findStripeCustomerOwners(db, customerId);
    if (customerOwners.some((ownerId) => ownerId !== organizationId) ||
        !customerOwners.includes(organizationId)) {
      throw repoError(
        "STRIPE_MAPPING_CONFLICT",
        "Stripe event customer is not exclusively associated with this organization.",
      );
    }

    const attemptRows = await db.$queryRaw<CheckoutAttemptRow[]>`
      SELECT *
      FROM "CheckoutAttempt"
      WHERE "organizationId" = ${organizationId} AND "id" = ${attemptId}
      FOR UPDATE
    `;
    const existing = attemptRows[0] ? mapCheckoutAttempt(attemptRows[0]) : null;
    if (!existing) throw repoError("CHECKOUT_ATTEMPT_NOT_FOUND", "Checkout attempt does not exist.");
    if (existing.stripeCustomerId !== customerId) {
      throw repoError(
        "CHECKOUT_ATTEMPT_CUSTOMER_CONFLICT",
        "Stripe event customer does not match the checkout attempt.",
      );
    }
    if (existing.stripeCheckoutSessionId && existing.stripeCheckoutSessionId !== sessionId) {
      throw repoError("CHECKOUT_ATTEMPT_SESSION_CONFLICT", "Stripe event session does not match the checkout attempt.");
    }
    if (
      existing.stripeSessionExpiresAt && sessionExpiry instanceof Date &&
      existing.stripeSessionExpiresAt !== sessionExpiry.toISOString()
    ) {
      throw repoError("CHECKOUT_ATTEMPT_SESSION_CONFLICT", "Stripe event expiry does not match the checkout attempt.");
    }
    if (["COMPLETED", "EXPIRED", "NO_SESSION_CONFIRMED"].includes(existing.status)) {
      if (
        existing.status === event.nextStatus &&
        existing.stripeCheckoutSessionId === sessionId &&
        existing.stripeCustomerId === customerId
      ) {
        return {
          id: existing.id,
          organizationId: existing.organizationId,
          stripeCustomerId: customerId,
          stripeCheckoutSessionId: sessionId,
          status: existing.status,
        };
      }
      throw repoError(
        "CHECKOUT_ATTEMPT_INVALID_TRANSITION",
        "A terminal checkout attempt cannot be changed by this Stripe event.",
      );
    }
    if (existing.status === "RECONCILIATION_REQUIRED") {
      throw repoError(
        "CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED",
        "A checkout attempt awaiting reconciliation must use the trusted reconciliation flow.",
      );
    }
    if (!["SESSION_CREATING", "SESSION_CREATED"].includes(existing.status)) {
      throw repoError("CHECKOUT_ATTEMPT_INVALID_TRANSITION", "Checkout attempt cannot accept this Stripe event.");
    }

    let updated: CheckoutAttemptRow[];
    try {
      updated = await db.$queryRaw<CheckoutAttemptRow[]>`
        UPDATE "CheckoutAttempt"
        SET "stripeCheckoutSessionId" = ${sessionId},
            "stripeCustomerId" = ${customerId},
            "status" = ${event.nextStatus}::"CheckoutAttemptStatus",
            "sessionCreatedAt" = COALESCE("sessionCreatedAt", clock_timestamp()),
            "stripeSessionExpiresAt" = COALESCE("stripeSessionExpiresAt", ${sessionExpiry ?? null}),
            "leaseExpiresAt" = NULL,
            "updatedAt" = clock_timestamp()
        WHERE "organizationId" = ${organizationId}
          AND "id" = ${attemptId}
          AND "status" = ${existing.status}::"CheckoutAttemptStatus"
          AND ("stripeCheckoutSessionId" IS NULL OR "stripeCheckoutSessionId" = ${sessionId})
          AND "stripeCustomerId" = ${customerId}
        RETURNING *
      `;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw repoError("CHECKOUT_ATTEMPT_SESSION_CONFLICT", "Stripe Checkout Session is already bound to another attempt.");
      }
      throw error;
    }
    if (!updated[0]) {
      throw repoError("CHECKOUT_ATTEMPT_INVALID_TRANSITION", "Checkout attempt changed before the Stripe event was applied.");
    }

    const result = mapCheckoutAttemptLookup(updated[0]);
    return {
      id: result.id,
      organizationId: result.organizationId,
      stripeCustomerId: result.stripeCustomerId,
      stripeCheckoutSessionId: result.stripeCheckoutSessionId,
      status: result.status,
    };
  };

  return {
    findSubscriptionByOrganizationId,
    createSubscription,
    updateSubscription,
    associateStripeCustomerId,
    findStripeCustomerIdForOrganization,
    listPaymentsForOrganization,
    upsertPaymentByInvoice,
    findOrganizationIdByStripeCustomerId,
    findOrganizationIdByStripeSubscriptionId,
    findOrganizationIdByStripeIds,
    hasProcessedWebhookEvent,
    createProcessedWebhookEvent,
    getOrCreateCheckoutAttempt,
    bindCheckoutAttemptCustomerId,
    findCheckoutAttemptById,
    findCheckoutAttemptByStripeSessionId,
    claimCheckoutAttempt,
    claimCheckoutAttemptForReconciliation,
    persistCheckoutSession,
    markCheckoutAttemptReconciliationRequired,
    transitionCheckoutAttempt,
    confirmCheckoutAttemptHasNoSession,
    reconcileCheckoutAttemptWithSession,
    applyCheckoutLifecycleEvent,
  };
}

/**
 * Server-only persistence foundation. Callers must pass organization IDs from
 * verified server-side authorization (for billing routes, BillingActor).
 */
export function createBillingRepository(
  prisma: PrismaClient = getPrisma(),
): BillingRepository {
  const runTransaction: TransactionRunner = (work, options) => prisma.$transaction(work, options);
  const {
    applyCheckoutLifecycleEvent: _applyCheckoutLifecycleEvent,
    ...operations
  } = createOperations(prisma, runTransaction);
  return {
    ...operations,
    transaction: (work) => prisma.$transaction(
      (tx) => work(withoutCheckoutAttemptOperations(createOperations(tx))),
    ),
    checkoutAttemptTransaction: (work) => prisma.$transaction(
      (tx) => work(checkoutAttemptOperations(createOperations(tx))),
      { isolationLevel: "ReadCommitted" },
    ),
  };
}

/**
 * Internal persistence adapter for a checkout lifecycle event that has already
 * passed webhook signature and payload verification. This adapter performs no
 * Stripe signature verification and is intentionally separate from the normal
 * billing repository surface.
 */
export function createCheckoutWebhookPersistence(
  prisma: PrismaClient = getPrisma(),
): CheckoutWebhookPersistence {
  const runTransaction: TransactionRunner = (work, options) => prisma.$transaction(work, options);
  const operations = createOperations(prisma, runTransaction);
  return { applyCheckoutLifecycleEvent: operations.applyCheckoutLifecycleEvent };
}
