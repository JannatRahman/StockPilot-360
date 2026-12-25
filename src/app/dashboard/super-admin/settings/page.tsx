"use client";

import React, { useState } from "react";
import {
  Bell,
  CheckCircle2,
  CreditCard,
  Globe,
  Shield,
  AlertCircle,
} from "lucide-react";
import { useSuperAdmin } from "@/components/dashboards/super-admin/SuperAdminContext";
import { PageHeader } from "@/components/dashboards/super-admin/ui";
import type { PlatformSettingsState } from "@/types/super-admin";

export default function PlatformSettingsPage() {
  const { settings, updateSettings } = useSuperAdmin();
  const [form, setForm] = useState<PlatformSettingsState>(settings);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.general.platformName.trim() || !form.general.contactEmail.includes("@")) {
      setFeedback({
        type: "error",
        message: "Please provide a valid platform name and contact email.",
      });
      return;
    }
    if (form.subscriptionDefaults.defaultTrialDays < 0 || form.security.minPasswordLength < 6) {
      setFeedback({
        type: "error",
        message: "Trial days must be 0+ and minimum password length must be at least 6.",
      });
      return;
    }

    updateSettings(form);
    setFeedback({
      type: "success",
      message: "Platform settings saved to session state.",
    });
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <PageHeader
        title="Platform Settings"
        description="Configure global StockPilot 360 defaults, notifications, and security policies."
        actions={
          <button
            type="submit"
            className="rounded-lg bg-[#112D4E] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3F72AF]"
          >
            Save Changes
          </button>
        }
      />

      {feedback ? (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          {feedback.message}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. General Settings */}
        <section className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2 border-b border-[#DBE2EF] pb-3">
            <Globe className="h-4 w-4 text-[#3F72AF]" />
            <h2 className="text-sm font-semibold text-[#112D4E]">
              General Settings
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-4 rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] p-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#112D4E] text-sm font-bold text-white">
                SP
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[#112D4E]">Platform Logo Preview</p>
                <p className="text-[11px] text-slate-500">
                  Displayed across Super Admin headers and tenant emails
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#112D4E]">
                Platform Name
              </label>
              <input
                type="text"
                value={form.general.platformName}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    general: { ...prev.general, platformName: e.target.value },
                  }))
                }
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#112D4E]">
                Platform Description
              </label>
              <textarea
                rows={2}
                value={form.general.platformDescription}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    general: {
                      ...prev.general,
                      platformDescription: e.target.value,
                    },
                  }))
                }
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-[#112D4E]">
                  Contact Email
                </label>
                <input
                  type="email"
                  value={form.general.contactEmail}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      general: { ...prev.general, contactEmail: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#112D4E]">
                  Platform Website
                </label>
                <input
                  type="url"
                  value={form.general.website}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      general: { ...prev.general, website: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 2. Subscription Defaults */}
        <section className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2 border-b border-[#DBE2EF] pb-3">
            <CreditCard className="h-4 w-4 text-[#3F72AF]" />
            <h2 className="text-sm font-semibold text-[#112D4E]">
              Subscription Defaults
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-[#112D4E]">
                  Default Trial Duration (Days)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.subscriptionDefaults.defaultTrialDays}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      subscriptionDefaults: {
                        ...prev.subscriptionDefaults,
                        defaultTrialDays: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#112D4E]">
                  Payment Grace Period (Days)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.subscriptionDefaults.gracePeriodDays}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      subscriptionDefaults: {
                        ...prev.subscriptionDefaults,
                        gracePeriodDays: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
                />
              </div>
            </div>

            <label className="flex items-center justify-between rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3.5 py-3">
              <div>
                <p className="font-medium text-[#112D4E]">Auto-Renew Default</p>
                <p className="text-[11px] text-slate-500">
                  Enable automatic renewal for newly created subscriptions
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.subscriptionDefaults.autoRenewDefault}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    subscriptionDefaults: {
                      ...prev.subscriptionDefaults,
                      autoRenewDefault: e.target.checked,
                    },
                  }))
                }
                className="h-4 w-4 rounded border-slate-300 text-[#112D4E]"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3.5 py-3">
              <div>
                <p className="font-medium text-[#112D4E]">
                  Allow Self-Serve Downgrades
                </p>
                <p className="text-[11px] text-slate-500">
                  Permit organization owners to downgrade tiers at renewal
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.subscriptionDefaults.allowSelfServeDowngrade}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    subscriptionDefaults: {
                      ...prev.subscriptionDefaults,
                      allowSelfServeDowngrade: e.target.checked,
                    },
                  }))
                }
                className="h-4 w-4 rounded border-slate-300 text-[#112D4E]"
              />
            </label>
          </div>
        </section>

        {/* 3. Notification Settings */}
        <section className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2 border-b border-[#DBE2EF] pb-3">
            <Bell className="h-4 w-4 text-[#3F72AF]" />
            <h2 className="text-sm font-semibold text-[#112D4E]">
              Notification Settings
            </h2>
          </div>

          <div className="space-y-3 text-xs">
            {(
              [
                {
                  key: "emailAlerts",
                  label: "Platform Email Alerts",
                  desc: "Receive critical operational notices via email",
                },
                {
                  key: "newOrgAlert",
                  label: "New Organization Registrations",
                  desc: "Alert when a new tenant workspace is created",
                },
                {
                  key: "suspensionAlert",
                  label: "Organization Suspensions",
                  desc: "Notify when an organization is suspended or reactivated",
                },
                {
                  key: "paymentFailureAlert",
                  label: "Subscription Expiration Alerts",
                  desc: "Alert when a tenant invoice fails or expires",
                },
                {
                  key: "weeklyDigest",
                  label: "Weekly Executive Digest",
                  desc: "Summary of platform MRR, growth, and usage every Monday",
                },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3.5 py-2.5"
              >
                <div>
                  <p className="font-medium text-[#112D4E]">{item.label}</p>
                  <p className="text-[11px] text-slate-500">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={form.notifications[item.key]}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      notifications: {
                        ...prev.notifications,
                        [item.key]: e.target.checked,
                      },
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-[#112D4E]"
                />
              </label>
            ))}
          </div>
        </section>

        {/* 4. Security Settings */}
        <section className="rounded-xl border border-[#DBE2EF] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2 border-b border-[#DBE2EF] pb-3">
            <Shield className="h-4 w-4 text-[#3F72AF]" />
            <h2 className="text-sm font-semibold text-[#112D4E]">
              Security Settings
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-[#112D4E]">
                  Session Timeout (Minutes)
                </label>
                <input
                  type="number"
                  min={15}
                  value={form.security.sessionTimeoutMinutes}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      security: {
                        ...prev.security,
                        sessionTimeoutMinutes: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#112D4E]">
                  Minimum Password Length
                </label>
                <input
                  type="number"
                  min={6}
                  value={form.security.minPasswordLength}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      security: {
                        ...prev.security,
                        minPasswordLength: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
                />
              </div>
            </div>

            <label className="flex items-center justify-between rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3.5 py-2.5">
              <span className="font-medium text-[#112D4E]">
                Require Uppercase Characters
              </span>
              <input
                type="checkbox"
                checked={form.security.requireUppercase}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    security: {
                      ...prev.security,
                      requireUppercase: e.target.checked,
                    },
                  }))
                }
                className="h-4 w-4 rounded border-slate-300 text-[#112D4E]"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3.5 py-2.5">
              <span className="font-medium text-[#112D4E]">
                Require Special Characters
              </span>
              <input
                type="checkbox"
                checked={form.security.requireSpecialChar}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    security: {
                      ...prev.security,
                      requireSpecialChar: e.target.checked,
                    },
                  }))
                }
                className="h-4 w-4 rounded border-slate-300 text-[#112D4E]"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3.5 py-2.5">
              <span className="font-medium text-[#112D4E]">
                Security Incident Email Alerts
              </span>
              <input
                type="checkbox"
                checked={form.security.securityEmailAlerts}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    security: {
                      ...prev.security,
                      securityEmailAlerts: e.target.checked,
                    },
                  }))
                }
                className="h-4 w-4 rounded border-slate-300 text-[#112D4E]"
              />
            </label>
          </div>
        </section>
      </div>
    </form>
  );
}
