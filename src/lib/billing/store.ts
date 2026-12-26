import "server-only";
import type { BillingCycle } from "./plans";

export type PersistedSubscriptionStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "unpaid"
  | "canceled"
  | "incomplete"
  | "incomplete_expired";

export interface PersistedOrgSubscription {
  organizationId: string;
  organizationName: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  stripePriceId: string | null;
  planId: string;
  planName: string;
  status: PersistedSubscriptionStatus;
  billingCycle: BillingCycle;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: string | null;
  updatedAt: string;
}

export interface PersistedSubscriptionPayment {
  id: string;
  organizationId: string;
  stripeInvoiceId: string;
  stripePaymentIntentId: string | null;
  amountCents: number;
  currency: string;
  status: string;
  invoiceUrl: string | null;
  paidAt: string;
}

interface BillingStoreState {
  subscriptions: Map<string, PersistedOrgSubscription>;
  payments: Map<string, PersistedSubscriptionPayment[]>;
  processedEvents: Set<string>;
}

const globalForBilling = globalThis as unknown as {
  __stockpilotBillingStore?: BillingStoreState;
};

function getStore(): BillingStoreState {
  if (!globalForBilling.__stockpilotBillingStore) {
    const subs = new Map<string, PersistedOrgSubscription>();
    subs.set("org-101", {
      organizationId: "org-101",
      organizationName: "Apex Supply Chain",
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      stripePriceId: null,
      planId: "plan-pro",
      planName: "Pro",
      status: "active",
      billingCycle: "annual",
      currentPeriodStart: "2025-11-14T00:00:00.000Z",
      currentPeriodEnd: "2026-11-14T00:00:00.000Z",
      cancelAtPeriodEnd: false,
      canceledAt: null,
      updatedAt: new Date().toISOString(),
    });

    globalForBilling.__stockpilotBillingStore = {
      subscriptions: subs,
      payments: new Map(),
      processedEvents: new Set(),
    };
  }
  return globalForBilling.__stockpilotBillingStore;
}

export function getOrgSubscription(organizationId: string): PersistedOrgSubscription {
  const store = getStore();
  const existing = store.subscriptions.get(organizationId);
  if (existing) return existing;

  const fallback: PersistedOrgSubscription = {
    organizationId,
    organizationName: "StockPilot Workspace",
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    stripePriceId: null,
    planId: "plan-free",
    planName: "Free",
    status: "active",
    billingCycle: "monthly",
    currentPeriodStart: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    canceledAt: null,
    updatedAt: new Date().toISOString(),
  };
  store.subscriptions.set(organizationId, fallback);
  return fallback;
}

export function upsertOrgSubscription(
  organizationId: string,
  patch: Partial<PersistedOrgSubscription>
): PersistedOrgSubscription {
  const store = getStore();
  const current = getOrgSubscription(organizationId);
  const updated: PersistedOrgSubscription = {
    ...current,
    ...patch,
    organizationId,
    updatedAt: new Date().toISOString(),
  };
  store.subscriptions.set(organizationId, updated);
  return updated;
}

export function findOrganizationIdByStripeIds(
  stripeCustomerId?: string | null,
  stripeSubscriptionId?: string | null
): string | null {
  const store = getStore();
  for (const sub of store.subscriptions.values()) {
    if (stripeSubscriptionId && sub.stripeSubscriptionId === stripeSubscriptionId) {
      return sub.organizationId;
    }
    if (stripeCustomerId && sub.stripeCustomerId === stripeCustomerId) {
      return sub.organizationId;
    }
  }
  return null;
}

export function getOrgPayments(organizationId: string): PersistedSubscriptionPayment[] {
  return getStore().payments.get(organizationId) ?? [];
}

export function recordOrgPayment(payment: PersistedSubscriptionPayment): void {
  const store = getStore();
  const list = store.payments.get(payment.organizationId) ?? [];
  if (list.some((p) => p.stripeInvoiceId === payment.stripeInvoiceId)) {
    return; // Idempotent: prevent duplicate invoice records
  }
  store.payments.set(payment.organizationId, [payment, ...list]);
}

export function hasProcessedStripeEvent(eventId: string): boolean {
  return getStore().processedEvents.has(eventId);
}

export function markStripeEventProcessed(eventId: string): void {
  getStore().processedEvents.add(eventId);
}
