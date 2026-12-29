"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Globe,
  Palette,
  Receipt,
} from "lucide-react";
import { useOwner } from "@/components/dashboards/organization-owner/OwnerContext";
import {
  ConfirmDialog,
  PageHeader,
} from "@/components/dashboards/organization-owner/OwnerUi";
import type { OwnerOrganizationSettings } from "@/types/owner";

export default function OwnerOrganizationSettingsPage() {
  const { organization, updateOrganization } = useOwner();
  const [form, setForm] = useState<OwnerOrganizationSettings>(organization);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const validate = (): boolean => {
    if (!form.name.trim()) {
      setFeedback({ type: "error", message: "Organization name is required." });
      return false;
    }
    if (!form.contactEmail.includes("@")) {
      setFeedback({ type: "error", message: "Enter a valid contact email." });
      return false;
    }
    if (form.taxEnabled && (Number.isNaN(form.taxRatePercent) || form.taxRatePercent < 0)) {
      setFeedback({ type: "error", message: "Tax rate must be 0% or higher." });
      return false;
    }
    return true;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setConfirmSaveOpen(true);
  };

  const applySave = () => {
    const initials = form.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("");
    const next: OwnerOrganizationSettings = {
      ...form,
      logoInitials: initials || "OR",
    };
    updateOrganization(next);
    setForm(next);
    setFeedback({
      type: "success",
      message:
        "Organization profile updated in session state (backend PATCH endpoint pending).",
    });
  };

  const handleReset = () => {
    setForm(organization);
    setFeedback(null);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <PageHeader
        title="Organization Profile & Settings"
        description="Manage your organization's business identity, regional defaults, tax configuration, and branding."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="rounded-lg border border-[var(--sp-border)] bg-white px-4 py-2 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--sp-surface-muted)]"
            >
              Reset
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0B221E] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#14533C]"
            >
              Save Changes
            </button>
          </div>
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
        {/* A. Organization Information */}
        <section className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2 border-b border-[var(--sp-border)] pb-3">
            <Building2 className="h-4 w-4 text-[var(--sp-primary)]" />
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Organization Information
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="mb-1 block font-medium text-[var(--foreground)]">
                Organization Name
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-[var(--foreground)]">
                Business Description
              </label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-[var(--foreground)]">
                  Contact Email
                </label>
                <input
                  type="email"
                  value={form.contactEmail}
                  onChange={(e) =>
                    setForm({ ...form, contactEmail: e.target.value })
                  }
                  className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[var(--foreground)]">
                  Contact Phone
                </label>
                <input
                  type="text"
                  value={form.contactPhone}
                  onChange={(e) =>
                    setForm({ ...form, contactPhone: e.target.value })
                  }
                  className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[var(--foreground)]">
                Business Address
              </label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* B. Regional Preferences */}
        <section className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2 border-b border-[var(--sp-border)] pb-3">
            <Globe className="h-4 w-4 text-[var(--sp-primary)]" />
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Regional Preferences
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-[var(--foreground)]">
                Currency
              </label>
              <select
                value={form.currency}
                onChange={(e) =>
                  setForm({
                    ...form,
                    currency: e.target.value as OwnerOrganizationSettings["currency"],
                  })
                }
                className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
              >
                <option value="USD">USD ($)</option>
                <option value="CAD">CAD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[var(--foreground)]">
                Timezone
              </label>
              <select
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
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
                <option value="Europe/London (UTC+0)">
                  Europe/London (UTC+0)
                </option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[var(--foreground)]">
                Date Format
              </label>
              <select
                value={form.dateFormat}
                onChange={(e) =>
                  setForm({
                    ...form,
                    dateFormat: e.target.value as OwnerOrganizationSettings["dateFormat"],
                  })
                }
                className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
              >
                <option value="MMM D, YYYY">Dec 25, 2026</option>
                <option value="YYYY-MM-DD">2026-12-25</option>
                <option value="DD/MM/YYYY">25/12/2026</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[var(--foreground)]">
                Measurement Units
              </label>
              <select
                value={form.measurementUnit}
                onChange={(e) =>
                  setForm({
                    ...form,
                    measurementUnit:
                      e.target.value as OwnerOrganizationSettings["measurementUnit"],
                  })
                }
                className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
              >
                <option value="Units / lb">Units / lb</option>
                <option value="Units / kg">Units / kg</option>
              </select>
            </div>
          </div>
        </section>

        {/* C. Tax Configuration */}
        <section className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2 border-b border-[var(--sp-border)] pb-3">
            <Receipt className="h-4 w-4 text-[var(--sp-primary)]" />
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Tax Configuration
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <label className="flex items-center justify-between rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] px-3.5 py-2.5">
              <div>
                <p className="font-medium text-[var(--foreground)]">
                  Enable Organization Tax Calculation
                </p>
                <p className="text-[11px] text-slate-500">
                  Apply default tax rate on sales invoices and orders
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.taxEnabled}
                onChange={(e) =>
                  setForm({ ...form, taxEnabled: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-[var(--foreground)]"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-[var(--foreground)]">
                  Tax Label
                </label>
                <input
                  type="text"
                  value={form.taxLabel}
                  disabled={!form.taxEnabled}
                  onChange={(e) =>
                    setForm({ ...form, taxLabel: e.target.value })
                  }
                  className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] disabled:bg-[var(--sp-surface-muted)] disabled:text-slate-400 focus:border-[var(--sp-primary)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[var(--foreground)]">
                  Default Rate (%)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.taxRatePercent}
                  disabled={!form.taxEnabled}
                  onChange={(e) =>
                    setForm({ ...form, taxRatePercent: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] disabled:bg-[var(--sp-surface-muted)] disabled:text-slate-400 focus:border-[var(--sp-primary)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[var(--foreground)]">
                Tax Registration / VAT ID
              </label>
              <input
                type="text"
                value={form.taxRegistrationId}
                onChange={(e) =>
                  setForm({ ...form, taxRegistrationId: e.target.value })
                }
                className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* D. Organization Branding */}
        <section className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2 border-b border-[var(--sp-border)] pb-3">
            <Palette className="h-4 w-4 text-[var(--sp-primary)]" />
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Organization Branding
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-4 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-surface-muted)] p-3.5">
              {form.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={form.logoUrl}
                  alt={form.name}
                  className="h-12 w-12 rounded-xl border border-[var(--sp-border)] object-cover"
                />
              ) : (
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                  style={{ backgroundColor: form.brandAccentColor }}
                >
                  {form.logoInitials}
                </div>
              )}
              <div>
                <p className="font-semibold text-[var(--foreground)]">
                  Organization Logo Preview
                </p>
                <p className="text-[11px] text-slate-500">
                  Appears on purchase orders, packing slips, and member invites
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[var(--foreground)]">
                Organization Logo URL
              </label>
              <input
                type="url"
                value={form.logoUrl}
                onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                placeholder="https://example.com/logo.png"
                className="w-full rounded-lg border border-[var(--sp-border)] px-3 py-2 text-sm text-[var(--foreground)] focus:border-[var(--sp-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-[var(--foreground)]">
                Accent Color (Organization Documents)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={form.brandAccentColor}
                  onChange={(e) =>
                    setForm({ ...form, brandAccentColor: e.target.value })
                  }
                  className="h-9 w-14 cursor-pointer rounded border border-[var(--sp-border)]"
                />
                <span className="font-mono text-xs text-slate-600">
                  {form.brandAccentColor}
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmSaveOpen}
        title="Save Organization Changes?"
        description="These updates will apply to your organization workspace preferences, tax defaults, and document branding."
        confirmLabel="Save Changes"
        onConfirm={applySave}
        onClose={() => setConfirmSaveOpen(false)}
      />
    </form>
  );
}
