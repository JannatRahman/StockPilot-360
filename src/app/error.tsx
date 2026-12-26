
"use client";

import { AlertTriangle, ArrowLeft, Boxes, RefreshCw } from "lucide-react";
import Link from "next/link";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main
      role="alert"
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F8F8F4] px-6 py-16 text-[#1A1A18]"
    >
      {/* Background decoration */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-40 -top-40 h-96 w-96 rounded-full bg-[#D5CEA3]/20 blur-3xl" />
        <div className="absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-[#E5E5CB]/40 blur-3xl" />

        <div className="absolute inset-0 opacity-[0.035] [background-image:linear-gradient(#3C2A21_1px,transparent_1px),linear-gradient(90deg,#3C2A21_1px,transparent_1px)] [background-size:48px_48px]" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-xl text-center">
        {/* Brand */}
        <Link href="/" className="mb-14 inline-flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#112D4E] text-white shadow-lg shadow-[#112D4E]/15">
            <Boxes size={23} />
          </div>

          <div className="text-left">
            <p className="text-lg font-bold tracking-tight">
              StockPilot <span className="text-[#3F72AF]">360</span>
            </p>
            <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-[#8B8175]">
              Inventory Intelligence
            </p>
          </div>
        </Link>

        {/* Error illustration */}
        <div className="relative mx-auto mb-9 flex h-44 w-44 items-center justify-center">
          <div className="absolute inset-0 rounded-full border border-dashed border-[#D5CEA3] animate-[spin_30s_linear_infinite]" />

          <div className="flex h-28 w-28 items-center justify-center rounded-[2rem] border border-[#E5E5CB] bg-white shadow-xl shadow-[#3C2A21]/10">
            <AlertTriangle
              size={52}
              strokeWidth={1.4}
              className="text-[#9B896F]"
            />
          </div>

          <span className="absolute right-3 top-5 h-3 w-3 rounded-full bg-red-400 ring-4 ring-[#F8F8F4]" />
          <span className="absolute bottom-4 left-2 h-2.5 w-2.5 rounded-full bg-[#3F72AF]" />
        </div>

        {/* Content */}
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#D5CEA3] bg-[#E5E5CB]/40 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#665B48]">
          <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
          Unexpected error
        </div>

        <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
          Something went
          <br />
          <span className="text-[#9B896F]">wrong.</span>
        </h1>

        <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-[#77746C] sm:text-base">
          We encountered an unexpected problem while processing your request.
          Don't worry, your workspace is still here. Please try again.
        </p>

        {/* Actions */}
        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={reset}
            className="group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#112D4E] px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-[#112D4E]/15 transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#1B416A] sm:w-auto"
          >
            <RefreshCw
              size={16}
              className="transition-transform duration-500 group-hover:rotate-180"
            />
            Try Again
          </button>

          <Link
            href="/"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#DDD9C9] bg-white px-7 py-3.5 text-sm font-semibold text-[#3C2A21] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#3C2A21] sm:w-auto"
          >
            <ArrowLeft size={16} />
            Back to Home
          </Link>
        </div>

        {/* Error reference */}
        {error.digest && (
          <p className="mt-7 text-[10px] tracking-wide text-[#A49C8E]">
            Error Reference: {error.digest}
          </p>
        )}

        {/* Footer */}
        <div className="mt-14 border-t border-[#E5E5CB] pt-6">
          <p className="text-xs text-[#999387]">
            © {new Date().getFullYear()} StockPilot 360. All rights reserved.
          </p>
          <p className="mt-1 text-[10px] tracking-wide text-[#B0A999]">
            INVENTORY INTELLIGENCE · BUILT FOR BETTER OPERATIONS
          </p>
        </div>
      </div>
    </main>
  );
}
