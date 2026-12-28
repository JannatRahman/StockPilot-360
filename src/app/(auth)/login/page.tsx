
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  ArrowRight,
  Loader2,
  Boxes,
  Package,
  Layers3,
  ShieldCheck,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

import { authClient, signIn } from "@/lib/auth-client";
import { getMembershipDashboardPath } from "@/lib/auth/role-redirect";

export default function SignInPage() {
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState("");

  const handleGoogleSignIn = async () => {
    setError("");
    setIsGoogleLoading(true);

    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/auth/redirect",
      });

      if (result?.error) {
        setError(result.error.message || "Google sign-in failed.");
        setIsGoogleLoading(false);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Google sign-in failed. Please try again."
      );
      setIsGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError("");
    setIsLoading(true);

    try {
      const result = await signIn.email({
        email: email.trim(),
        password,
      });

      if (result.error) {
        throw new Error(
          result.error.message || "Invalid email or password."
        );
      }

      const response = await fetch("/api/v1/organizations", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Unable to retrieve your account information.");
      }

      const memberships = await response.json();
      const dashboardPath = getMembershipDashboardPath(memberships?.items ?? []);

      router.replace(dashboardPath ?? "/onboarding");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const floatingTransition = (duration: number, delay = 0) =>
    shouldReduceMotion
      ? { duration: 0 }
      : {
          duration,
          delay,
          repeat: Infinity,
          repeatType: "reverse" as const,
          ease: "easeInOut" as const,
        };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F7F6F0] px-4 py-12 text-[#1A1A18] selection:bg-[#D5CEA3] selection:text-[#3C2A21] dark:bg-[#171512] dark:text-[#FAFAF6]">

      {/* Ambient background */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[500px] w-[500px] rounded-full bg-[#D5CEA3]/30 blur-[110px] dark:bg-[#8A735D]/15" />

        <div className="absolute -bottom-48 -right-40 h-[550px] w-[550px] rounded-full bg-[#8A735D]/15 blur-[120px] dark:bg-[#D5CEA3]/10" />

        <div className="absolute left-1/2 top-1/2 h-[700px] w-[700px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#D5CEA3]/30 dark:border-[#D5CEA3]/10" />

        <div className="absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#8A735D]/15 dark:border-[#D5CEA3]/10" />
      </div>

      {/* Floating inventory objects */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">

        {/* Left floating box */}
        <motion.div
          animate={
            shouldReduceMotion
              ? undefined
              : {
                  y: [0, -22, 0],
                  rotate: [-8, -3, -8],
                }
          }
          transition={floatingTransition(6)}
          className="absolute left-[6%] top-[17%] hidden opacity-50 sm:block"
        >
          <div className="flex h-24 w-24 items-center justify-center rounded-2xl border border-[#D5CEA3]/60 bg-gradient-to-br from-[#E5E5CB]/80 to-[#D5CEA3]/30 shadow-[15px_20px_45px_rgba(60,42,33,0.12)] backdrop-blur-sm dark:border-[#8A735D]/30 dark:from-[#3C2A21]/70 dark:to-[#1A1A18]/50">
            <Boxes
              className="h-11 w-11 text-[#8A735D] dark:text-[#D5CEA3]"
              strokeWidth={1.2}
            />
          </div>

          <div className="absolute -bottom-3 left-3 h-2 w-20 rounded-full bg-[#3C2A21]/10 blur-md dark:bg-black/30" />
        </motion.div>

        {/* Right floating package */}
        <motion.div
          animate={
            shouldReduceMotion
              ? undefined
              : {
                  y: [0, 20, 0],
                  rotate: [10, 3, 10],
                }
          }
          transition={floatingTransition(7, 0.5)}
          className="absolute right-[7%] top-[23%] hidden opacity-45 sm:block"
        >
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-[#D5CEA3]/60 bg-gradient-to-br from-white/80 to-[#E5E5CB]/50 shadow-[12px_18px_40px_rgba(60,42,33,0.12)] backdrop-blur-sm dark:border-[#8A735D]/30 dark:from-[#3C2A21]/70 dark:to-[#1A1A18]/50">
            <Package
              className="h-9 w-9 text-[#8A735D] dark:text-[#D5CEA3]"
              strokeWidth={1.2}
            />
          </div>
        </motion.div>

        {/* Bottom floating layers */}
        <motion.div
          animate={
            shouldReduceMotion
              ? undefined
              : {
                  y: [0, -18, 0],
                  rotate: [5, 12, 5],
                }
          }
          transition={floatingTransition(8, 1)}
          className="absolute bottom-[17%] left-[12%] hidden opacity-40 md:block"
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-[#D5CEA3]/50 bg-white/50 shadow-xl backdrop-blur-md dark:bg-[#3C2A21]/40">
            <Layers3
              className="h-8 w-8 text-[#8A735D] dark:text-[#D5CEA3]"
              strokeWidth={1.2}
            />
          </div>
        </motion.div>

        {/* Right bottom security element */}
        <motion.div
          animate={
            shouldReduceMotion
              ? undefined
              : {
                  y: [0, 15, 0],
                  rotate: [0, -8, 0],
                }
          }
          transition={floatingTransition(7, 1.5)}
          className="absolute bottom-[20%] right-[12%] hidden opacity-35 md:block"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-[#D5CEA3]/50 bg-white/50 shadow-xl backdrop-blur-md dark:bg-[#3C2A21]/40">
            <ShieldCheck
              className="h-7 w-7 text-[#8A735D] dark:text-[#D5CEA3]"
              strokeWidth={1.3}
            />
          </div>
        </motion.div>

        {/* Decorative ring */}
        <motion.div
          animate={shouldReduceMotion ? undefined : { rotate: 360 }}
          transition={{
            duration: 35,
            repeat: Infinity,
            ease: "linear",
          }}
          className="absolute -right-20 bottom-[5%] hidden h-64 w-64 rounded-full border border-dashed border-[#8A735D]/20 md:block"
        />

        {/* Small ambient particles */}
        <div className="absolute left-[28%] top-[15%] h-2 w-2 rounded-full bg-[#8A735D]/40 blur-[1px]" />
        <div className="absolute right-[25%] bottom-[20%] h-3 w-3 rounded-full bg-[#D5CEA3] blur-[1px]" />
        <div className="absolute left-[15%] bottom-[35%] h-1.5 w-1.5 rounded-full bg-[#8A735D]/50" />
      </div>

      {/* Login content */}
      <div className="relative z-10 w-full max-w-[440px]">

        {/* Brand */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: -15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-8 text-center"
        >
          <Link href="/" className="inline-flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#3C2A21] text-[#E5E5CB] shadow-lg shadow-[#3C2A21]/15 dark:bg-[#D5CEA3] dark:text-[#3C2A21]">
              <Boxes size={23} strokeWidth={1.7} />
            </span>

            <span className="text-[25px] font-bold tracking-tight text-[#3C2A21] dark:text-[#FAFAF6]">
              StockPilot
              <span className="ml-1.5 text-[#8A735D] dark:text-[#D5CEA3]">
                360
              </span>
            </span>
          </Link>

          <p className="mt-3 text-sm text-[#746B62] dark:text-[#A39A7A]">
            Smart inventory. Better business decisions.
          </p>
        </motion.div>

        {/* Login card */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 25 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.1 }}
          className="rounded-[24px] border border-[#D5CEA3]/50 bg-[#FAFAF6]/90 p-6 shadow-[0_25px_80px_rgba(60,42,33,0.10)] backdrop-blur-xl sm:p-8 dark:border-[#746B62]/30 dark:bg-[#211D19]/90 dark:shadow-black/30"
        >
          <div className="mb-7">
            <div className="mb-3 inline-flex items-center rounded-full border border-[#D5CEA3]/70 bg-[#E5E5CB]/50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#746B62] dark:border-[#8A735D]/40 dark:bg-[#3C2A21]/40 dark:text-[#D5CEA3]">
              Welcome back
            </div>

            <h1 className="text-[27px] font-bold tracking-tight text-[#3C2A21] dark:text-[#FAFAF6]">
              Sign in to your account
            </h1>

            <p className="mt-2 text-sm leading-relaxed text-[#746B62] dark:text-[#A39A7A]">
              Continue managing your inventory and business operations.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">

            {/* Email */}
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-[13px] font-semibold text-[#3C2A21] dark:text-[#E5E5CB]"
              >
                Email address
              </label>

              <div className="group relative">
                <Mail className="absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-[#A39A7A] transition group-focus-within:text-[#8A735D]" />

                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  disabled={isLoading || isGoogleLoading}
                  className="w-full rounded-xl border border-[#D5CEA3]/70 bg-white/70 py-3 pl-11 pr-4 text-sm text-[#3C2A21] outline-none transition duration-200 placeholder:text-[#A39A7A] hover:border-[#A39A7A] focus:border-[#8A735D] focus:ring-4 focus:ring-[#D5CEA3]/25 disabled:opacity-60 dark:border-[#746B62]/50 dark:bg-[#171512]/70 dark:text-[#FAFAF6] dark:placeholder:text-[#746B62] dark:focus:border-[#D5CEA3] dark:focus:ring-[#D5CEA3]/10"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-[13px] font-semibold text-[#3C2A21] dark:text-[#E5E5CB]"
              >
                Password
              </label>

              <div className="group relative">
                <Lock className="absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-[#A39A7A] transition group-focus-within:text-[#8A735D]" />

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  disabled={isLoading || isGoogleLoading}
                  className="w-full rounded-xl border border-[#D5CEA3]/70 bg-white/70 py-3 pl-11 pr-12 text-sm text-[#3C2A21] outline-none transition duration-200 placeholder:text-[#A39A7A] hover:border-[#A39A7A] focus:border-[#8A735D] focus:ring-4 focus:ring-[#D5CEA3]/25 disabled:opacity-60 dark:border-[#746B62]/50 dark:bg-[#171512]/70 dark:text-[#FAFAF6] dark:placeholder:text-[#746B62] dark:focus:border-[#D5CEA3] dark:focus:ring-[#D5CEA3]/10"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#A39A7A] transition hover:text-[#3C2A21] dark:hover:text-[#E5E5CB]"
                >
                  {showPassword ? (
                    <EyeOff className="h-[17px] w-[17px]" />
                  ) : (
                    <Eye className="h-[17px] w-[17px]" />
                  )}
                </button>
              </div>
            </div>

            {/* Forgot password */}
            <div className="flex justify-end">
              <Link
                href="/forgot-password"
                className="text-xs font-semibold text-[#8A735D] transition hover:text-[#3C2A21] hover:underline dark:text-[#D5CEA3] dark:hover:text-[#E5E5CB]"
              >
                Forgot password?
              </Link>
            </div>

            {/* Error */}
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
              >
                {error}
              </motion.div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={isLoading || isGoogleLoading}
              className="group flex w-full items-center justify-center gap-2 rounded-xl bg-[#3C2A21] px-5 py-3.5 text-sm font-semibold text-[#FAFAF6] shadow-lg shadow-[#3C2A21]/15 transition duration-300 hover:-translate-y-0.5 hover:bg-[#5A4031] hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 dark:bg-[#D5CEA3] dark:text-[#3C2A21] dark:shadow-none dark:hover:bg-[#E5E5CB]"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign in
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                </>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#D5CEA3]/70 dark:bg-[#746B62]/40" />

            <span className="text-[10px] font-semibold tracking-[0.15em] text-[#A39A7A]">
              OR CONTINUE WITH
            </span>

            <div className="h-px flex-1 bg-[#D5CEA3]/70 dark:bg-[#746B62]/40" />
          </div>

          {/* Google sign in */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isLoading || isGoogleLoading}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#D5CEA3]/70 bg-white/50 px-5 py-3 text-sm font-semibold text-[#3C2A21] transition duration-200 hover:border-[#A39A7A] hover:bg-[#E5E5CB]/30 disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#746B62]/50 dark:bg-[#171512]/50 dark:text-[#E5E5CB] dark:hover:bg-[#3C2A21]/50"
          >
            {isGoogleLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-[#8A735D] dark:text-[#D5CEA3]" />
                Connecting to Google...
              </>
            ) : (
              <>
                <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.74 7.18l7.98 6.19c4.65-4.29 6.8-10.61 6.8-17.84Z" />
                  <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.78-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.86.92 7.52 2.56 10.78l7.97-6.19Z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.61l-7.98-6.19c-2.21 1.48-5.05 2.3-7.93 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
                </svg>
                Continue with Google
              </>
            )}
          </button>

          {/* Register link */}
          <p className="mt-7 text-center text-sm text-[#746B62] dark:text-[#A39A7A]">
            Don&apos;t have an account?{" "}
            <Link
              href="/register"
              className="font-bold text-[#8A735D] transition hover:text-[#3C2A21] hover:underline dark:text-[#D5CEA3] dark:hover:text-[#E5E5CB]"
            >
              Create an account
            </Link>
          </p>
        </motion.div>

        {/* Footer */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="mt-6 text-center"
        >
          <p className="text-[11px] text-[#A39A7A]">
            Secure access to your StockPilot 360 workspace.
          </p>

          <Link
            href="/"
            className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#8A735D] transition hover:text-[#3C2A21] dark:text-[#A39A7A] dark:hover:text-[#E5E5CB]"
          >
            <ArrowRight className="h-3 w-3 rotate-180" />
            Back to home
          </Link>
        </motion.div>
      </div>
    </main>
  );
}
