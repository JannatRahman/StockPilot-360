"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Building2,
  Calendar,
  CreditCard,
  Globe,
  HardDrive,
  Mail,
  Package,
  PauseCircle,
  PlayCircle,
  UserCheck,
  Users,
  Warehouse,
} from "lucide-react";
import { useSuperAdmin } from "@/components/dashboards/super-admin/SuperAdminContext";
import {
  ConfirmDialog,
  EmptyState,
  PageHeader,
  StatusBadge,
  UsageProgressBar,
  formatCurrency,
  formatDate,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";

export function OrganizationDetailsView({
  organizationId,
}: {
  organizationId: string;
}) {
  const {
    organizations,
    plans,
    subscriptions,
    users,
    auditLogs,
    toggleOrganizationStatus,
  } = useSuperAdmin();

  const [confirmOpen, setConfirmOpen] = useState(false);

  const org = organizations.find((o) => o.id === organizationId);
  const plan = plans.find((p) => p.id === org?.planId);
  const subscription = subscriptions.find((s) => s.id === org?.subscriptionId);

  const orgMembers = useMemo(
    () =>
      users.filter((u) =>
        u.memberships.some((m) => m.organizationId === organizationId)
      ),
    [users, organizationId]
  );

  const orgActivities = useMemo(
    () =>
      auditLogs.filter((log) => log.organizationId === organizationId).slice(0, 6),
    [auditLogs, organizationId]
  );

  if (!org) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Organization Not Found"
          backHref="/dashboard/super-admin/organizations"
          backLabel="Back to Organizations"
        />
        <EmptyState
          title="We could not find this organization"
          description={`No organization record matched ID "${organizationId}".`}
          action={
            <Link
              href="/dashboard/super-admin/organizations"
              className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
            >
              Return to Organizations
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={org.name}
        description={`${org.industry} • ${org.country} • ID: ${org.id}`}
        backHref="/dashboard/super-admin/organizations"
        backLabel="Back to Organizations"
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge status={org.status} />
            <StatusBadge status={org.planName} />
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-white transition-colors ${
                org.status === "suspended"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-rose-600 hover:bg-rose-700"
              }`}
            >
              {org.status === "suspended" ? (
                <>
                  <PlayCircle className="h-4 w-4" />
                  Reactivate Organization
                </>
              ) : (
                <>
                  <PauseCircle className="h-4 w-4" />
                  Suspend Organization
                </>
              )}
            </button>
          </div>
        }
      />

      {/* Organization Overview Header Card */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1A120B] text-sm font-bold text-white">
              {org.initials}
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Organization Owner</p>
              <p className="truncate text-sm font-semibold text-[#1A120B]">
                {org.ownerName}
              </p>
              <p className="truncate text-xs text-slate-500 flex items-center gap-1">
                <Mail className="h-3 w-3" />
                {org.ownerEmail}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Registered Members</span>
            <Users className="h-4 w-4 text-[#3C2A21]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#1A120B]">
            {formatNumber(org.usersCount)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Joined {formatDate(org.registeredAt)}
          </p>
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Catalog & Warehouses</span>
            <Package className="h-4 w-4 text-[#3C2A21]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#1A120B]">
            {formatNumber(org.productsCount)}
          </p>
          <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
            <Warehouse className="h-3 w-3" />
            {org.warehousesCount} active warehouses
          </p>
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Storage & Renewal</span>
            <HardDrive className="h-4 w-4 text-[#3C2A21]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#1A120B]">
            {org.storageUsedGb} GB
          </p>
          <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
            <Calendar className="h-3 w-3" />
            Renews {formatDate(org.renewalDate)}
          </p>
        </div>
      </section>

      {/* Subscription Info + Usage Overview */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#3C2A21]" />
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Subscription Information
              </h2>
            </div>
            <Link
              href={`/dashboard/super-admin/plans/${org.planId}`}
              className="text-xs font-medium text-[#3C2A21] hover:underline"
            >
              View Plan Details
            </Link>
          </div>
          <dl className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <dt className="text-slate-500">Current Plan</dt>
              <dd className="mt-1">
                <StatusBadge status={org.planName} />
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Subscription Status</dt>
              <dd className="mt-1">
                <StatusBadge status={subscription?.status ?? org.status} />
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Billing Cycle</dt>
              <dd className="mt-1 font-medium capitalize text-[#1A120B]">
                {org.billingCycle}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Billing Amount</dt>
              <dd className="mt-1 font-semibold text-[#1A120B]">
                {formatCurrency(subscription?.amount ?? 0)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Start Date</dt>
              <dd className="mt-1 font-medium text-[#1A120B]">
                {formatDate(subscription?.startDate ?? org.registeredAt)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Renewal Date</dt>
              <dd className="mt-1 font-medium text-[#1A120B]">
                {formatDate(org.renewalDate)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Region</dt>
              <dd className="mt-1 flex items-center gap-1 font-medium text-[#1A120B]">
                <Globe className="h-3.5 w-3.5 text-slate-400" />
                {org.country}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Industry</dt>
              <dd className="mt-1 flex items-center gap-1 font-medium text-[#1A120B]">
                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                {org.industry}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <h2 className="mb-4 text-sm font-semibold text-[#1A120B]">
            Usage Overview
          </h2>
          <div className="space-y-4">
            <UsageProgressBar
              label="Users"
              used={org.usersCount}
              limit={plan?.maxUsers ?? 10}
            />
            <UsageProgressBar
              label="Products"
              used={org.productsCount}
              limit={plan?.maxProducts ?? 2500}
            />
            <UsageProgressBar
              label="Warehouses"
              used={org.warehousesCount}
              limit={plan?.maxWarehouses ?? 3}
            />
            <UsageProgressBar
              label="Storage"
              used={Math.round(org.storageUsedGb)}
              limit={plan?.maxStorageGb ?? 15}
              unit=" GB"
            />
          </div>
        </div>
      </section>

      {/* Organization Members + Recent Activity */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#D5CEA3] px-5 py-4">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#3C2A21]" />
              <h2 className="text-sm font-semibold text-[#1A120B]">
                Organization Members
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              {orgMembers.length} listed directory profiles
            </span>
          </div>
          {orgMembers.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No individual member profiles are listed for this organization.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Member</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5CEA3]/70">
                  {orgMembers.map((member) => {
                    const membership = member.memberships.find(
                      (m) => m.organizationId === organizationId
                    );
                    return (
                      <tr key={member.id} className="hover:bg-[#FAF8F2]">
                        <td className="px-5 py-3">
                          <Link
                            href={`/dashboard/super-admin/users/${member.id}`}
                            className="font-semibold text-[#1A120B] hover:text-[#3C2A21] hover:underline"
                          >
                            {member.name}
                          </Link>
                          <p className="text-[11px] text-slate-500">{member.email}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {membership?.role ?? member.primaryRole}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            status={membership?.status ?? member.status}
                          />
                        </td>
                        <td className="px-5 py-3 text-slate-500">
                          {formatDate(membership?.joinedAt ?? member.registeredAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#3C2A21]" />
            <h2 className="text-sm font-semibold text-[#1A120B]">
              Recent Organization Activity
            </h2>
          </div>
          {orgActivities.length === 0 ? (
            <p className="text-xs text-slate-500">
              No recent platform audit events recorded for this organization.
            </p>
          ) : (
            <div className="space-y-3">
              {orgActivities.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-[#D5CEA3]/70 bg-[#FAF8F2] p-3 text-xs"
                >
                  <p className="font-medium text-[#1A120B]">{item.description}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    By {item.actorName} • {item.timestamp}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={confirmOpen}
        title={
          org.status === "suspended"
            ? `Reactivate ${org.name}?`
            : `Suspend ${org.name}?`
        }
        description={
          org.status === "suspended"
            ? "Reactivating will restore workspace access for all active organization members."
            : "Suspending will temporarily disable workspace access until reactivated by a Super Admin."
        }
        confirmLabel={
          org.status === "suspended"
            ? "Reactivate Organization"
            : "Suspend Organization"
        }
        confirmTone={org.status === "suspended" ? "primary" : "danger"}
        onConfirm={() => toggleOrganizationStatus(org.id)}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}
