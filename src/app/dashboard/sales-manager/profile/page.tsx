"use client";

import React, { useState } from "react";
import { CheckCircle2, Mail, ShieldCheck, User } from "lucide-react";
import { useSales } from "@/components/dashboards/sales-manager/SalesContext";
import { PageHeader } from "@/components/dashboards/super-admin/ui";

export default function SalesProfilePage() {
  const { profile, permissions, updateProfile } = useSales();

  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [territory, setTerritory] = useState(profile.territory);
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
      territory: territory.trim(),
      timezone,
      avatarInitials: initials || "SM",
    });
    setSaved(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile"
        description="Manage your Sales Manager contact details and inspect active workspace permissions."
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
                Sales Manager · {profile.territory}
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
              <label className="mb-1 block font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                Full Name
              </label>
              <div className="relative">
                <User className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8A735D]" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pr-3 pl-9 text-[#1A120B] outline-none focus:border-[#3C2A21] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                Email (Read-Only)
              </label>
              <div className="relative">
                <Mail className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8A735D]" />
                <input
                  type="email"
                  value={profile.email}
                  disabled
                  className="w-full rounded-lg border border-[#D5CEA3]/70 bg-[#EFEBD6]/60 py-2 pr-3 pl-9 text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#33261E] dark:text-[#BDB5AA]"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                Phone
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-[#1A120B] outline-none focus:border-[#3C2A21] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                Sales Territory
              </label>
              <input
                type="text"
                value={territory}
                onChange={(e) => setTerritory(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-[#1A120B] outline-none focus:border-[#3C2A21] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                Timezone
              </label>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-[#1A120B] outline-none focus:border-[#3C2A21] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="rounded-xl bg-[#3C2A21] px-5 py-2 text-xs font-semibold text-[#E5E5CB] hover:bg-[#1A120B] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
            >
              Save Profile
            </button>
          </div>
        </form>

        <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-white p-6 text-xs dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="flex items-center gap-2 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            <ShieldCheck className="h-4 w-4 text-[#3C2A21] dark:text-[#D5CEA3]" />
            Mock Role Permissions
          </div>
          <p className="mt-1 text-[#6E5D53] dark:text-[#BDB5AA]">
            Configured workspace flags for this frontend prototype:
          </p>
          <ul className="mt-4 space-y-2">
            {[
              { label: "Price Overrides", enabled: permissions.canOverridePrices },
              { label: "Apply Discounts", enabled: permissions.canApplyDiscounts },
              { label: "Reserve Stock", enabled: permissions.canReserveStock },
              { label: "Release Reservations", enabled: permissions.canReleaseReservations },
              { label: "Cancel Eligible Orders", enabled: permissions.canCancelOrders },
              { label: "Create Sales Returns", enabled: permissions.canCreateReturns },
            ].map((item) => (
              <li
                key={item.label}
                className="flex items-center justify-between rounded-lg border border-[#D5CEA3]/60 bg-[#FAF8F2] px-3 py-2 dark:border-[#4A382C] dark:bg-[#2B2019]"
              >
                <span className="font-medium text-[#1A120B] dark:text-[#F8F5ED]">
                  {item.label}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    item.enabled
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-stone-200 text-stone-600"
                  }`}
                >
                  {item.enabled ? "Enabled" : "Restricted"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
