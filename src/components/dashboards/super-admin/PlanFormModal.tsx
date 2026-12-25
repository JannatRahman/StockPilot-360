"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import type { Plan, PlanStatus, PlanTier } from "@/types/super-admin";

interface PlanFormModalProps {
  open: boolean;
  initialPlan?: Plan | null;
  onClose: () => void;
  onSave: (data: Omit<Plan, "id">) => void;
}

interface FormErrors {
  name?: string;
  description?: string;
  monthlyPrice?: string;
  annualPrice?: string;
  trialDays?: string;
  maxUsers?: string;
  maxProducts?: string;
  maxWarehouses?: string;
  maxStorageGb?: string;
}

function PlanFormModalContent({
  initialPlan,
  onClose,
  onSave,
}: Omit<PlanFormModalProps, "open">) {
  const [name, setName] = useState(initialPlan?.name ?? "");
  const [tier] = useState<PlanTier>(initialPlan?.tier ?? "pro");
  const [description, setDescription] = useState(initialPlan?.description ?? "");
  const [monthlyPrice, setMonthlyPrice] = useState(
    String(initialPlan?.monthlyPrice ?? 99)
  );
  const [annualPrice, setAnnualPrice] = useState(
    String(initialPlan?.annualPrice ?? 990)
  );
  const [trialDays, setTrialDays] = useState(String(initialPlan?.trialDays ?? 14));
  const [maxUsers, setMaxUsers] = useState(String(initialPlan?.maxUsers ?? 20));
  const [maxProducts, setMaxProducts] = useState(
    String(initialPlan?.maxProducts ?? 5000)
  );
  const [maxWarehouses, setMaxWarehouses] = useState(
    String(initialPlan?.maxWarehouses ?? 5)
  );
  const [maxStorageGb, setMaxStorageGb] = useState(
    String(initialPlan?.maxStorageGb ?? 30)
  );
  const [advancedAnalytics, setAdvancedAnalytics] = useState(
    initialPlan?.advancedAnalytics ?? true
  );
  const [status, setStatus] = useState<PlanStatus>(
    initialPlan?.status ?? "active"
  );
  const [featuresText, setFeaturesText] = useState(
    initialPlan
      ? initialPlan.features.join("\n")
      : "Multi-warehouse inventory\nRole-based access\nPriority support"
  );
  const [errors, setErrors] = useState<FormErrors>({});

  const validate = (): boolean => {
    const nextErrors: FormErrors = {};
    if (!name.trim()) nextErrors.name = "Plan name is required.";
    if (description.trim().length < 10) {
      nextErrors.description = "Description must be at least 10 characters.";
    }
    const mp = Number(monthlyPrice);
    const ap = Number(annualPrice);
    const td = Number(trialDays);
    const mu = Number(maxUsers);
    const mprod = Number(maxProducts);
    const mw = Number(maxWarehouses);
    const ms = Number(maxStorageGb);

    if (Number.isNaN(mp) || mp < 0)
      nextErrors.monthlyPrice = "Enter a valid non-negative price.";
    if (Number.isNaN(ap) || ap < 0)
      nextErrors.annualPrice = "Enter a valid non-negative price.";
    if (Number.isNaN(td) || td < 0)
      nextErrors.trialDays = "Trial days cannot be negative.";
    if (Number.isNaN(mu) || mu < 1)
      nextErrors.maxUsers = "Minimum 1 user required.";
    if (Number.isNaN(mprod) || mprod < 1)
      nextErrors.maxProducts = "Minimum 1 product required.";
    if (Number.isNaN(mw) || mw < 1)
      nextErrors.maxWarehouses = "Minimum 1 warehouse required.";
    if (Number.isNaN(ms) || ms < 1)
      nextErrors.maxStorageGb = "Minimum 1 GB required.";

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const features = featuresText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    onSave({
      tier,
      name: name.trim(),
      description: description.trim(),
      monthlyPrice: Number(monthlyPrice),
      annualPrice: Number(annualPrice),
      trialDays: Number(trialDays),
      maxUsers: Number(maxUsers),
      maxProducts: Number(maxProducts),
      maxWarehouses: Number(maxWarehouses),
      maxStorageGb: Number(maxStorageGb),
      advancedAnalytics,
      status,
      features: features.length > 0 ? features : ["Standard platform access"],
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#DBE2EF] bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-[#DBE2EF] pb-3">
          <h2 id="plan-modal-title" className="text-base font-semibold text-[#112D4E]">
            {initialPlan ? `Edit Plan: ${initialPlan.name}` : "Create Subscription Plan"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#112D4E]">
                Plan Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Growth"
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
              />
              {errors.name ? (
                <p className="mt-1 text-xs text-rose-600">{errors.name}</p>
              ) : null}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#112D4E]">
                Plan Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PlanStatus)}
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
              >
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#112D4E]">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the target tenant profile and capabilities..."
              className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
            />
            {errors.description ? (
              <p className="mt-1 text-xs text-rose-600">{errors.description}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#112D4E]">
                Monthly Price ($)
              </label>
              <input
                type="number"
                min={0}
                value={monthlyPrice}
                onChange={(e) => setMonthlyPrice(e.target.value)}
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
              />
              {errors.monthlyPrice ? (
                <p className="mt-1 text-xs text-rose-600">{errors.monthlyPrice}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#112D4E]">
                Annual Price ($)
              </label>
              <input
                type="number"
                min={0}
                value={annualPrice}
                onChange={(e) => setAnnualPrice(e.target.value)}
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
              />
              {errors.annualPrice ? (
                <p className="mt-1 text-xs text-rose-600">{errors.annualPrice}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#112D4E]">
                Trial Duration (Days)
              </label>
              <input
                type="number"
                min={0}
                value={trialDays}
                onChange={(e) => setTrialDays(e.target.value)}
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
              />
              {errors.trialDays ? (
                <p className="mt-1 text-xs text-rose-600">{errors.trialDays}</p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#112D4E]">
                Max Users
              </label>
              <input
                type="number"
                min={1}
                value={maxUsers}
                onChange={(e) => setMaxUsers(e.target.value)}
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
              />
              {errors.maxUsers ? (
                <p className="mt-1 text-xs text-rose-600">{errors.maxUsers}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#112D4E]">
                Max Products
              </label>
              <input
                type="number"
                min={1}
                value={maxProducts}
                onChange={(e) => setMaxProducts(e.target.value)}
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
              />
              {errors.maxProducts ? (
                <p className="mt-1 text-xs text-rose-600">{errors.maxProducts}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#112D4E]">
                Max Warehouses
              </label>
              <input
                type="number"
                min={1}
                value={maxWarehouses}
                onChange={(e) => setMaxWarehouses(e.target.value)}
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
              />
              {errors.maxWarehouses ? (
                <p className="mt-1 text-xs text-rose-600">{errors.maxWarehouses}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#112D4E]">
                Storage (GB)
              </label>
              <input
                type="number"
                min={1}
                value={maxStorageGb}
                onChange={(e) => setMaxStorageGb(e.target.value)}
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
              />
              {errors.maxStorageGb ? (
                <p className="mt-1 text-xs text-rose-600">{errors.maxStorageGb}</p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2.5">
            <input
              id="advanced-analytics-toggle"
              type="checkbox"
              checked={advancedAnalytics}
              onChange={(e) => setAdvancedAnalytics(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#112D4E] focus:ring-[#3F72AF]"
            />
            <label
              htmlFor="advanced-analytics-toggle"
              className="text-xs font-medium text-[#112D4E]"
            >
              Include Advanced Analytics & BI Forecasting
            </label>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#112D4E]">
              Included Features (one per line)
            </label>
            <textarea
              rows={3}
              value={featuresText}
              onChange={(e) => setFeaturesText(e.target.value)}
              className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-xs text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-[#DBE2EF] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#DBE2EF] bg-white px-4 py-2 text-xs font-medium text-[#112D4E] hover:bg-[#F8FAFD]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#112D4E] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3F72AF]"
            >
              {initialPlan ? "Save Plan Changes" : "Create Plan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PlanFormModal({
  open,
  initialPlan,
  onClose,
  onSave,
}: PlanFormModalProps) {
  if (!open) return null;
  return (
    <PlanFormModalContent
      key={initialPlan?.id ?? "new"}
      initialPlan={initialPlan}
      onClose={onClose}
      onSave={onSave}
    />
  );
}
