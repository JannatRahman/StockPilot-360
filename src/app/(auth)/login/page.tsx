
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

import { signIn } from "@/lib/auth-client";
import { getDashboardPath } from "@/lib/auth/role-redirect";

export default function SignInPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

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
            disabled={isLoading}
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

        <p className="mt-8 text-center text-sm text-[#3C2A21]/70">
          Don't have an account?{" "}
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
