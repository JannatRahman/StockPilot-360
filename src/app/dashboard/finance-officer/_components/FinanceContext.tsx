"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ValuationMethod } from "../_data/types";

export interface FinanceProfileState {
  name: string;
  email: string;
  phone: string;
  avatarInitials: string;
  department: string;
  timezone: string;
}

interface FinanceContextValue {
  valuationMethod: ValuationMethod;
  setValuationMethod: (method: ValuationMethod) => void;
  profile: FinanceProfileState;
  updateProfile: (patch: Partial<FinanceProfileState>) => void;
  toastMessage: string | null;
  notify: (msg: string) => void;
  dismissToast: () => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [valuationMethod, setValuationMethod] = useState<ValuationMethod>("FIFO");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [profile, setProfile] = useState<FinanceProfileState>({
    name: "Priya Nair",
    email: "pnair@apexsupply.io",
    phone: "+880 1711-009988",
    avatarInitials: "PN",
    department: "Corporate Finance & Costing",
    timezone: "Asia/Dhaka (UTC+6)",
  });

  const notify = useCallback((msg: string) => setToastMessage(msg), []);
  const dismissToast = useCallback(() => setToastMessage(null), []);
  const updateProfile = useCallback(
    (patch: Partial<FinanceProfileState>) => {
      setProfile((prev) => ({ ...prev, ...patch }));
      setToastMessage("Finance Officer profile updated in local session state.");
    },
    []
  );

  const value = useMemo<FinanceContextValue>(
    () => ({
      valuationMethod,
      setValuationMethod,
      profile,
      updateProfile,
      toastMessage,
      notify,
      dismissToast,
    }),
    [valuationMethod, profile, updateProfile, toastMessage, notify, dismissToast]
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) {
    throw new Error("useFinance must be used within FinanceProvider");
  }
  return ctx;
}
