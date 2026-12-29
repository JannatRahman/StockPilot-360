"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Bell,
  Building2,
  CheckCircle2,
  Lock,
  Receipt,
  Sliders,
} from "lucide-react";
import { useAdmin } from "@/components/dashboards/admin/AdminContext";
import { PageHeader, StatusBadge } from "@/components/dashboards/admin/AdminUi";
import { StatusBadge as LiveStatusBadge } from "@/components/dashboards/super-admin/ui";
import {
  LiveDataStatusStrip,
  useLiveApiQuery,
} from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

interface LiveOrganizationResponse {
  organization: {
    id: string;
    name: string;
    slug: string;
    status: string;
    baseCurrencyCode: string | null;
    timezone: string;
    defaultLandedCostMethod: string;
    createdAt: string;
  };
}

export default function AdminSettingsPage() {
  const organization = useOrganization();
  const liveOrganization = useLiveApiQuery<LiveOrganizationResponse>(
    organization.organizationId
      ? `/api/v1/organizations/${encodeURIComponent(organization.organizationId)}`
      : null,
  );
  const { settings, updateOperationalSettings } = useAdmin();

  const [operational, setOperational] = useState(settings.operational);
  const [notifications, setNotifications] = useState(settings.notifications);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      Number.isNaN(operational.autoLowStockThresholdPct) ||
      operational.autoLowStockThresholdPct < 1 ||
      operational.autoLowStockThresholdPct > 100
    ) {
      setFeedback({
        type: "error",
        message: "Low-stock threshold percentage must be between 1 and 100.",
      });
      return;
    }
    updateOperationalSettings(operational, notifications);
    setFeedback({
      type: "success",
      message:
        "Operational and notification preferences updated in session state.",
    });
  };

  const handleCancel = () => {
    setOperational(settings.operational);
    setNotifications(settings.notifications);
    setFeedback(null);
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <PageHeader
        title="Organization Operational Settings"
        description="Manage permitted operational and notification preferences. Owner-only identity, tax, and billing settings are read-only."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCancel}
              className="rounded-lg border border-[#D5CEA3] bg-white px-4 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3C2A21]"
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

      <section className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#D5CEA3] pb-3 dark:border-[#4A382C]">
          <div>
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Live Organization Information
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#BDB5AA]">
              Read-only fields returned for the selected organization.
            </p>
          </div>
        </div>
        <LiveDataStatusStrip
          label="organization information"
          loading={organization.loading || liveOrganization.loading}
          error={organization.error || liveOrganization.error}
          empty={
            !organization.loading &&
            !liveOrganization.loading &&
            !organization.error &&
            !liveOrganization.error &&
            !liveOrganization.data
          }
          organizationName={organization.organization?.name}
          onRefresh={() => {
            organization.refetch();
            liveOrganization.refetch();
          }}
          emptyMessage="No organization information was returned for this membership."
        />
        {!organization.loading &&
        !liveOrganization.loading &&
        !organization.error &&
        !liveOrganization.error &&
        liveOrganization.data?.organization ? (
          <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg bg-[#FAF8F2] p-3 dark:bg-[#2B2019]">
              <dt className="text-slate-500 dark:text-[#BDB5AA]">Name</dt>
              <dd className="mt-1 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{liveOrganization.data.organization.name}</dd>
            </div>
            <div className="rounded-lg bg-[#FAF8F2] p-3 dark:bg-[#2B2019]">
              <dt className="text-slate-500 dark:text-[#BDB5AA]">Slug</dt>
              <dd className="mt-1 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{liveOrganization.data.organization.slug}</dd>
            </div>
            <div className="rounded-lg bg-[#FAF8F2] p-3 dark:bg-[#2B2019]">
              <dt className="text-slate-500 dark:text-[#BDB5AA]">Status</dt>
              <dd className="mt-1"><LiveStatusBadge status={liveOrganization.data.organization.status} /></dd>
            </div>
            <div className="rounded-lg bg-[#FAF8F2] p-3 dark:bg-[#2B2019]">
              <dt className="text-slate-500 dark:text-[#BDB5AA]">Base Currency</dt>
              <dd className="mt-1 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{liveOrganization.data.organization.baseCurrencyCode ?? "Not set"}</dd>
            </div>
            <div className="rounded-lg bg-[#FAF8F2] p-3 dark:bg-[#2B2019]">
              <dt className="text-slate-500 dark:text-[#BDB5AA]">Timezone</dt>
              <dd className="mt-1 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{liveOrganization.data.organization.timezone}</dd>
            </div>
            <div className="rounded-lg bg-[#FAF8F2] p-3 dark:bg-[#2B2019]">
              <dt className="text-slate-500 dark:text-[#BDB5AA]">Default Landed-Cost Method</dt>
              <dd className="mt-1 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{liveOrganization.data.organization.defaultLandedCostMethod}</dd>
            </div>
            <div className="rounded-lg bg-[#FAF8F2] p-3 dark:bg-[#2B2019]">
              <dt className="text-slate-500 dark:text-[#BDB5AA]">Created</dt>
              <dd className="mt-1 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{new Date(liveOrganization.data.organization.createdAt).toLocaleDateString()}</dd>
            </div>
          </dl>
        ) : null}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* A. Read-Only General Organization Information */}
        <section className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between border-b border-[#D5CEA3] pb-3">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#3C2A21]" />
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Organization Information (Owner-Controlled)
              </h2>
            </div>
            <Lock className="h-3.5 w-3.5 text-slate-400" />
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-3 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] p-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#1A120B] text-xs font-bold text-white">
                {settings.readOnlyOrg.logoInitials}
              </div>
              <div>
                <p className="font-semibold text-[#1A120B]">
                  {settings.readOnlyOrg.name}
                </p>
                <p className="text-[11px] text-slate-500">
                  {settings.readOnlyOrg.contactEmail}
                </p>
              </div>
              <div className="ml-auto">
                <StatusBadge status={settings.readOnlyOrg.status} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-lg bg-[#FAF8F2] p-3">
              <div>
                <p className="text-slate-500">Contact Phone</p>
                <p className="mt-0.5 font-medium text-[#1A120B]">
                  {settings.readOnlyOrg.contactPhone}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Currency & Tax</p>
                <p className="mt-0.5 flex items-center gap-1 font-medium text-[#1A120B]">
                  <Receipt className="h-3 w-3 text-[#3C2A21]" />
                  {settings.readOnlyOrg.currency} â€¢ {settings.readOnlyOrg.taxLabel}{" "}
                  ({settings.readOnlyOrg.taxRatePercent}%)
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* B. Editable Operational Preferences */}
        <section className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2 border-b border-[#D5CEA3] pb-3">
            <Sliders className="h-4 w-4 text-[#3C2A21]" />
            <h2 className="text-sm font-semibold text-[#1A120B]">
              Operational Preferences
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Default Measurement Units
                </label>
                <select
                  value={operational.defaultMeasurementUnit}
                  onChange={(e) =>
                    setOperational({
                      ...operational,
                      defaultMeasurementUnit: e.target.value as
                        | "Units / lb"
                        | "Units / kg",
                    })
                  }
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
                >
                  <option value="Units / lb">Units / lb</option>
                  <option value="Units / kg">Units / kg</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-medium text-[#1A120B]">
                  Default Receiving Warehouse
                </label>
                <select
                  value={operational.defaultWarehouse}
                  onChange={(e) =>
                    setOperational({
                      ...operational,
                      defaultWarehouse: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
                >
                  <option value="Chicago Central Hub">Chicago Central Hub</option>
                  <option value="Dallas Regional Depot">
                    Dallas Regional Depot
                  </option>
                  <option value="Newark East Port">Newark East Port</option>
                  <option value="Seattle Cold Annex">Seattle Cold Annex</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Low-Stock Warning Threshold (%)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={operational.autoLowStockThresholdPct}
                onChange={(e) =>
                  setOperational({
                    ...operational,
                    autoLowStockThresholdPct: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              />
            </div>

            <label className="flex items-center justify-between rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3.5 py-2.5">
              <span className="font-medium text-[#1A120B]">
                Require Reason for Stock Adjustments
              </span>
              <input
                type="checkbox"
                checked={operational.requireReasonForStockAdjustment}
                onChange={(e) =>
                  setOperational({
                    ...operational,
                    requireReasonForStockAdjustment: e.target.checked,
                  })
                }
                className="h-4 w-4 rounded border-slate-300 text-[#1A120B]"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3.5 py-2.5">
              <span className="font-medium text-[#1A120B]">
                Enable Barcode Scanning in Warehouses
              </span>
              <input
                type="checkbox"
                checked={operational.enableBarcodeScanning}
                onChange={(e) =>
                  setOperational({
                    ...operational,
                    enableBarcodeScanning: e.target.checked,
                  })
                }
                className="h-4 w-4 rounded border-slate-300 text-[#1A120B]"
              />
            </label>
          </div>
        </section>

        {/* C. Administrative Notification Preferences */}
        <section className="lg:col-span-2 rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2 border-b border-[#D5CEA3] pb-3">
            <Bell className="h-4 w-4 text-[#3C2A21]" />
            <h2 className="text-sm font-semibold text-[#1A120B]">
              Administrative Notification Preferences
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
            {(
              [
                {
                  key: "invitationAlerts",
                  label: "Invitation Lifecycle Alerts",
                  desc: "Notify when invitations are accepted or expire",
                },
                {
                  key: "memberActivityAlerts",
                  label: "Member Activity Alerts",
                  desc: "Notify when member accounts are activated or deactivated",
                },
                {
                  key: "roleUpdateAlerts",
                  label: "Role Assignment Alerts",
                  desc: "Notify when operational roles are updated",
                },
                {
                  key: "usageLimitWarnings",
                  label: "Seat & Usage Limit Warnings",
                  desc: "Alert when organization approaches plan user capacity",
                },
                {
                  key: "approvalStatusAlerts",
                  label: "Approval Request Updates",
                  desc: "Notify when pending operational approvals change status",
                },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3.5 py-2.5"
              >
                <div>
                  <p className="font-medium text-[#1A120B]">{item.label}</p>
                  <p className="text-[11px] text-slate-500">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={notifications[item.key]}
                  onChange={(e) =>
                    setNotifications({
                      ...notifications,
                      [item.key]: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-[#1A120B]"
                />
              </label>
            ))}
          </div>
        </section>
      </div>
    </form>
  );
}
