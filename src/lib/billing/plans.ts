import "server-only";
import { AVAILABLE_OWNER_PLANS } from "@/data/owner/workspace";
import type { OwnerPlanTier } from "@/types/owner";

export type BillingCycle = "monthly" | "annual";

export interface PlanStripePriceEnv {
  monthlyEnvKey?: string;
  annualEnvKey?: string;
}

const PLAN_ENV_MAP: Record<string, PlanStripePriceEnv> = {
  "plan-free": {},
  "plan-basic": {
    monthlyEnvKey: "STRIPE_PRICE_BASIC_MONTHLY",
    annualEnvKey: "STRIPE_PRICE_BASIC_ANNUAL",
  },
  "plan-pro": {
    monthlyEnvKey: "STRIPE_PRICE_PRO_MONTHLY",
    annualEnvKey: "STRIPE_PRICE_PRO_ANNUAL",
  },
  "plan-enterprise": {
    monthlyEnvKey: "STRIPE_PRICE_ENTERPRISE_MONTHLY",
    annualEnvKey: "STRIPE_PRICE_ENTERPRISE_ANNUAL",
  },
};

export function getTrustedPlan(planId: string): OwnerPlanTier | null {
  return AVAILABLE_OWNER_PLANS.find((p) => p.id === planId) ?? null;
}

export function getStripePriceIdForPlan(
  planId: string,
  billingCycle: BillingCycle
): { priceId: string | null; envKey: string | null } {
  const mapping = PLAN_ENV_MAP[planId];
  if (!mapping) return { priceId: null, envKey: null };

  const envKey =
    billingCycle === "annual"
      ? mapping.annualEnvKey ?? null
      : mapping.monthlyEnvKey ?? null;

  if (!envKey) return { priceId: null, envKey: null };

  const value = process.env[envKey]?.trim();
  return { priceId: value && value.length > 0 ? value : null, envKey };
}

export function resolvePlanFromStripePriceId(priceId: string | null | undefined): {
  planId: string;
  billingCycle: BillingCycle;
} | null {
  if (!priceId) return null;

  for (const [planId, mapping] of Object.entries(PLAN_ENV_MAP)) {
    if (mapping.monthlyEnvKey && process.env[mapping.monthlyEnvKey]?.trim() === priceId) {
      return { planId, billingCycle: "monthly" };
    }
    if (mapping.annualEnvKey && process.env[mapping.annualEnvKey]?.trim() === priceId) {
      return { planId, billingCycle: "annual" };
    }
  }
  return null;
}
