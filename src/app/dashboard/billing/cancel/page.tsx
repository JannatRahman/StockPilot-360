import Link from "next/link";
import { ArrowLeft, RotateCcw, XCircle } from "lucide-react";

export default function BillingCancelPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#E5E5CB] px-4 py-12 dark:bg-[#1A120B]">
      <div className="w-full max-w-md rounded-2xl border border-[#D5CEA3] bg-[#FAF8F2] p-8 text-center shadow-xl dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EFEBD6] text-[#3C2A21] dark:bg-[#33261E] dark:text-[#D5CEA3]">
          <XCircle className="h-6 w-6" />
        </div>

        <h1 className="mt-4 text-xl font-bold text-[#1A120B] dark:text-[#F8F5ED]">
          Checkout Cancelled
        </h1>
        <p className="mt-2 text-sm text-[#6E5D53] dark:text-[#BDB5AA]">
          Your Stripe Checkout session was cancelled. No charges were made and your organization&apos;s existing subscription remains unchanged.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <Link
            href="/dashboard/owner"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D5CEA3] bg-white px-4 py-2.5 text-xs font-semibold text-[#1A120B] hover:bg-[#EFEBD6] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dashboard
          </Link>
          <Link
            href="/dashboard/owner/subscription"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#3C2A21] px-4 py-2.5 text-xs font-semibold text-[#E5E5CB] hover:bg-[#1A120B] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Retry Subscription
          </Link>
        </div>
      </div>
    </div>
  );
}
