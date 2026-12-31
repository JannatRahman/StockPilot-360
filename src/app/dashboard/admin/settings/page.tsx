"use client";

import React from "react";
import { Bell, Building2, Lock, RefreshCw, Sliders } from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/dashboards/admin/AdminUi";
import { useAdminReadQuery } from "@/hooks/use-admin-read-query";
import { getAdminOrganization } from "@/lib/admin-read-api";

function ReadOnlyNotice({ title }: { title: string }) {
  return <section className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs"><div className="mb-3 flex items-center gap-2 border-b border-[#D5CEA3] pb-3"><Lock className="h-4 w-4 text-slate-500" /><h2 className="text-sm font-semibold text-[#1A120B]">{title}</h2></div><p className="text-xs text-slate-600">The backend has no supported update operation for these preferences. Changes are unavailable and are not saved.</p></section>;
}

export default function AdminSettingsPage() {
  const query = useAdminReadQuery("organization-settings", getAdminOrganization);
  const organization = query.data;
  return <div className="space-y-6">
    <PageHeader title="Organization Operational Settings" description="Organization details are loaded from the selected organization. Administrative preference updates are unavailable." actions={<button type="button" onClick={query.refetch} disabled={query.loading} className="inline-flex items-center gap-2 rounded-lg border border-[#D5CEA3] bg-white px-4 py-2 text-xs font-medium disabled:opacity-50"><RefreshCw className="h-3.5 w-3.5" /> Refresh</button>} />
    {query.loading ? <p className="rounded-xl border bg-white p-4 text-xs text-slate-500">Loading organization settings…</p> : query.error ? <div role="alert" className="rounded-xl border border-rose-200 bg-white p-4 text-xs text-rose-700">{query.error}<button type="button" onClick={query.refetch} className="ml-3 rounded border px-3 py-1">Retry</button></div> : !organization ? <p className="rounded-xl border bg-white p-4 text-xs text-slate-500">No organization settings were returned.</p> : <section className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs"><div className="mb-4 flex items-center gap-2 border-b border-[#D5CEA3] pb-3"><Building2 className="h-4 w-4 text-[#3C2A21]" /><div><h2 className="text-sm font-semibold text-[#1A120B]">Organization Information</h2><p className="mt-1 text-xs text-slate-500">Read-only fields returned by the organization API.</p></div></div><dl className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">{[["Name", organization.name], ["Slug", organization.slug], ["Status", organization.status], ["Base Currency", organization.baseCurrencyCode ?? "Not set"], ["Timezone", organization.timezone], ["Default Landed-Cost Method", organization.defaultLandedCostMethod], ["Created", organization.createdAt], ["Memberships", organization._count.memberships], ["Roles", organization._count.roles]].map(([label, value]) => <div key={String(label)} className="rounded-lg bg-[#FAF8F2] p-3"><dt className="text-slate-500">{label}</dt><dd className="mt-1 font-semibold text-[#1A120B]">{label === "Status" ? <StatusBadge status={String(value).toLowerCase()} label={String(value)} /> : String(value)}</dd></div>)}</dl></section>}
    <div className="grid gap-6 lg:grid-cols-2"><div className="space-y-3"><div className="flex items-center gap-2"><Sliders className="h-4 w-4" /><h2 className="text-sm font-semibold">Operational Preferences</h2></div><ReadOnlyNotice title="Preference updates unavailable" /></div><div className="space-y-3"><div className="flex items-center gap-2"><Bell className="h-4 w-4" /><h2 className="text-sm font-semibold">Administrative Notification Preferences</h2></div><ReadOnlyNotice title="Preference updates unavailable" /></div></div>
  </div>;
}
