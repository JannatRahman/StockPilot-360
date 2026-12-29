"use client";

import { createContext, useContext } from "react";
import type { Dispatch, SetStateAction } from "react";

export interface ActiveOrganizationSummary {
  membershipId: string;
  organizationId: string;
  name: string;
  slug: string;
  status: string;
  baseCurrencyCode: string | null;
  timezone: string;
  defaultLandedCostMethod: string;
  roleKeys: string[];
  permissions: string[];
}

export type OrganizationContextStatus =
  | "loading"
  | "ready"
  | "unauthenticated"
  | "empty"
  | "error";

export interface OrganizationContextValue {
  organizations: ActiveOrganizationSummary[];
  organizationId: string | null;
  organization: ActiveOrganizationSummary | null;
  userEmail: string | null;
  setOrganizationId: Dispatch<SetStateAction<string | null>>;
  loading: boolean;
  error: string | null;
  status: OrganizationContextStatus;
  refetch: () => void;
}

export const OrganizationContext = createContext<OrganizationContextValue | null>(null);

export function useOrganization(): OrganizationContextValue {
  const value = useContext(OrganizationContext);
  if (!value) {
    throw new Error("useOrganization must be used inside OrganizationProvider.");
  }
  return value;
}
