"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Edit3, Eye, Plus, Search, Users } from "lucide-react";
import { useSales } from "@/components/dashboards/sales-manager/SalesContext";
import {
  EmptyState,
  KpiCard,
  PageHeader,
  PaginationControls,
  StatusBadge,
} from "@/components/dashboards/super-admin/ui";
import {
  computeOrderTotalsCents,
  formatCents,
} from "@/lib/sales-manager/calculations";
import type { CustomerStatus, SalesCustomer } from "@/types/sales-manager";
import { LiveDataStatusStrip, useLiveApiQuery, invalidateLiveApiQueries } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";
import { apiRequest } from "@/lib/api-client";

const PAGE_SIZE = 5;

interface LiveCustomer { id: string; organizationId: string; name: string; email: string | null; phone: string | null; address: string | null; isActive: boolean; createdAt: string; _count?: { salesOrders: number } }
interface LiveCustomersResponse { items: LiveCustomer[]; total: number; page: number; pageSize: number }

export default function CustomersPage() {
  const organization = useOrganization();
  const currentOrganizationIdRef = useRef(organization.organizationId);
  const generationRef = useRef(0);
  useEffect(() => { currentOrganizationIdRef.current = organization.organizationId; generationRef.current += 1; }, [organization.organizationId]);
  const liveCustomers = useLiveApiQuery<LiveCustomersResponse>(organization.organizationId ? `/api/v1/customers?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=100` : null);
  const [liveDraft, setLiveDraft] = useState({ name: "", email: "", phone: "", address: "" });
  const [liveEditing, setLiveEditing] = useState<LiveCustomer | null>(null);
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const saveLiveCustomer = async (event: React.FormEvent) => {
    event.preventDefault();
    const orgId = organization.organizationId;
    if (!orgId || !liveDraft.name.trim()) { setLiveError("Select an organization and enter a customer name."); return; }
    const generation = generationRef.current;
    setLiveBusy(true); setLiveError(null); setLiveNotice(null);
    try {
      const saved = await apiRequest<LiveCustomer>(liveEditing ? `/api/v1/customers/${encodeURIComponent(liveEditing.id)}` : "/api/v1/customers", {
        method: liveEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", "x-organization-id": orgId },
        body: JSON.stringify({ name: liveDraft.name.trim(), email: liveDraft.email.trim() || null, phone: liveDraft.phone.trim() || null, address: liveDraft.address.trim() || null, isActive: liveEditing?.isActive ?? true }),
      });
      if (currentOrganizationIdRef.current !== orgId || generationRef.current !== generation) return;
      setLiveNotice(`${saved.name} saved to the organization customer directory.`);
      setLiveDraft({ name: "", email: "", phone: "", address: "" }); setLiveEditing(null);
      invalidateLiveApiQueries(orgId);
    } catch (error) {
      if (currentOrganizationIdRef.current === orgId && generationRef.current === generation) setLiveError(error instanceof Error ? error.message : "Unable to save customer.");
    } finally {
      if (currentOrganizationIdRef.current === orgId && generationRef.current === generation) setLiveBusy(false);
    }
  };
  const setLiveCustomerActive = async (customer: LiveCustomer) => {
    const orgId = organization.organizationId;
    if (!orgId) return;
    const generation = generationRef.current;
    setLiveBusy(true); setLiveError(null); setLiveNotice(null);
    try {
      await apiRequest(`/api/v1/customers/${encodeURIComponent(customer.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json", "x-organization-id": orgId }, body: JSON.stringify({ isActive: !customer.isActive }) });
      if (currentOrganizationIdRef.current !== orgId || generationRef.current !== generation) return;
      setLiveNotice(`${customer.name} ${customer.isActive ? "archived" : "reactivated"}.`); invalidateLiveApiQueries(orgId);
    } catch (error) {
      if (currentOrganizationIdRef.current === orgId && generationRef.current === generation) setLiveError(error instanceof Error ? error.message : "Unable to update customer.");
    } finally {
      if (currentOrganizationIdRef.current === orgId && generationRef.current === generation) setLiveBusy(false);
    }
  };
  const { customers, orders, addCustomer, updateCustomer } = useSales();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"name" | "sales" | "orders">("name");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SalesCustomer | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<SalesCustomer | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<CustomerStatus>("Active");

  const statsMap = useMemo(() => {
    const map = new Map<
      string,
      { totalOrders: number; totalSalesCents: number; lastOrderDate: string }
    >();
    for (const c of customers) {
      const custOrders = orders.filter(
        (o) => o.customerId === c.id && o.status !== "Cancelled"
      );
      const totalSalesCents = custOrders.reduce(
        (sum, o) => sum + computeOrderTotalsCents(o).grandTotalCents,
        0
      );
      const sortedDates = custOrders
        .map((o) => o.orderDate)
        .sort()
        .reverse();
      map.set(c.id, {
        totalOrders: custOrders.length,
        totalSalesCents,
        lastOrderDate: sortedDates[0] ?? "—",
      });
    }
    return map;
  }, [customers, orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = customers.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.code.toLowerCase().includes(q) &&
        !c.company.toLowerCase().includes(q) &&
        !c.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === "sales") {
        return (
          (statsMap.get(b.id)?.totalSalesCents ?? 0) -
          (statsMap.get(a.id)?.totalSalesCents ?? 0)
        );
      }
      if (sortBy === "orders") {
        return (
          (statsMap.get(b.id)?.totalOrders ?? 0) -
          (statsMap.get(a.id)?.totalOrders ?? 0)
        );
      }
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [customers, search, statusFilter, sortBy, statsMap]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setCompany("");
    setEmail("");
    setPhone("");
    setAddress("");
    setCity("");
    setNotes("");
    setStatus("Active");
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (c: SalesCustomer) => {
    setEditing(c);
    setName(c.name);
    setCompany(c.company);
    setEmail(c.email);
    setPhone(c.phone);
    setAddress(c.address);
    setCity(c.city);
    setNotes(c.notes);
    setStatus(c.status);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !phone.trim() || !address.trim()) {
      setFormError("Name, email, phone, and address are required.");
      return;
    }

    if (editing) {
      updateCustomer(editing.id, {
        name: name.trim(),
        company: company.trim(),
        email: email.trim(),
        phone: phone.trim(),
        address: address.trim(),
        city: city.trim(),
        notes: notes.trim(),
        status,
      });
    } else {
      addCustomer({
        name: name.trim(),
        company: company.trim(),
        email: email.trim(),
        phone: phone.trim(),
        address: address.trim(),
        city: city.trim(),
        notes: notes.trim(),
        status,
      });
    }
    setFormOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        description="Manage B2B customer contacts, view order histories, and track account activity."
        badge={`${liveCustomers.data?.total ?? 0} Live Accounts`}
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#3C2A21] px-3.5 py-2 text-xs font-semibold text-[#E5E5CB] hover:bg-[#1A120B] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Demo Customer
          </button>
        }
      />

      <section className="rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">Live Organization Customers</h2><span className="text-xs text-slate-500">{liveCustomers.data?.total ?? 0} records</span></div>
        <LiveDataStatusStrip label="customers" loading={organization.loading || liveCustomers.loading} error={organization.error || liveCustomers.error} empty={!organization.loading && !liveCustomers.loading && !organization.error && !liveCustomers.error && (liveCustomers.data?.total ?? 0) === 0} organizationName={organization.organization?.name} onRefresh={() => { organization.refetch(); liveCustomers.refetch(); }} emptyMessage="No persistent customers found for this organization." />
        {liveError ? <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-2 text-xs text-rose-800">{liveError}</p> : null}{liveNotice ? <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800">{liveNotice}</p> : null}
        <form onSubmit={(event) => void saveLiveCustomer(event)} className="mt-3 grid gap-2 rounded-lg bg-[#FAF8F2] p-3 sm:grid-cols-2 lg:grid-cols-5">
          <input aria-label="Live customer name" required value={liveDraft.name} onChange={(event) => setLiveDraft((v) => ({ ...v, name: event.target.value }))} placeholder="Customer name" className="rounded border px-2 py-1.5 text-xs" />
          <input aria-label="Live customer email" type="email" value={liveDraft.email} onChange={(event) => setLiveDraft((v) => ({ ...v, email: event.target.value }))} placeholder="Email" className="rounded border px-2 py-1.5 text-xs" />
          <input aria-label="Live customer phone" value={liveDraft.phone} onChange={(event) => setLiveDraft((v) => ({ ...v, phone: event.target.value }))} placeholder="Phone" className="rounded border px-2 py-1.5 text-xs" />
          <input aria-label="Live customer address" value={liveDraft.address} onChange={(event) => setLiveDraft((v) => ({ ...v, address: event.target.value }))} placeholder="Address" className="rounded border px-2 py-1.5 text-xs" />
          <button type="submit" disabled={liveBusy || !organization.organizationId} className="rounded bg-[#174d3b] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{liveBusy ? "Saving…" : liveEditing ? "Save live customer" : "Add live customer"}</button>
        </form>
        {liveEditing ? <button type="button" onClick={() => { setLiveEditing(null); setLiveDraft({ name: "", email: "", phone: "", address: "" }); }} className="mt-2 rounded border px-2 py-1 text-xs">Cancel edit</button> : null}
        {liveCustomers.data?.items.length ? <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-[#FAF8F2]"><tr><th className="p-2">Customer</th><th className="p-2">Contact</th><th className="p-2">Address</th><th className="p-2">Orders</th><th className="p-2">Status</th><th className="p-2">Actions</th></tr></thead><tbody className="divide-y">{liveCustomers.data.items.map((customer) => <tr key={customer.id}><td className="p-2 font-medium">{customer.name}</td><td className="p-2">{customer.email ?? "—"}<span className="block text-slate-500">{customer.phone ?? "—"}</span></td><td className="p-2">{customer.address ?? "—"}</td><td className="p-2">{customer._count?.salesOrders ?? "—"}</td><td className="p-2">{customer.isActive ? "Active" : "Inactive"}</td><td className="p-2"><div className="flex gap-1"><button type="button" disabled={liveBusy} onClick={() => { setLiveEditing(customer); setLiveDraft({ name: customer.name, email: customer.email ?? "", phone: customer.phone ?? "", address: customer.address ?? "" }); }} className="rounded border px-2 py-1">Edit</button><button type="button" disabled={liveBusy} onClick={() => void setLiveCustomerActive(customer)} className="rounded border px-2 py-1">{customer.isActive ? "Archive" : "Reactivate"}</button></div></td></tr>)}</tbody></table></div> : null}
      </section>

      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">The customer directory and order-spend summary below are browser-only demo records. Use the live organization customer section above for persisted customer data.</div>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="Total Customers"
          value={String(customers.length)}
          icon={Users}
          subtitle="Registered in directory"
        />
        <KpiCard
          title="Active Customers"
          value={String(customers.filter((c) => c.status === "Active").length)}
          icon={Users}
          subtitle="Eligible for new orders"
        />
        <KpiCard
          title="Inactive Accounts"
          value={String(customers.filter((c) => c.status === "Inactive").length)}
          icon={Users}
          subtitle="Paused or archived"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A735D]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by customer name, ID, company, or email..."
            className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pr-3 pl-9 text-xs text-[#1A120B] outline-none dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
        >
          <option value="all">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "name" | "sales" | "orders")}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
        >
          <option value="name">Sort: Name (A–Z)</option>
          <option value="sales">Sort: Highest Sales</option>
          <option value="orders">Sort: Most Orders</option>
        </select>
      </div>

      {/* Table */}
      <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
        {paged.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No matching customers"
              description="Try clearing your search or status filter."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#BDB5AA]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold text-right">Orders</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Sales</th>
                  <th className="px-4 py-3 font-semibold">Last Order</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40 dark:divide-[#4A382C]/60">
                {paged.map((c) => {
                  const st = statsMap.get(c.id);
                  return (
                    <tr key={c.id} className="hover:bg-[#FAF8F2] dark:hover:bg-[#2B2019]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                          {c.name}
                        </div>
                        <div className="text-[11px] text-[#6E5D53] dark:text-[#BDB5AA]">
                          {c.code} · {c.company || "Individual"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[#1A120B] dark:text-[#E5E5CB]">{c.email}</div>
                        <div className="text-[11px] text-[#6E5D53] dark:text-[#BDB5AA]">
                          {c.phone}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-[#1A120B] dark:text-[#F8F5ED]">
                        {st?.totalOrders ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                        {formatCents(st?.totalSalesCents ?? 0)}
                      </td>
                      <td className="px-4 py-3 text-[#6E5D53] dark:text-[#BDB5AA]">
                        {st?.lastOrderDate ?? "—"}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedCustomer(c)}
                            className="rounded-md p-1.5 text-[#6E5D53] hover:bg-[#EFEBD6] hover:text-[#1A120B]"
                            title="View customer details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="rounded-md p-1.5 text-[#6E5D53] hover:bg-[#EFEBD6] hover:text-[#1A120B]"
                            title="Edit customer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <PaginationControls
          currentPage={safePage}
          totalPages={totalPages}
          totalItems={filtered.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      {/* Add / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120B]/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#D5CEA3] bg-[#FAF8F2] p-6 shadow-xl dark:border-[#4A382C] dark:bg-[#241A14]">
            <h2 className="text-base font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              {editing ? `Edit Customer — ${editing.code}` : "Create Customer"}
            </h2>
            <form onSubmit={handleSave} className="mt-4 space-y-3 text-xs">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                  {formError}
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold">Customer Name *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-[#1A120B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Company (Optional)</label>
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-[#1A120B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Email *</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-[#1A120B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Phone *</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-[#1A120B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Address *</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-[#1A120B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">City / State</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-[#1A120B]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CustomerStatus)}
                  className="w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-[#1A120B]"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-[#1A120B]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-[#D5CEA3] bg-white px-4 py-2 font-semibold text-[#1A120B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#3C2A21] px-4 py-2 font-semibold text-[#E5E5CB]"
                >
                  {editing ? "Save Changes" : "Create Customer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Detail Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120B]/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D5CEA3] bg-[#FAF8F2] p-6 shadow-xl text-xs dark:border-[#4A382C] dark:bg-[#241A14]">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                    {selectedCustomer.name}
                  </h2>
                  <StatusBadge status={selectedCustomer.status} />
                </div>
                <p className="text-[#6E5D53] dark:text-[#BDB5AA]">
                  {selectedCustomer.code} · {selectedCustomer.company}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="rounded-lg border border-[#D5CEA3] bg-white px-3 py-1.5 font-semibold text-[#1A120B]"
              >
                Close
              </button>
            </div>

            <div className="mt-4 grid gap-2 rounded-xl border border-[#D5CEA3] bg-white p-3.5 sm:grid-cols-2 dark:border-[#4A382C] dark:bg-[#2B2019]">
              <div>
                <span className="text-[#6E5D53]">Email:</span>{" "}
                <strong>{selectedCustomer.email}</strong>
              </div>
              <div>
                <span className="text-[#6E5D53]">Phone:</span>{" "}
                <strong>{selectedCustomer.phone}</strong>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[#6E5D53]">Address:</span>{" "}
                <strong>
                  {selectedCustomer.address}, {selectedCustomer.city}
                </strong>
              </div>
            </div>

            <h3 className="mt-4 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Customer Order History
            </h3>
            <div className="mt-2 space-y-2">
              {orders.filter((o) => o.customerId === selectedCustomer.id).length ===
              0 ? (
                <p className="text-[#6E5D53]">No orders recorded for this customer.</p>
              ) : (
                orders
                  .filter((o) => o.customerId === selectedCustomer.id)
                  .map((o) => (
                    <Link
                      key={o.id}
                      href={`/dashboard/sales-manager/orders/${o.id}`}
                      className="flex items-center justify-between rounded-xl border border-[#D5CEA3]/70 bg-white px-3.5 py-2.5 hover:bg-[#EFEBD6]/50 dark:border-[#4A382C] dark:bg-[#2B2019]"
                    >
                      <div>
                        <span className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                          {o.orderNumber}
                        </span>{" "}
                        · {o.orderDate}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold">
                          {formatCents(computeOrderTotalsCents(o).grandTotalCents)}
                        </span>
                        <StatusBadge status={o.status} />
                      </div>
                    </Link>
                  ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
