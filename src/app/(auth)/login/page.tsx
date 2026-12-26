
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
} from "lucide-react";

import { authClient, signIn } from "@/lib/auth-client";
import { getDashboardPath } from "@/lib/auth/role-redirect";

export default function SignInPage() {
  const router = useRouter();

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
      // Sign in with email and password
      const result = await signIn.email({
        email: email.trim(),
        password,
      });

      if (result.error) {
        throw new Error(
          result.error.message || "Invalid email or password."
        );
      }

      // Retrieve the authenticated user's session
      const response = await fetch("/api/auth/get-session", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Unable to retrieve your account information.");
      }

      const session = await response.json();

      // Redirect according to the user's role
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

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#E5E5CB] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[#D5CEA3] bg-[#F8F8F0] p-8 shadow-xl sm:p-10">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold tracking-tight text-[#1A120B]">
            Welcome Back
          </h1>

          <p className="mt-2 text-sm text-[#3C2A21]/70">
            Sign in to continue to your StockPilot 360 account.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-semibold text-[#1A120B]"
            >
              Email Address
            </label>

            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[#3C2A21]/50" />

              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#D5CEA3] bg-white py-3 pl-11 pr-4 text-sm text-[#1A120B] outline-none transition placeholder:text-[#3C2A21]/40 focus:border-[#3C2A21] focus:ring-2 focus:ring-[#3C2A21]/10"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-sm font-semibold text-[#1A120B]"
            >
              Password
            </label>

            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[#3C2A21]/50" />

              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-[#D5CEA3] bg-white py-3 pl-11 pr-12 text-sm text-[#1A120B] outline-none transition placeholder:text-[#3C2A21]/40 focus:border-[#3C2A21] focus:ring-2 focus:ring-[#3C2A21]/10"
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#3C2A21]/60 transition hover:text-[#1A120B]"
              >
                {showPassword ? (
                  <EyeOff className="h-5 w-5" />
                ) : (
                  <Eye className="h-5 w-5" />
                )}
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-sm font-medium text-[#3C2A21] transition hover:underline"
            >
              Forgot password?
            </Link>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading || isGoogleLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3C2A21] px-5 py-3.5 text-sm font-semibold text-[#E5E5CB] transition hover:bg-[#1A120B] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Signing in...
              </>
            ) : (
              <>
                Sign In
                <ArrowRight className="h-5 w-5" />
              </>
            )}
          </button>
        </form>

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#D5CEA3]" />
          <span className="text-xs font-medium text-[#3C2A21]/60">
            OR CONTINUE WITH
          </span>
          <div className="h-px flex-1 bg-[#D5CEA3]" />
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={isLoading || isGoogleLoading}
          className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#D5CEA3] bg-white px-5 py-3 text-sm font-semibold text-[#1A120B] transition hover:bg-[#FAF8F2] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isGoogleLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-[#3C2A21]" />
              Connecting to Google...
            </>
          ) : (
            <>
              <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.74 7.18l7.98 6.19c4.65-4.29 6.8-10.61 6.8-17.84Z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.78-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.86.92 7.52 2.56 10.78l7.97-6.19Z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.91-5.61l-7.98-6.19c-2.21 1.48-5.05 2.3-7.93 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
                />
              </svg>
              Continue with Google
            </>
          )}
        </button>

        <p className="mt-8 text-center text-sm text-[#3C2A21]/70">
          Don&apos;t have an account?{" "}
          <Link
            href="/register"
            className="font-semibold text-[#1A120B] hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
