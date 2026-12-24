"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCheck,
  MailOpen,
  RotateCcw,
  Search,
} from "lucide-react";
import { useAdmin } from "@/components/dashboards/admin/AdminContext";
import {
  EmptyState,
  KpiCard,
  PageHeader,
  StatusBadge,
} from "@/components/dashboards/super-admin/ui";

export default function AdminNotificationsPage() {
  const {
    notifications,
    unreadCount,
    toggleNotificationRead,
    markAllNotificationsRead,
  } = useAdmin();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [readFilter, setReadFilter] = useState("all");

  const summary = useMemo(
    () => ({
      total: notifications.length,
      unread: unreadCount,
      read: notifications.length - unreadCount,
      important: notifications.filter((n) => n.priority === "important").length,
    }),
    [notifications, unreadCount]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notifications.filter((n) => {
      const matchesSearch =
        !q ||
        n.title.toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q);
      const matchesCategory =
        categoryFilter === "all" || n.category === categoryFilter;
      const matchesRead =
        readFilter === "all" ||
        (readFilter === "unread" && !n.read) ||
        (readFilter === "read" && n.read);
      return matchesSearch && matchesCategory && matchesRead;
    });
  }, [notifications, search, categoryFilter, readFilter]);

  const resetFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setReadFilter("all");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Administrative Notifications"
        description="Stay informed on member invitations, role changes, usage warnings, and approval alerts."
        badge={`${unreadCount} Unread`}
        actions={
          <button
            type="button"
            disabled={unreadCount === 0}
            onClick={markAllNotificationsRead}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#112D4E] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3F72AF] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4" />
            Mark All as Read
          </button>
        }
      />

      {/* Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Notifications"
          value={summary.total}
          icon={Bell}
        />
        <KpiCard title="Unread" value={summary.unread} icon={Bell} />
        <KpiCard title="Read" value={summary.read} icon={MailOpen} />
        <KpiCard
          title="Important Alerts"
          value={summary.important}
          icon={AlertTriangle}
        />
      </section>

      {/* Filters */}
      <div className="rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notifications..."
              className="w-full rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] py-2 pl-9 pr-3 text-xs text-[#112D4E] placeholder:text-slate-400 focus:border-[#3F72AF] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2 text-xs text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
          >
            <option value="all">All Categories</option>
            <option value="Member">Member</option>
            <option value="Invitation">Invitation</option>
            <option value="Role">Role</option>
            <option value="Usage">Usage</option>
            <option value="Approval">Approval</option>
            <option value="System">System</option>
          </select>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by read status"
              value={readFilter}
              onChange={(e) => setReadFilter(e.target.value)}
              className="w-full rounded-lg border border-[#DBE2EF] bg-[#F8FAFD] px-3 py-2 text-xs text-[#112D4E] focus:border-[#3F72AF] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="unread">Unread</option>
              <option value="read">Read</option>
            </select>
            <button
              type="button"
              onClick={resetFilters}
              title="Reset filters"
              className="inline-flex shrink-0 items-center rounded-lg border border-[#DBE2EF] bg-white p-2 text-xs font-medium text-[#112D4E] hover:bg-[#F8FAFD]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Notification List */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No notifications match your filters"
          description="Try clearing your search or status filter."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg bg-[#112D4E] px-4 py-2 text-xs font-medium text-white hover:bg-[#3F72AF]"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className={`flex flex-col justify-between gap-4 rounded-xl border p-4 shadow-xs sm:flex-row sm:items-center ${
                item.read
                  ? "border-[#DBE2EF] bg-white"
                  : "border-[#8DB7EB] bg-[#DBE2EF]/25"
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {!item.read ? (
                    <span className="h-2 w-2 rounded-full bg-[#3F72AF]" />
                  ) : null}
                  <h3 className="text-sm font-semibold text-[#112D4E]">
                    {item.title}
                  </h3>
                  <StatusBadge
                    status={item.priority === "important" ? "warning" : "info"}
                    label={item.category}
                  />
                  {item.priority === "important" ? (
                    <StatusBadge status="suspended" label="Important" />
                  ) : null}
                </div>
                <p className="text-xs text-slate-600">{item.description}</p>
                <p className="text-[11px] font-mono text-slate-400">
                  {item.timestamp}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleNotificationRead(item.id)}
                  className="rounded-lg border border-[#DBE2EF] bg-white px-3 py-1.5 text-xs font-medium text-[#112D4E] hover:bg-[#F8FAFD]"
                >
                  {item.read ? "Mark Unread" : "Mark Read"}
                </button>
                <Link
                  href={item.href}
                  onClick={() => toggleNotificationRead(item.id, true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#112D4E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#3F72AF]"
                >
                  Open <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
