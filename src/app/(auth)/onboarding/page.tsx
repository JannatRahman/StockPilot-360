"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";

export default function OnboardingPage() {
  const router = useRouter();
  const [orgName, setOrgName] = useState("");
  const [industry, setIndustry] = useState("Wholesale & Distribution");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) return;
    setSubmitted(true);
    setTimeout(() => {
      router.push("/dashboard/owner/subscription");
    }, 900);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#E5E5CB] px-4 py-12 dark:bg-[#1A120B]">
      <div className="w-full max-w-lg rounded-2xl border border-[#D5CEA3] bg-[#FAF8F2] p-8 shadow-xl dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3C2A21] text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#1A120B] dark:text-[#F8F5ED]">
              Organization Onboarding
            </h1>
            <p className="text-xs text-[#6E5D53] dark:text-[#BDB5AA]">
              Create your StockPilot 360 workspace or accept a pending team invitation.
            </p>
          </div>
        </div>

        {submitted ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Workspace initialized
            </div>
            <p className="mt-1 text-xs text-emerald-800">
              Redirecting you to select a StockPilot 360 subscription plan...
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-sm">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                Organization Name
              </label>
              <input
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="e.g., Apex Supply Chain"
                className="w-full rounded-xl border border-[#D5CEA3] bg-white px-4 py-2.5 text-sm text-[#1A120B] outline-none focus:border-[#3C2A21] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                Primary Operation Type
              </label>
              <select
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="w-full rounded-xl border border-[#D5CEA3] bg-white px-4 py-2.5 text-sm text-[#1A120B] outline-none focus:border-[#3C2A21] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
              >
                <option value="Wholesale & Distribution">Wholesale & Distribution</option>
                <option value="Retail & E-Commerce">Retail & E-Commerce</option>
                <option value="Manufacturing">Manufacturing</option>
                <option value="Cold Chain Logistics">Cold Chain Logistics</option>
              </select>
            </div>

            <div className="rounded-xl border border-[#D5CEA3]/70 bg-white/70 p-3 text-xs text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#BDB5AA]">
              <div className="flex items-center gap-1.5 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#3C2A21] dark:text-[#D5CEA3]" />
                Security & Role Policy
              </div>
              <p className="mt-1">
                Google sign-in never auto-grants privileged roles across existing organizations. Invited team members should use their organization invite link.
              </p>
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3C2A21] px-5 py-3 text-sm font-semibold text-[#E5E5CB] transition hover:bg-[#1A120B] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
            >
              Continue to Subscription Setup
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}

        <div className="mt-6 flex items-center justify-between border-t border-[#D5CEA3]/70 pt-4 text-xs text-[#6E5D53] dark:border-[#4A382C] dark:text-[#BDB5AA]">
          <Link href="/login" className="hover:underline">
            Back to Sign In
          </Link>
          <Link href="/pricing" className="font-semibold text-[#3C2A21] hover:underline dark:text-[#D5CEA3]">
            View Plans & Pricing
          </Link>
        </div>
      </div>
    </div>
  );
}
