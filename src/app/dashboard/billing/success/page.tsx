"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";

interface VerifyResponse {
  verified: boolean;
  webhookSynced: boolean;
  verificationMessage: string | null;
  checkoutSessionStatus: string | null;
  paymentStatus: string | null;
  stripeSubscriptionStatus: string | null;
  organizationId: string;
  organizationName: string;
  planName: string;
  billingCycle: string;
}

function BillingSuccessContent() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session_id");

  const [loading, setLoading] = useState(Boolean(sessionId));
  const [error, setError] = useState<string | null>(
    sessionId ? null : "No Stripe Checkout session_id was provided in the URL."
  );
  const [data, setData] = useState<VerifyResponse | null>(null);

  const runVerification = useCallback(async (id: string) => {
    const res = await fetch(
      `/api/v1/subscriptions/verify?session_id=${encodeURIComponent(id)}`,
      { cache: "no-store", credentials: "include" }
    );
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload.error || "Unable to verify Stripe Checkout session.");
    }
    return payload as VerifyResponse;
  }, []);

  const verifySession = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    setError(null);
    try {
      const payload = await runVerification(sessionId);
      setData(payload);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Network error while verifying subscription status."
      );
    } finally {
      setLoading(false);
    }
  }, [sessionId, runVerification]);

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    runVerification(sessionId)
      .then((payload) => {
        if (active) setData(payload);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Network error while verifying subscription status."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId, runVerification]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#E5E5CB] px-4 py-12 dark:bg-[#1A120B]">
      <div className="w-full max-w-lg rounded-2xl border border-[#D5CEA3] bg-[#FAF8F2] p-8 shadow-xl dark:border-[#4A382C] dark:bg-[#241A14]">
        {loading ? (
          <div className="flex flex-col items-center py-8 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#3C2A21] dark:text-[#D5CEA3]" />
            <h1 className="mt-4 text-lg font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Verifying Stripe Subscription...
            </h1>
            <p className="mt-1 text-xs text-[#6E5D53] dark:text-[#BDB5AA]">
              Confirming checkout session and organization billing state on the server.
            </p>
          </div>
        ) : error ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-700">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-[#1A120B] dark:text-[#F8F5ED]">
              Verification Failed
            </h1>
            <p className="text-sm text-[#6E5D53] dark:text-[#BDB5AA]">{error}</p>
            <div className="flex justify-center gap-3 pt-2">
              <Link
                href="/dashboard/owner/subscription"
                className="rounded-xl bg-[#3C2A21] px-4 py-2.5 text-xs font-semibold text-[#E5E5CB] hover:bg-[#1A120B]"
              >
                Return to Subscription
              </Link>
            </div>
          </div>
        ) : data ? (
          <div className="space-y-5">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                  data.verified
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {data.verified ? (
                  <CheckCircle2 className="h-6 w-6" />
                ) : (
                  <Clock className="h-6 w-6" />
                )}
              </div>
              <div>
                <h1 className="text-xl font-bold text-[#1A120B] dark:text-[#F8F5ED]">
                  {data.verified
                    ? "Subscription Confirmed"
                    : "Subscription Not Confirmed"}
                </h1>
                <p className="mt-1 text-xs text-[#6E5D53] dark:text-[#BDB5AA]">
                  {data.verified
                    ? data.webhookSynced
                      ? "Stripe confirms this subscription and its billing record is synchronized."
                      : "Stripe confirms this subscription. Billing record synchronization is pending."
                    : data.verificationMessage ??
                      "Stripe has not confirmed an active or trialing subscription."}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 text-xs dark:border-[#4A382C] dark:bg-[#2B2019]">
              <dl className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-[#6E5D53] dark:text-[#BDB5AA]">Organization</dt>
                  <dd className="mt-0.5 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                    {data.organizationName}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6E5D53] dark:text-[#BDB5AA]">Selected Plan</dt>
                  <dd className="mt-0.5 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                    {data.planName} ({data.billingCycle})
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6E5D53] dark:text-[#BDB5AA]">Subscription Status</dt>
                  <dd className="mt-0.5 font-semibold capitalize text-[#1A120B] dark:text-[#F8F5ED]">
                    {data.verified
                      ? data.stripeSubscriptionStatus ?? "unknown"
                      : data.stripeSubscriptionStatus === "active" ||
                          data.stripeSubscriptionStatus === "trialing"
                        ? "Not confirmed"
                        : data.stripeSubscriptionStatus ?? "Not confirmed"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6E5D53] dark:text-[#BDB5AA]">Checkout Status</dt>
                  <dd className="mt-0.5 font-semibold capitalize text-[#1A120B] dark:text-[#F8F5ED]">
                    {data.checkoutSessionStatus ?? "unknown"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6E5D53] dark:text-[#BDB5AA]">Payment Status</dt>
                  <dd className="mt-0.5 font-semibold capitalize text-[#1A120B] dark:text-[#F8F5ED]">
                    {data.paymentStatus ?? "pending"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6E5D53] dark:text-[#BDB5AA]">Webhook Sync</dt>
                  <dd className="mt-0.5 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                    {!data.verified
                      ? "Not applicable"
                      : data.webhookSynced
                        ? "Synchronized"
                        : "Sync pending"}
                  </dd>
                </div>
              </dl>
            </div>

            {data.verified && !data.webhookSynced && (
              <button
                type="button"
                onClick={verifySession}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#D5CEA3] bg-white px-4 py-2.5 text-xs font-semibold text-[#1A120B] hover:bg-[#EFEBD6] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh Verification Status
              </button>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Link
                href="/dashboard/owner/subscription"
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#D5CEA3] bg-white px-4 py-2.5 text-xs font-semibold text-[#1A120B] hover:bg-[#EFEBD6] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
              >
                <CreditCard className="h-3.5 w-3.5" />
                Subscription Details
              </Link>
              <Link
                href="/dashboard/owner"
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#3C2A21] px-4 py-2.5 text-xs font-semibold text-[#E5E5CB] hover:bg-[#1A120B] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
              >
                Go to Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function BillingSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#E5E5CB] text-sm text-[#1A120B]">
          Loading verification...
        </div>
      }
    >
      <BillingSuccessContent />
    </Suspense>
  );
}
