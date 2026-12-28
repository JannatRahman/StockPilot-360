"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { getMembershipDashboardPath } from "@/lib/auth/role-redirect";

export default function AuthRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    let active = true;

    async function resolveDestination() {
      try {
        const res = await fetch("/api/v1/organizations", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok) {
          if (active) router.replace("/login");
          return;
        }
        const memberships = await res.json();
        const dashboard = getMembershipDashboardPath(memberships?.items ?? []);
        if (active) router.replace(dashboard ?? "/onboarding");
      } catch {
        if (active) router.replace("/login");
      }
    }

    resolveDestination();
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#E5E5CB] px-4">
      <div className="flex items-center gap-3 rounded-2xl border border-[#D5CEA3] bg-[#FAF8F2] px-6 py-4 text-sm font-medium text-[#1A120B] shadow-sm">
        <Loader2 className="h-4 w-4 animate-spin text-[#3C2A21]" />
        Completing sign-in and checking organization membership...
      </div>
    </div>
  );
}
