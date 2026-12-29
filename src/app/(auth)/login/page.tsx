"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  User,
  ArrowRight,
  Loader2,
  Boxes,
  Package,
  Layers3,
  ShieldCheck,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { authClient, signIn, signUp } from "@/lib/auth-client";
import { getDashboardPath } from "@/lib/auth/role-redirect";

type AuthMode = "signin" | "register";

const WAVE_ENTER_PATH =
  "M 1000 0 L 1000 600 L 1000 600 C 980 420, 980 180, 1000 0 Z";
const WAVE_COVER_PATH =
  "M 0 0 L 1000 0 L 1000 600 L 0 600 C 140 420, 140 180, 0 0 Z";
const WAVE_EXIT_LEFT_PATH =
  "M 0 0 L 0 600 L 0 600 C 20 420, 20 180, 0 0 Z";

const WAVE_ENTER_REVERSE_PATH =
  "M 0 0 L 0 600 L 0 600 C 20 420, 20 180, 0 0 Z";
const WAVE_EXIT_RIGHT_PATH =
  "M 1000 0 L 1000 600 L 1000 600 C 980 420, 980 180, 1000 0 Z";

function GlossyOrb({
  className,
  animateProps,
  transition,
}: {
  className?: string;
  animateProps?: { x?: number[]; y?: number[]; scale?: number[] };
  transition?: object;
}) {
  return (
    <motion.div
      animate={animateProps}
      transition={transition}
      className={`pointer-events-none rounded-full ${className ?? ""}`}
      style={{
        background:
          "radial-gradient(circle at 30% 25%, rgba(250,250,246,0.75) 0%, rgba(213,206,163,0.65) 36%, rgba(138,115,93,0.85) 72%, rgba(60,42,33,0.95) 100%)",
        boxShadow:
          "inset -14px -18px 28px rgba(23,21,18,0.45), inset 8px 8px 18px rgba(250,250,246,0.45), 0 18px 36px rgba(60,42,33,0.25)",
      }}
    />
  );
}

export default function SignInPage() {
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [wipeDirection, setWipeDirection] = useState<"to-register" | "to-signin">(
    "to-register"
  );
  const [isWiping, setIsWiping] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState("");

  const switchMode = (nextMode: AuthMode) => {
    if (nextMode === mode || isWiping) return;
    setError("");

    if (shouldReduceMotion) {
      setMode(nextMode);
      return;
    }

    setWipeDirection(nextMode === "register" ? "to-register" : "to-signin");
    setIsWiping(true);

    window.setTimeout(() => {
      setMode(nextMode);
    }, 340);

    window.setTimeout(() => {
      setIsWiping(false);
    }, 820);
  };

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
      if (mode === "register") {
        const result = await signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
        });

        if (result.error) {
          throw new Error(result.error.message || "Unable to create account.");
        }
      } else {
        const result = await signIn.email({
          email: email.trim(),
          password,
        });

        if (result.error) {
          throw new Error(result.error.message || "Invalid email or password.");
        }
      }

      const response = await fetch("/api/auth/get-session", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Unable to retrieve your account information.");
      }

      const session = await response.json();
      const dashboardPath = getDashboardPath(session?.user?.role);

      router.replace(dashboardPath);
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

  const isRegister = mode === "register";

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F7F6F0] px-4 py-12 text-[#1A1A18] selection:bg-[#D5CEA3] selection:text-[#3C2A21] dark:bg-[#171512] dark:text-[#FAFAF6]">
      {/* Ambient background (exact original palette) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[500px] w-[500px] rounded-full bg-[#D5CEA3]/30 blur-[110px] dark:bg-[#8A735D]/15" />
        <div className="absolute -bottom-48 -right-40 h-[550px] w-[550px] rounded-full bg-[#8A735D]/15 blur-[120px] dark:bg-[#D5CEA3]/10" />
        <div className="absolute left-1/2 top-1/2 h-[700px] w-[700px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#D5CEA3]/30 dark:border-[#D5CEA3]/10" />
        <div className="absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#8A735D]/15 dark:border-[#D5CEA3]/10" />
      </div>

      {/* Floating inventory objects */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <motion.div
          animate={
            shouldReduceMotion
              ? undefined
              : { y: [0, -22, 0], rotate: [-8, -3, -8] }
          }
          transition={floatingTransition(6)}
          className="absolute left-[6%] top-[17%] hidden opacity-50 sm:block"
        >
          <div className="flex h-24 w-24 items-center justify-center rounded-2xl border border-[#D5CEA3]/60 bg-gradient-to-br from-[#E5E5CB]/80 to-[#D5CEA3]/30 shadow-[15px_20px_45px_rgba(60,42,33,0.12)] backdrop-blur-sm dark:border-[#8A735D]/30 dark:from-[#3C2A21]/70 dark:to-[#1A1A18]/50">
            <Boxes className="h-11 w-11 text-[#8A735D] dark:text-[#D5CEA3]" strokeWidth={1.2} />
          </div>
        </motion.div>

        <motion.div
          animate={
            shouldReduceMotion
              ? undefined
              : { y: [0, 20, 0], rotate: [10, 3, 10] }
          }
          transition={floatingTransition(7, 0.5)}
          className="absolute right-[7%] top-[23%] hidden opacity-45 sm:block"
        >
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-[#D5CEA3]/60 bg-gradient-to-br from-white/80 to-[#E5E5CB]/50 shadow-[12px_18px_40px_rgba(60,42,33,0.12)] backdrop-blur-sm dark:border-[#8A735D]/30 dark:from-[#3C2A21]/70 dark:to-[#1A1A18]/50">
            <Package className="h-9 w-9 text-[#8A735D] dark:text-[#D5CEA3]" strokeWidth={1.2} />
          </div>
        </motion.div>

        <motion.div
          animate={
            shouldReduceMotion
              ? undefined
              : { y: [0, -18, 0], rotate: [5, 12, 5] }
          }
          transition={floatingTransition(8, 1)}
          className="absolute bottom-[17%] left-[12%] hidden opacity-40 md:block"
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-[#D5CEA3]/50 bg-white/50 shadow-xl backdrop-blur-md dark:bg-[#3C2A21]/40">
            <Layers3 className="h-8 w-8 text-[#8A735D] dark:text-[#D5CEA3]" strokeWidth={1.2} />
          </div>
        </motion.div>

        <motion.div
          animate={
            shouldReduceMotion
              ? undefined
              : { y: [0, 15, 0], rotate: [0, -8, 0] }
          }
          transition={floatingTransition(7, 1.5)}
          className="absolute bottom-[20%] right-[12%] hidden opacity-35 md:block"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-[#D5CEA3]/50 bg-white/50 shadow-xl backdrop-blur-md dark:bg-[#3C2A21]/40">
            <ShieldCheck className="h-7 w-7 text-[#8A735D] dark:text-[#D5CEA3]" strokeWidth={1.3} />
          </div>
        </motion.div>
      </div>

      {/* Split Card with Curved Liquid SVG Wipe */}
      <div className="relative z-10 w-full max-w-[980px]">
        <div className="relative grid min-h-[600px] overflow-hidden rounded-[28px] border border-[#D5CEA3]/55 bg-[#FAFAF6]/95 shadow-[0_28px_90px_rgba(60,42,33,0.14)] backdrop-blur-xl lg:grid-cols-12 dark:border-[#746B62]/35 dark:bg-[#211D19]/95 dark:shadow-black/40">
          {/* Curved Liquid Wave Curtain (video-style sweep in #3C2A21 / #8A735D / #D5CEA3) */}
          <AnimatePresence>
            {isWiping && !shouldReduceMotion && (
              <motion.svg
                key={`wave-${wipeDirection}`}
                viewBox="0 0 1000 600"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 z-30 h-full w-full"
                initial={{ opacity: 1 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.18 } }}
              >
                <defs>
                  <linearGradient id="stockpilotLiquidWave" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#3C2A21" />
                    <stop offset="55%" stopColor="#8A735D" />
                    <stop offset="100%" stopColor="#D5CEA3" />
                  </linearGradient>
                </defs>
                <motion.path
                  fill="url(#stockpilotLiquidWave)"
                  initial={{
                    d:
                      wipeDirection === "to-register"
                        ? WAVE_ENTER_PATH
                        : WAVE_ENTER_REVERSE_PATH,
                  }}
                  animate={{
                    d:
                      wipeDirection === "to-register"
                        ? [WAVE_ENTER_PATH, WAVE_COVER_PATH, WAVE_EXIT_LEFT_PATH]
                        : [WAVE_ENTER_REVERSE_PATH, WAVE_COVER_PATH, WAVE_EXIT_RIGHT_PATH],
                  }}
                  transition={{
                    duration: 0.82,
                    times: [0, 0.45, 1],
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              </motion.svg>
            )}
          </AnimatePresence>

          {/* Brand Panel */}
          <motion.section
            layout={!shouldReduceMotion}
            transition={{ type: "spring", stiffness: 210, damping: 28 }}
            className={`relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#3C2A21] via-[#4A352A] to-[#261A14] p-8 text-[#FAFAF6] lg:col-span-5 sm:p-10 ${
              isRegister ? "lg:order-2" : "lg:order-1"
            }`}
          >
            {/* Floating glossy orbs (video-style depth in theme colors) */}
            <GlossyOrb
              className="-bottom-14 -right-14 h-48 w-48 opacity-85"
              animateProps={
                shouldReduceMotion
                  ? undefined
                  : { x: [0, -14, 0], y: [0, -16, 0], scale: [1, 1.05, 1] }
              }
              transition={floatingTransition(6.5)}
            />
            <GlossyOrb
              className="right-10 top-14 h-14 w-14 opacity-70"
              animateProps={
                shouldReduceMotion
                  ? undefined
                  : { x: [0, 10, 0], y: [0, -12, 0] }
              }
              transition={floatingTransition(5, 0.8)}
            />

            <div className="relative z-10">
              <Link href="/" className="inline-flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E5E5CB] text-[#3C2A21] shadow-lg">
                  <Boxes size={22} strokeWidth={1.8} />
                </span>
                <span className="text-xl font-bold tracking-tight">
                  StockPilot <span className="text-[#D5CEA3]">360</span>
                </span>
              </Link>

              <motion.div
                key={mode}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45 }}
                className="mt-12"
              >
                <span className="inline-flex rounded-full border border-[#D5CEA3]/30 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#E5E5CB]">
                  {isRegister ? "New Workspace" : "Welcome Back"}
                </span>

                <h2 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl">
                  {isRegister ? "HELLO, FRIEND" : "WELCOME BACK"}
                </h2>

                <p className="mt-3 text-sm leading-relaxed text-[#E5E5CB]/80">
                  {isRegister
                    ? "Start tracking multi-warehouse stock, orders, and real-time analytics in one place."
                    : "Your team's stock, warehouses, and procurement signals—unified in one workspace."}
                </p>
              </motion.div>
            </div>

            <div className="relative z-10 mt-10 flex items-center justify-between border-t border-white/15 pt-5 text-xs text-[#D5CEA3]">
              <span>
                {isRegister ? "Already have an account?" : "New to StockPilot 360?"}
              </span>
              <button
                type="button"
                onClick={() => switchMode(isRegister ? "signin" : "register")}
                className="font-semibold text-white underline-offset-4 hover:underline"
              >
                {isRegister ? "Sign in" : "Create account"}
              </button>
            </div>
          </motion.section>

          {/* Form Panel */}
          <motion.section
            layout={!shouldReduceMotion}
            transition={{ type: "spring", stiffness: 210, damping: 28 }}
            className={`relative flex flex-col justify-center p-6 lg:col-span-7 sm:p-10 ${
              isRegister ? "lg:order-1" : "lg:order-2"
            }`}
          >
            <div className="mx-auto w-full max-w-[420px]">
              <div className="mb-7">
                <div className="mb-3 inline-flex items-center rounded-full border border-[#D5CEA3]/70 bg-[#E5E5CB]/50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#746B62] dark:border-[#8A735D]/40 dark:bg-[#3C2A21]/40 dark:text-[#D5CEA3]">
                  {isRegister ? "Get started" : "Welcome back"}
                </div>

                <h1 className="text-[27px] font-bold tracking-tight text-[#3C2A21] dark:text-[#FAFAF6]">
                  {isRegister ? "Create account" : "Sign in to your account"}
                </h1>
                <p className="mt-1.5 text-sm text-[#746B62] dark:text-[#A39A7A]">
                  {isRegister
                    ? "Set up your inventory intelligence workspace."
                    : "Continue managing your inventory and business operations."}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {isRegister && (
                  <div>
                    <label
                      htmlFor="name"
                      className="mb-1.5 block text-[13px] font-semibold text-[#3C2A21] dark:text-[#E5E5CB]"
                    >
                      Full name
                    </label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-[#A39A7A]" />
                      <input
                        id="name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Khaled Mahmud"
                        disabled={isLoading || isGoogleLoading}
                        className="w-full rounded-xl border border-[#D5CEA3]/70 bg-white/75 py-3 pl-11 pr-4 text-sm text-[#3C2A21] outline-none transition focus:border-[#8A735D] focus:ring-4 focus:ring-[#D5CEA3]/25 dark:border-[#746B62]/50 dark:bg-[#171512]/70 dark:text-[#FAFAF6]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="email"
                    className="mb-1.5 block text-[13px] font-semibold text-[#3C2A21] dark:text-[#E5E5CB]"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-[#A39A7A]" />
                    <input
                      id="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      disabled={isLoading || isGoogleLoading}
                      className="w-full rounded-xl border border-[#D5CEA3]/70 bg-white/75 py-3 pl-11 pr-4 text-sm text-[#3C2A21] outline-none transition focus:border-[#8A735D] focus:ring-4 focus:ring-[#D5CEA3]/25 dark:border-[#746B62]/50 dark:bg-[#171512]/70 dark:text-[#FAFAF6]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="password"
                    className="mb-1.5 block text-[13px] font-semibold text-[#3C2A21] dark:text-[#E5E5CB]"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-[#A39A7A]" />
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={isRegister ? "new-password" : "current-password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      disabled={isLoading || isGoogleLoading}
                      className="w-full rounded-xl border border-[#D5CEA3]/70 bg-white/75 py-3 pl-11 pr-12 text-sm text-[#3C2A21] outline-none transition focus:border-[#8A735D] focus:ring-4 focus:ring-[#D5CEA3]/25 dark:border-[#746B62]/50 dark:bg-[#171512]/70 dark:text-[#FAFAF6]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#A39A7A] hover:text-[#3C2A21] dark:hover:text-[#E5E5CB]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-[17px] w-[17px]" />
                      ) : (
                        <Eye className="h-[17px] w-[17px]" />
                      )}
                    </button>
                  </div>
                </div>

                {!isRegister && (
                  <div className="flex justify-end">
                    <Link
                      href="/forgot-password"
                      className="text-xs font-semibold text-[#8A735D] hover:underline dark:text-[#D5CEA3]"
                    >
                      Forgot password?
                    </Link>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoading || isGoogleLoading}
                  className="group flex w-full items-center justify-center gap-2 rounded-xl bg-[#3C2A21] px-5 py-3.5 text-sm font-semibold text-[#FAFAF6] shadow-lg transition hover:-translate-y-0.5 hover:bg-[#5A4031] disabled:opacity-60 dark:bg-[#D5CEA3] dark:text-[#3C2A21] dark:hover:bg-[#E5E5CB]"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      {isRegister ? "Creating account..." : "Signing in..."}
                    </>
                  ) : (
                    <>
                      {isRegister ? "Create account" : "Sign in"}
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </>
                  )}
                </button>
              </form>

              <div className="my-6 flex items-center gap-3">
                <div className="h-px flex-1 bg-[#D5CEA3]/70 dark:bg-[#746B62]/40" />
                <span className="text-[10px] font-semibold tracking-[0.15em] text-[#A39A7A]">
                  OR CONTINUE WITH
                </span>
                <div className="h-px flex-1 bg-[#D5CEA3]/70 dark:bg-[#746B62]/40" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isLoading || isGoogleLoading}
                className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#D5CEA3]/70 bg-white/60 px-5 py-3 text-sm font-semibold text-[#3C2A21] transition hover:bg-[#E5E5CB]/35 disabled:opacity-60 dark:border-[#746B62]/50 dark:bg-[#171512]/50 dark:text-[#E5E5CB]"
              >
                {isGoogleLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-[#8A735D]" />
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

              <p className="mt-6 text-center text-sm text-[#746B62] dark:text-[#A39A7A]">
                {isRegister ? "Already have an account?" : "Don't have an account?"}{" "}
                <button
                  type="button"
                  onClick={() => switchMode(isRegister ? "signin" : "register")}
                  className="font-bold text-[#8A735D] hover:underline dark:text-[#D5CEA3]"
                >
                  {isRegister ? "Sign in" : "Create an account"}
                </button>
              </p>

              <div className="mt-5 text-center">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8A735D] hover:text-[#3C2A21] dark:text-[#A39A7A] dark:hover:text-[#E5E5CB]"
                >
                  <ArrowRight className="h-3 w-3 rotate-180" />
                  Back to home
                </Link>
              </div>
            </div>
          </motion.section>
        </div>
      </div>
    </main>
  );
}
