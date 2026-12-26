"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  KeyRound,
  Mail,
  ShieldCheck,
  User,
} from "lucide-react";
import { useSuperAdmin } from "@/components/dashboards/super-admin/SuperAdminContext";
import { PageHeader, formatDate } from "@/components/dashboards/super-admin/ui";

export default function SuperAdminProfilePage() {
  const { profile, updateProfile } = useSuperAdmin();

  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [timezone, setTimezone] = useState(profile.timezone);
  const [department, setDepartment] = useState(profile.department);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState(profile.avatarPreviewUrl);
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

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setProfileFeedback({
        type: "error",
        message: "Full name is required.",
      });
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
      department: department.trim(),
      avatarPreviewUrl: avatarPreviewUrl.trim(),
      avatarInitials: initials || "SA",
    });

    setProfileFeedback({
      type: "success",
      message: "Super Admin profile updated in session state.",
    });
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordFeedback({
        type: "error",
        message: "Please fill out all password fields.",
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
      message: "Password form validated (mock preview only; auth is unchanged).",
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Super Admin Profile"
        description="Manage your personal administrator details and security preferences."
      />

      {/* Profile Overview Card */}
      <section className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          {avatarPreviewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarPreviewUrl}
              alt={profile.name}
              className="h-16 w-16 rounded-full border border-[#D5CEA3] object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#1A120B] text-lg font-bold text-white">
              {profile.avatarInitials}
            </div>
          )}

          <div className="flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-[#1A120B]">
                {profile.name}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#1A120B] px-2.5 py-0.5 text-xs font-medium text-white">
                <ShieldCheck className="h-3 w-3" />
                {profile.role}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3.5 w-3.5 text-[#3C2A21]" />
                {profile.email}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-[#3C2A21]" />
                Joined {formatDate(profile.createdAt)}
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Profile Editing Form */}
        <form
          onSubmit={handleProfileSubmit}
          className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs"
        >
          <div className="mb-4 flex items-center gap-2 border-b border-[#D5CEA3] pb-3">
            <User className="h-4 w-4 text-[#3C2A21]" />
            <h2 className="text-sm font-semibold text-[#1A120B]">
              Personal Information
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
              <label className="mb-1 block font-medium text-[#1A120B]">
                Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Email Address
              </label>
              <input
                type="email"
                value={profile.email}
                disabled
                className="w-full cursor-not-allowed rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-sm text-slate-500"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Department
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Timezone
              </label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              >
                <option value="America/Los_Angeles (UTC-8)">
                  America/Los_Angeles (UTC-8)
                </option>
                <option value="America/New_York (UTC-5)">
                  America/New_York (UTC-5)
                </option>
                <option value="Europe/London (UTC+0)">
                  Europe/London (UTC+0)
                </option>
                <option value="Asia/Singapore (UTC+8)">
                  Asia/Singapore (UTC+8)
                </option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Profile Image URL (Preview)
              </label>
              <input
                type="url"
                value={avatarPreviewUrl}
                onChange={(e) => setAvatarPreviewUrl(e.target.value)}
                placeholder="https://example.com/avatar.png"
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3C2A21]"
              >
                Save Profile
              </button>
            </div>
          </div>
        </form>

        {/* Security Section */}
        <form
          onSubmit={handlePasswordSubmit}
          className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs"
        >
          <div className="mb-4 flex items-center gap-2 border-b border-[#D5CEA3] pb-3">
            <KeyRound className="h-4 w-4 text-[#3C2A21]" />
            <h2 className="text-sm font-semibold text-[#1A120B]">
              Security & Password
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

          <div className="space-y-4 text-xs">
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Current Password
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                New Password
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Confirm New Password
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-4 py-2 text-xs font-medium text-[#1A120B] transition-colors hover:bg-[#D5CEA3]/50"
              >
                Update Password
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
