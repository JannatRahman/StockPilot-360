"use client";

import React, { useState } from "react";
import { CheckCircle2, Mail, ShieldCheck, User } from "lucide-react";
import { PageHeader } from "@/components/dashboards/super-admin/ui";
import { useFinance } from "../_components/FinanceContext";

export default function FinanceProfilePage() {
  const { profile, updateProfile } = useFinance();

  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [department, setDepartment] = useState(profile.department);
  const [timezone, setTimezone] = useState(profile.timezone);
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const initials = name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("");
    updateProfile({
      name: name.trim(),
      phone: phone.trim(),
      department: department.trim(),
      timezone,
      avatarInitials: initials || "FO",
    });
    setSaved(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile"
        description="Manage your Finance Officer contact details and inspect read-only financial access boundaries."
        badge="Session Demo Profile"
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSave}
          className="sp-card-surface space-y-4 rounded-2xl border border-[#D5CEA3]/75 bg-white p-6 dark:border-[#4A382C] dark:bg-[#241A14] lg:col-span-2"
        >
          <div className="flex items-center gap-3 border-b border-[#D5CEA3]/60 pb-4 dark:border-[#4A382C]">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#3C2A21] text-sm font-bold text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]">
              {profile.avatarInitials}
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                {profile.name}
              </h2>
              <p className="text-xs text-[#6E5D53] dark:text-[#BDB5AA]">
                Finance Officer · {profile.department}
              </p>
            </div>
          </div>

          {saved && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Profile updated in local session state.
            </div>
          )}

          <div className="grid gap-4 text-xs sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">Full Name</label>
              <div className="relative">
                <User className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8A735D]" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pr-3 pl-9 text-[#1A120B] outline-none"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Email (Read-Only)</label>
              <div className="relative">
                <Mail className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8A735D]" />
                <input
                  type="email"
                  value={profile.email}
                  disabled
                  className="w-full rounded-lg border border-[#D5CEA3]/70 bg-[#EFEBD6]/60 py-2 pr-3 pl-9 text-[#6E5D53]"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-[#1A120B]"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-[#1A120B]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold">Timezone</label>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-[#1A120B]"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="rounded-xl bg-[#3C2A21] px-5 py-2 text-xs font-semibold text-[#E5E5CB] hover:bg-[#1A120B]"
            >
              Save Profile
            </button>
          </div>
        </form>

        <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-6 text-xs dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="flex items-center gap-2 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            <ShieldCheck className="h-4 w-4 text-[#3C2A21] dark:text-[#D5CEA3]" />
            Role Scope & Read-Only Boundaries
          </div>
          <ul className="mt-4 space-y-2 text-[#6E5D53] dark:text-[#BDB5AA]">
            <li className="rounded-lg border border-[#D5CEA3]/60 bg-[#FAF8F2] px-3 py-2 dark:border-[#4A382C] dark:bg-[#2B2019]">
              • Read-only inventory valuation (FIFO & WAC)
            </li>
            <li className="rounded-lg border border-[#D5CEA3]/60 bg-[#FAF8F2] px-3 py-2 dark:border-[#4A382C] dark:bg-[#2B2019]">
              • Read-only purchase cost & COGS analysis
            </li>
            <li className="rounded-lg border border-[#D5CEA3]/60 bg-[#FAF8F2] px-3 py-2 dark:border-[#4A382C] dark:bg-[#2B2019]">
              • Read-only supplier invoice & payable monitoring (no live payment execution)
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
