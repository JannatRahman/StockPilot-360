"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  LogOut,
  Mail,
  Monitor,
  Shield,
  User,
} from "lucide-react";
import { signOut } from "@/lib/auth-client";
import { useOwner } from "@/components/dashboards/organization-owner/OwnerContext";
import { PageHeader } from "@/components/dashboards/organization-owner/OwnerUi";

export default function OwnerProfilePage() {
  const router = useRouter();
  const { organization, profile, updateProfile } = useOwner();

  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [timezone, setTimezone] = useState(profile.timezone);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setProfileFeedback({ type: "error", message: "Full name is required." });
      return;
    }

    const initials = name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("");

    updateProfile({
      ...profile,
      name: name.trim(),
      phone: phone.trim(),
      timezone,
      avatarUrl: avatarUrl.trim(),
      avatarInitials: initials || "OW",
    });

    setProfileFeedback({
      type: "success",
      message:
        "Personal profile updated in session state (does not modify organization settings).",
    });
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordFeedback({
        type: "error",
        message: "Please complete all password fields.",
      });
      return;
    }
    if (newPassword.length < 8) {
      setPasswordFeedback({
        type: "error",
        message: "New password must be at least 8 characters.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: "error",
        message: "New password and confirmation do not match.",
      });
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordFeedback({
      type: "success",
      message:
        "Password form validated (connect Better Auth changePassword to persist).",
    });
  };

  const handleLogout = async () => {
    try {
      await signOut();
    } catch {
      // Fall back to login redirect if auth session is not active
    }
    router.push("/login");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile & Account Security"
        description="Manage your personal account details and security preferences."
        actions={
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        }
      />

      {/* Profile Header */}
      <section className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt={profile.name}
              className="h-16 w-16 rounded-full border border-[var(--sp-border)] object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#0B221E] text-lg font-bold text-white">
              {profile.avatarInitials}
            </div>
          )}

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-[var(--foreground)]">
                {profile.name}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0B221E] px-2.5 py-0.5 text-xs font-medium text-white">
                <Shield className="h-3 w-3" />
                Organization Owner
              </span>
            </div>
            <p className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3.5 w-3.5 text-[var(--sp-primary)]" />
                {profile.email}
              </span>
              <span>Workspace: {organization.name}</span>
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Personal Profile */}
        <form
          onSubmit={handleProfileSave}
          className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs"
        >
          <div className="mb-4 flex items-center gap-2 border-b border-[var(--sp-border)] pb-3">
            <User className="h-4 w-4 text-[var(--sp-primary)]" />
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Personal Profile
            </h2>
          </div>

          {profileFeedback ? (
            <div
              className={`mb-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                profileFeedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              {profileFeedback.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              {profileFeedback.message}
            </div>
          ) : null}

          <div className="space-y-4 text-xs">
            <div>
              <label className="mb-1 block font-medium text-[var(--foreground)]">
                Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-[var(--foreground)]">
                Email Address (Verification Required to Change)
              </label>
              <input
                type="email"
                value={profile.email}
                disabled
                className="w-full cursor-not-allowed rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3 py-2 text-sm text-slate-500"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-[var(--foreground)]">
                  Contact Phone
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[var(--foreground)]">
                  Timezone
                </label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
                >
                  <option value="America/Chicago (UTC-6)">
                    America/Chicago (UTC-6)
                  </option>
                  <option value="America/New_York (UTC-5)">
                    America/New_York (UTC-5)
                  </option>
                  <option value="America/Los_Angeles (UTC-8)">
                    America/Los_Angeles (UTC-8)
                  </option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[var(--foreground)]">
                Profile Image URL
              </label>
              <input
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://example.com/avatar.png"
                className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="rounded-lg bg-[#0B221E] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#14533C]"
            >
              Save Profile
            </button>
          </div>
        </form>

        {/* Account Security */}
        <div className="space-y-6">
          <form
            onSubmit={handlePasswordSubmit}
            className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs"
          >
            <div className="mb-4 flex items-center gap-2 border-b border-[var(--sp-border)] pb-3">
              <KeyRound className="h-4 w-4 text-[var(--sp-primary)]" />
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                Change Password
              </h2>
            </div>

            {passwordFeedback ? (
              <div
                className={`mb-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                  passwordFeedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-800"
                }`}
              >
                {passwordFeedback.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                {passwordFeedback.message}
              </div>
            ) : null}

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-medium text-[var(--foreground)]">
                  Current Password
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[var(--foreground)]">
                  New Password
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[var(--foreground)]">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-4 py-2 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--sp-accent-soft)]"
              >
                Update Password
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs">
            <div className="mb-3 flex items-center gap-2">
              <Monitor className="h-4 w-4 text-[var(--sp-primary)]" />
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                Account Security Summary
              </h2>
            </div>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Last Login</dt>
                <dd className="font-mono text-[var(--foreground)]">
                  {profile.lastLoginAt}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Active Sessions</dt>
                <dd className="font-medium text-[var(--foreground)]">
                  {profile.activeSessions} devices
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
