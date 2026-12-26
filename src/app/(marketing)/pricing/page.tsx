"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, ArrowRight } from "lucide-react";
import Navbar from "@/components/marketing/navbar";
import Footer from "@/components/marketing/footer";
import { AVAILABLE_OWNER_PLANS } from "@/data/owner/workspace";

export default function PricingPage() {
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly");

  return (
    <div className="min-h-screen bg-[#E5E5CB] text-[#1A120B] dark:bg-[#1A120B] dark:text-[#E5E5CB]">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-block rounded-full border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#3C2A21] dark:border-[#4A382C] dark:bg-[#241A14] dark:text-[#D5CEA3]">
            StockPilot 360 Subscriptions
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
            Plans built for multi-warehouse teams
          </h1>
          <p className="mt-3 text-sm text-[#6E5D53] dark:text-[#BDB5AA]">
            Transparent organization pricing with Stripe-hosted billing, role-based access control, and real-time inventory visibility.
          </p>

          <div className="mt-6 inline-flex rounded-xl border border-[#D5CEA3] bg-[#FAF8F2] p-1 dark:border-[#4A382C] dark:bg-[#241A14]">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                billingCycle === "monthly"
                  ? "bg-[#3C2A21] text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
                  : "text-[#6E5D53] dark:text-[#BDB5AA]"
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("annual")}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                billingCycle === "annual"
                  ? "bg-[#3C2A21] text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
                  : "text-[#6E5D53] dark:text-[#BDB5AA]"
              }`}
            >
              Annual Billing
            </button>
          </div>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {AVAILABLE_OWNER_PLANS.map((plan) => {
            const price =
              billingCycle === "annual" ? plan.annualPrice : plan.monthlyPrice;
            const highlighted = plan.id === "plan-pro";

            return (
              <div
                key={plan.id}
                className={`sp-kpi-card flex flex-col rounded-2xl border p-6 ${
                  highlighted
                    ? "border-[#3C2A21] bg-white shadow-md dark:border-[#D5CEA3] dark:bg-[#2B2019]"
                    : "border-[#D5CEA3] bg-[#FAF8F2] dark:border-[#4A382C] dark:bg-[#241A14]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-[#1A120B] dark:text-[#F8F5ED]">
                    {plan.name}
                  </h2>
                  {highlighted && (
                    <span className="rounded-full bg-[#3C2A21] px-2.5 py-0.5 text-[10px] font-semibold text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]">
                      Popular
                    </span>
                  )}
                </div>

                <div className="mt-4">
                  <span className="text-3xl font-bold text-[#1A120B] dark:text-[#F8F5ED]">
                    ${price}
                  </span>
                  <span className="text-xs text-[#6E5D53] dark:text-[#BDB5AA]">
                    /{billingCycle === "annual" ? "year" : "month"}
                  </span>
                </div>

                <ul className="mt-5 flex-1 space-y-2.5 text-xs text-[#5C4B42] dark:text-[#BDB5AA]">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Up to {plan.maxUsers} users
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Up to {plan.maxWarehouses} warehouses
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    {plan.maxProducts.toLocaleString()} products · {plan.maxStorageGb} GB
                  </li>
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      {feat}
                    </li>
                  ))}
                </ul>

                <Link
                  href="/register"
                  className={`mt-6 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                    highlighted
                      ? "bg-[#3C2A21] text-[#E5E5CB] hover:bg-[#1A120B] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
                      : "border border-[#D5CEA3] bg-white text-[#1A120B] hover:bg-[#EFEBD6] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
                  }`}
                >
                  {price === 0 ? "Start Free" : "Get Started"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            );
          })}
        </div>
      </main>

      <Footer />
    </div>
  );
}
