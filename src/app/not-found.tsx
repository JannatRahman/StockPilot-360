"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Boxes,
  Home,
  Search,
} from "lucide-react";

export default function NotFound() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#FAFAF6] px-6 py-16 text-[#1A120B]">
      {/* Background decoration */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-40 -top-40 h-96 w-96 rounded-full bg-[#D5CEA3]/20 blur-3xl" />
        <div className="absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-[#E5E5CB]/40 blur-3xl" />

        <div className="absolute inset-0 opacity-[0.035] [background-image:linear-gradient(#3C2A21_1px,transparent_1px),linear-gradient(90deg,#3C2A21_1px,transparent_1px)] [background-size:48px_48px]" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-3xl text-center">
        {/* Brand */}
        <Link
          href="/"
          className="mb-12 inline-flex items-center gap-3"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1A120B] text-white shadow-lg shadow-[#1A120B]/15">
            <Boxes size={23} />
          </div>

          <div className="text-left">
            <p className="text-lg font-bold tracking-tight text-[#1A120B]">
              StockPilot <span className="text-[#8A735D]">360</span>
            </p>

            <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-[#81776D]">
              Inventory Intelligence
            </p>
          </div>
        </Link>

        {/* 404 Illustration */}
        <div className="relative mx-auto mb-8 flex h-56 max-w-md items-center justify-center">
          <div className="absolute h-48 w-48 rounded-full border border-dashed border-[#D5CEA3]" />

          <div className="absolute h-36 w-36 rounded-full bg-[#E5E5CB]/60" />

          <div className="relative flex items-center gap-2">
            <span className="text-8xl font-black tracking-tighter text-[#D5CEA3] sm:text-9xl">
              4
            </span>

            <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-[#D5CEA3] bg-white shadow-xl shadow-[#3C2A21]/10 sm:h-28 sm:w-28">
              <Boxes
                size={52}
                strokeWidth={1.3}
                className="text-[#3C2A21]"
              />

              <span className="absolute -right-2 -top-2 h-5 w-5 rounded-full border-4 border-[#FAFAF6] bg-[#8A735D]" />
            </div>

            <span className="text-8xl font-black tracking-tighter text-[#D5CEA3] sm:text-9xl">
              4
            </span>
          </div>

          <div className="absolute right-8 top-4 rounded-xl border border-[#E5E5CB] bg-white px-3 py-2 text-[10px] font-semibold text-[#81776D] shadow-sm">
            <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-red-400" />
            ROUTE NOT FOUND
          </div>

          <div className="absolute bottom-3 left-8 rounded-lg border border-[#E5E5CB] bg-white px-3 py-2 text-[10px] font-semibold tracking-wider text-[#81776D] shadow-sm">
            ERROR 404
          </div>
        </div>

        {/* Content */}
        <div className="mx-auto max-w-xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#D5CEA3] bg-[#E5E5CB]/40 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#665B48]">
            <Search size={12} />
            Page unavailable
          </div>

          <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-[#1A120B] sm:text-5xl md:text-6xl">
            Looks like this
            <br />
            <span className="text-[#8A735D]">box is empty.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-[#81776D] sm:text-base">
            We couldn&apos;t find the page you&apos;re looking for. It may have been
            moved, deleted, or the link might be incorrect.
          </p>

          {/* Actions */}
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/"
              className="group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1A120B] px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-[#1A120B]/15 transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#3C2A21] sm:w-auto"
            >
              <Home size={16} />
              Back to Home

              <ArrowUpRight
                size={15}
                className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              />
            </Link>

            <button
              type="button"
              onClick={() => window.history.back()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#D5CEA3] bg-white px-7 py-3.5 text-sm font-semibold text-[#3C2A21] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#3C2A21] sm:w-auto"
            >
              <ArrowLeft size={16} />
              Go Back
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-16 border-t border-[#E5E5CB] pt-6">
          <p className="text-xs text-[#81776D]">
            © 2026 StockPilot 360. All rights reserved.
          </p>

          <p className="mt-1 text-[10px] tracking-wide text-[#A69A87]">
            INVENTORY INTELLIGENCE · BUILT FOR BETTER OPERATIONS
          </p>
        </div>
      </div>
    </main>
  );
}
