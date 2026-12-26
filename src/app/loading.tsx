
import { Boxes } from "lucide-react";

export default function Loading() {
  return (
    <main
      aria-busy="true"
      aria-live="polite"
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#FAFAF6] px-6 dark:bg-[#17120F]"
    >
      {/* Background decoration */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-40 -top-40 h-96 w-96 rounded-full bg-[#D5CEA3]/20 blur-3xl dark:bg-[#D5CEA3]/[0.04]" />
        <div className="absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-[#E5E5CB]/40 blur-3xl dark:bg-[#8A735D]/[0.06]" />

        <div className="absolute inset-0 bg-[linear-gradient(#3C2A21_1px,transparent_1px),linear-gradient(90deg,#3C2A21_1px,transparent_1px)] [background-size:48px_48px] opacity-[0.025] dark:bg-[linear-gradient(#D5CEA3_1px,transparent_1px),linear-gradient(90deg,#D5CEA3_1px,transparent_1px)]" />
      </div>

      <div className="relative z-10 flex flex-col items-center text-center">
        {/* Animated logo */}
        <div className="relative mb-7 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#3C2A21] text-[#E5E5CB] shadow-xl shadow-[#3C2A21]/15 dark:bg-[#D5CEA3] dark:text-[#1A1A18]">
          <Boxes size={32} strokeWidth={1.6} className="animate-pulse" />

          <span className="absolute -right-1 -top-1 h-3.5 w-3.5 animate-ping rounded-full bg-[#D5CEA3] dark:bg-[#8A735D]" />
        </div>

        {/* Brand */}
        <h1 className="text-xl font-bold tracking-tight text-[#1A1A18] dark:text-[#F8F5ED]">
          StockPilot{" "}
          <span className="text-[#8A735D] dark:text-[#D5CEA3]">360</span>
        </h1>

        <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-[#999387] dark:text-[#AFA79C]">
          Inventory Intelligence
        </p>

        {/* Loader */}
        <div className="mt-10 flex items-center gap-2">
          {[0, 1, 2].map((item) => (
            <span
              key={item}
              className="h-2 w-2 animate-bounce rounded-full bg-[#8A735D] dark:bg-[#D5CEA3]"
              style={{ animationDelay: `${item * 150}ms` }}
            />
          ))}
        </div>

        <p className="mt-4 text-sm font-medium text-[#3C2A21] dark:text-[#E5E5CB]">
          Preparing your workspace
        </p>

        <p className="mt-1 text-xs text-[#999387] dark:text-[#AFA79C]">
          Please wait while we get everything ready.
        </p>
      </div>
    </main>
  );
}
