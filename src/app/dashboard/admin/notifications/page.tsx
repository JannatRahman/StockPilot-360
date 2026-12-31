"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Bell, Info, RotateCcw, Search } from "lucide-react";
import { EmptyState, KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/admin/AdminUi";
import { useAdminReadQuery } from "@/hooks/use-admin-read-query";
import { listAdminNotifications } from "@/lib/admin-read-api";

export default function AdminNotificationsPage() {
  const query = useAdminReadQuery("notifications", listAdminNotifications);
  const items = query.data?.items;
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const categories = useMemo(() => [...new Set((items ?? []).map((item) => item.category))], [items]);
  const filtered = (items ?? []).filter((item) => {
    const text = `${item.title} ${item.message} ${item.category}`.toLowerCase();
    return (!search || text.includes(search.trim().toLowerCase())) && (categoryFilter === "all" || item.category === categoryFilter);
  });
  const reset = () => { setSearch(""); setCategoryFilter("all"); };

  return <div className="space-y-6">
    <PageHeader title="Administrative Notifications" description="Organization-level operational summaries returned by the backend." badge={query.loading ? "Loading…" : `${query.data?.total ?? 0} Alerts`} />
    {query.loading ? <p className="rounded-xl border bg-white p-4 text-xs text-slate-500">Loading notification summary…</p> : query.error ? <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-200 bg-white p-4 text-xs text-rose-700">{query.error}<button type="button" onClick={query.refetch} className="rounded border px-3 py-1">Retry</button></div> : null}
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-3"><KpiCard title="Total Alerts" value={query.data?.total ?? "—"} icon={Bell} /><KpiCard title="Warnings" value={query.data ? (items ?? []).filter((item) => item.severity === "WARNING").length : "—"} icon={AlertTriangle} /><KpiCard title="Information" value={query.data ? (items ?? []).filter((item) => item.severity === "INFO").length : "—"} icon={Info} /></section>
    <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs"><div className="grid gap-3 sm:grid-cols-2"><div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search notifications" placeholder="Search notification summaries…" className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pl-9 pr-3 text-xs" /></div><div className="flex gap-2"><select aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs"><option value="all">All Categories</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select><button type="button" onClick={reset} title="Reset filters" className="rounded-lg border border-[#D5CEA3] bg-white p-2"><RotateCcw className="h-3.5 w-3.5" /></button></div></div></div>
    {query.loading || query.error ? null : filtered.length === 0 ? <EmptyState title="No notifications match your filters" description="Try clearing your search or category filter." /> : <div className="space-y-3">{filtered.map((item) => <article key={item.id} className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs"><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold text-[#1A120B]">{item.title}</h2><StatusBadge status={item.severity === "WARNING" ? "warning" : "info"} label={item.severity} /><span className="rounded bg-[#FAF8F2] px-2 py-1 text-[11px] text-slate-600">{item.category}</span></div><p className="mt-2 text-xs text-slate-600">{item.message}</p></article>)}</div>}
    <p className="text-[11px] text-slate-500">These summaries have no per-user read status or dismiss operation in the current API.</p>
  </div>;
}
