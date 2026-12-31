"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Archive, Building2, Edit3, Eye, Plus, RotateCcw, Search } from "lucide-react";
import { useProcurement } from "@/components/dashboards/procurement-officer/ProcurementContext";
import {
  ConfirmDialog,
  EmptyState,
  KpiCard,
  PageHeader,
  PaginationControls,
  StatusBadge,
} from "@/components/dashboards/super-admin/ui";
import { computeSupplierPerformance, formatCents } from "@/lib/procurement-officer/calculations";
import type { Supplier, SupplierStatus } from "@/types/procurement-officer";
import { invalidateLiveApiQueries, LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";
import { apiRequest } from "@/lib/api-client";

const PAGE_SIZE = 6;
const LIVE_SUPPLIER_PAGE_SIZE = 7;

interface LiveSupplier {
  id: string;
  code: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  isActive: boolean;
  createdAt: string;
}

interface LiveSuppliersResponse {
  items: LiveSupplier[];
  total: number;
  page: number;
  pageSize: number;
}

interface SupplierFormState {
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  paymentTerms: Supplier["paymentTerms"];
  taxId: string;
  leadTimeDays: number;
  categoriesText: string;
  notes: string;
  status: SupplierStatus;
}

const EMPTY_FORM: SupplierFormState = {
  name: "",
  contactPerson: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  country: "United States",
  paymentTerms: "Net 30",
  taxId: "",
  leadTimeDays: 5,
  categoriesText: "",
  notes: "",
  status: "Active",
};

export default function SuppliersPage() {
  const organization = useOrganization();
  const [livePageState, setLivePageState] = useState<{ organizationId: string | null; page: number }>({ organizationId: null, page: 1 });
  const currentLivePage = livePageState.organizationId === organization.organizationId ? livePageState.page : 1;
  const currentOrganizationIdRef = useRef(organization.organizationId);
  const organizationGenerationRef = useRef(0);
  useEffect(() => {
    currentOrganizationIdRef.current = organization.organizationId;
    organizationGenerationRef.current += 1;
  }, [organization.organizationId]);
  const liveSuppliers = useLiveApiQuery<LiveSuppliersResponse>(
    organization.organizationId
      ? `/api/v1/suppliers?organizationId=${encodeURIComponent(organization.organizationId)}&page=${currentLivePage}&pageSize=${LIVE_SUPPLIER_PAGE_SIZE}`
      : null,
  );
  const {
    suppliers,
    purchaseOrders,
    grns,
    returns,
    addSupplier,
    updateSupplier,
    setSupplierStatus,
  } = useProcurement();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"name" | "leadTime" | "spend">("name");
  const [page, setPage] = useState(1);
  const [liveDraft, setLiveDraft] = useState({ code: "", name: "", email: "", phone: "", address: "" });
  const [editingLiveSupplierId, setEditingLiveSupplierId] = useState<string | null>(null);
  const [liveMutationScope, setLiveMutationScope] = useState<{ organizationId: string; generation: number } | null>(null);
  const liveMutationBusy = liveMutationScope?.organizationId === organization.organizationId;
  const [liveMutationError, setLiveMutationError] = useState<string | null>(null);

  const saveLiveSupplier = async (event: React.FormEvent) => {
    event.preventDefault();
    const requestOrganizationId = organization.organizationId;
    const requestGeneration = organizationGenerationRef.current;
    if (!requestOrganizationId || !liveDraft.code.trim() || !liveDraft.name.trim()) {
      setLiveMutationError("Select an organization and enter a supplier code and name.");
      return;
    }
    setLiveMutationScope({ organizationId: requestOrganizationId, generation: requestGeneration });
    setLiveMutationError(null);
    try {
      await apiRequest(editingLiveSupplierId ? `/api/v1/suppliers/${encodeURIComponent(editingLiveSupplierId)}` : "/api/v1/suppliers", {
        method: editingLiveSupplierId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", "x-organization-id": requestOrganizationId },
        body: JSON.stringify({ organizationId: requestOrganizationId, code: liveDraft.code.trim(), name: liveDraft.name.trim(), email: liveDraft.email.trim() || null, phone: liveDraft.phone.trim() || null, address: liveDraft.address.trim() || null, isActive: editingLiveSupplierId ? liveSuppliers.data?.items.find((item) => item.id === editingLiveSupplierId)?.isActive ?? true : true }),
      });
      if (currentOrganizationIdRef.current === requestOrganizationId && organizationGenerationRef.current === requestGeneration) {
        setLiveDraft({ code: "", name: "", email: "", phone: "", address: "" });
        setEditingLiveSupplierId(null);
        invalidateLiveApiQueries(requestOrganizationId);
      }
    } catch (error) {
      if (currentOrganizationIdRef.current === requestOrganizationId && organizationGenerationRef.current === requestGeneration) setLiveMutationError(error instanceof Error ? error.message : "Unable to create supplier.");
    } finally {
      if (currentOrganizationIdRef.current === requestOrganizationId && organizationGenerationRef.current === requestGeneration) setLiveMutationScope(null);
    }
  };

  const setLiveSupplierActive = async (supplier: LiveSupplier, isActive: boolean) => {
    const requestOrganizationId = organization.organizationId;
    const requestGeneration = organizationGenerationRef.current;
    if (!requestOrganizationId) return;
    setLiveMutationScope({ organizationId: requestOrganizationId, generation: requestGeneration });
    setLiveMutationError(null);
    try {
      await apiRequest(`/api/v1/suppliers/${encodeURIComponent(supplier.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-organization-id": requestOrganizationId },
        body: JSON.stringify({ organizationId: requestOrganizationId, isActive }),
      });
      if (currentOrganizationIdRef.current === requestOrganizationId && organizationGenerationRef.current === requestGeneration) invalidateLiveApiQueries(requestOrganizationId);
    } catch (error) {
      if (currentOrganizationIdRef.current === requestOrganizationId && organizationGenerationRef.current === requestGeneration) setLiveMutationError(error instanceof Error ? error.message : "Unable to update supplier.");
    } finally {
      if (currentOrganizationIdRef.current === requestOrganizationId && organizationGenerationRef.current === requestGeneration) setLiveMutationScope(null);
    }
  };

  const [formOpen, setFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [form, setForm] = useState<SupplierFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Supplier | null>(null);

  const performanceMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeSupplierPerformance>>();
    for (const s of suppliers) {
      map.set(s.id, computeSupplierPerformance(s, purchaseOrders, grns, returns));
    }
    return map;
  }, [suppliers, purchaseOrders, grns, returns]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = suppliers.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !s.code.toLowerCase().includes(q) &&
        !s.contactPerson.toLowerCase().includes(q) &&
        !s.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === "leadTime") return a.leadTimeDays - b.leadTimeDays;
      if (sortBy === "spend") {
        const sa = performanceMap.get(a.id)?.totalSpendCents ?? 0;
        const sb = performanceMap.get(b.id)?.totalSpendCents ?? 0;
        return sb - sa;
      }
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [suppliers, search, statusFilter, sortBy, performanceMap]);

  const totalPages = Math.max(1, Math.ceil(filteredSuppliers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedSuppliers = filteredSuppliers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openCreateModal = () => {
    setEditingSupplier(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setForm({
      name: supplier.name,
      contactPerson: supplier.contactPerson,
      email: supplier.email,
      phone: supplier.phone,
      address: supplier.address,
      city: supplier.city,
      country: supplier.country,
      paymentTerms: supplier.paymentTerms,
      taxId: supplier.taxId,
      leadTimeDays: supplier.leadTimeDays,
      categoriesText: supplier.categories.join(", "),
      notes: supplier.notes,
      status: supplier.status,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.contactPerson.trim() || !form.email.trim()) {
      setFormError("Supplier name, contact person, and email are required.");
      return;
    }
    const categories = form.categoriesText
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);

    if (editingSupplier) {
      updateSupplier(editingSupplier.id, {
        name: form.name.trim(),
        contactPerson: form.contactPerson.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        country: form.country.trim(),
        paymentTerms: form.paymentTerms,
        taxId: form.taxId.trim(),
        leadTimeDays: Number(form.leadTimeDays) || 5,
        categories,
        notes: form.notes.trim(),
        status: form.status,
      });
    } else {
      addSupplier({
        name: form.name.trim(),
        contactPerson: form.contactPerson.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        country: form.country.trim(),
        paymentTerms: form.paymentTerms,
        taxId: form.taxId.trim(),
        leadTimeDays: Number(form.leadTimeDays) || 5,
        categories,
        notes: form.notes.trim(),
        status: form.status,
      });
    }
    setFormOpen(false);
  };

  const activeCount = suppliers.filter((s) => s.status === "Active").length;
  const avgLeadTime =
    suppliers.length > 0
      ? (suppliers.reduce((sum, s) => sum + s.leadTimeDays, 0) / suppliers.length).toFixed(1)
      : "0";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Suppliers"
        description="Manage organization-scoped supplier records and review the separate supplier performance demo."
        badge={`${liveSuppliers.data?.total ?? 0} Live Suppliers`}
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3C2A21]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Demo Supplier
          </button>
        }
      />

      <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#1A120B]">Live Suppliers</h2>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>{liveSuppliers.data?.total ?? 0} total suppliers</span>
            {(liveSuppliers.data?.total ?? 0) > LIVE_SUPPLIER_PAGE_SIZE ? <>
              <button type="button" disabled={currentLivePage <= 1 || liveSuppliers.loading} onClick={() => setLivePageState({ organizationId: organization.organizationId, page: Math.max(1, currentLivePage - 1) })} className="rounded border border-[#D5CEA3] px-2 py-1 text-[#3C2A21] disabled:opacity-50">Prev</button>
              <span>{currentLivePage} / {Math.ceil((liveSuppliers.data?.total ?? 0) / LIVE_SUPPLIER_PAGE_SIZE)}</span>
              <button type="button" disabled={currentLivePage >= Math.ceil((liveSuppliers.data?.total ?? 0) / LIVE_SUPPLIER_PAGE_SIZE) || liveSuppliers.loading} onClick={() => setLivePageState({ organizationId: organization.organizationId, page: currentLivePage + 1 })} className="rounded border border-[#D5CEA3] px-2 py-1 text-[#3C2A21] disabled:opacity-50">Next</button>
            </> : null}
          </div>
        </div>
        <LiveDataStatusStrip
          label="Suppliers"
          loading={organization.loading || liveSuppliers.loading}
          error={organization.error || liveSuppliers.error}
          empty={!organization.loading && !liveSuppliers.loading && !organization.error && !liveSuppliers.error && (liveSuppliers.data?.total ?? 0) === 0}
          organizationName={organization.organization?.name}
          onRefresh={() => { organization.refetch(); liveSuppliers.refetch(); }}
          emptyMessage="No live suppliers found for this organization."
        />
        {liveMutationError ? <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{liveMutationError}</p> : null}
        <form onSubmit={(event) => void saveLiveSupplier(event)} className="mt-3 grid gap-2 rounded-lg bg-[#FAF8F2] p-3 sm:grid-cols-2 lg:grid-cols-6">
          <input aria-label="Supplier code" required value={liveDraft.code} onChange={(event) => setLiveDraft((current) => ({ ...current, code: event.target.value }))} placeholder="Supplier code" className="rounded border border-[#D5CEA3] px-2 py-1.5 text-xs" />
          <input aria-label="Supplier name" required value={liveDraft.name} onChange={(event) => setLiveDraft((current) => ({ ...current, name: event.target.value }))} placeholder="Supplier name" className="rounded border border-[#D5CEA3] px-2 py-1.5 text-xs" />
          <input aria-label="Supplier email" type="email" value={liveDraft.email} onChange={(event) => setLiveDraft((current) => ({ ...current, email: event.target.value }))} placeholder="Email" className="rounded border border-[#D5CEA3] px-2 py-1.5 text-xs" />
          <input aria-label="Supplier phone" value={liveDraft.phone} onChange={(event) => setLiveDraft((current) => ({ ...current, phone: event.target.value }))} placeholder="Phone" className="rounded border border-[#D5CEA3] px-2 py-1.5 text-xs" />
          <input aria-label="Supplier address" value={liveDraft.address} onChange={(event) => setLiveDraft((current) => ({ ...current, address: event.target.value }))} placeholder="Address" className="rounded border border-[#D5CEA3] px-2 py-1.5 text-xs" />
          <button type="submit" disabled={liveMutationBusy || organization.loading || !organization.organizationId} className="rounded bg-[#1A120B] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{liveMutationBusy ? "Saving…" : editingLiveSupplierId ? "Save live supplier" : "Add live supplier"}</button>
          {editingLiveSupplierId ? <button type="button" onClick={() => { setEditingLiveSupplierId(null); setLiveDraft({ code: "", name: "", email: "", phone: "", address: "" }); }} className="rounded border border-[#D5CEA3] px-3 py-1.5 text-xs">Cancel edit</button> : null}
        </form>
        {!organization.loading && !liveSuppliers.loading && !organization.error && !liveSuppliers.error && liveSuppliers.data?.items.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr><th className="px-3 py-2">Supplier</th><th className="px-3 py-2">Email</th><th className="px-3 py-2">Phone / address</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Created</th><th className="px-3 py-2">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {liveSuppliers.data.items.map((supplier) => (
                  <tr key={supplier.id}>
                    <td className="px-3 py-2"><span className="font-medium">{supplier.name}</span><span className="ml-2 font-mono text-slate-500">{supplier.code}</span></td>
                    <td className="px-3 py-2">{supplier.email ?? "—"}</td>
                    <td className="px-3 py-2">{supplier.phone ?? "—"}{supplier.address ? <span className="block text-slate-500">{supplier.address}</span> : null}</td>
                    <td className="px-3 py-2">{supplier.isActive ? "Active" : "Archived"}</td>
                    <td className="px-3 py-2">{new Date(supplier.createdAt).toLocaleDateString()}</td>
                    <td className="px-3 py-2"><div className="flex gap-1"><button type="button" disabled={liveMutationBusy} onClick={() => { setEditingLiveSupplierId(supplier.id); setLiveDraft({ code: supplier.code, name: supplier.name, email: supplier.email ?? "", phone: supplier.phone ?? "", address: supplier.address ?? "" }); }} className="rounded border border-[#D5CEA3] px-2 py-1 text-xs">Edit</button><button type="button" disabled={liveMutationBusy} onClick={() => void setLiveSupplierActive(supplier, !supplier.isActive)} className="rounded border border-[#D5CEA3] px-2 py-1 text-xs">{supplier.isActive ? "Archive" : "Reactivate"}</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        The supplier profile, spend, lead-time and quality workspace below uses browser-only demo records. Live supplier API fields and archive/reactivate operations are available in the table above; payment terms, lead time, categories and performance are not supported by the backend supplier contract.
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="Active Suppliers"
          value={String(activeCount)}
          icon={Building2}
          subtitle="Approved for new POs"
        />
        <KpiCard
          title="Inactive / Archived"
          value={String(suppliers.length - activeCount)}
          icon={Archive}
          subtitle="On hold or retired"
        />
        <KpiCard
          title="Average Lead Time"
          value={`${avgLeadTime} days`}
          icon={Building2}
          subtitle="Configured vendor lead time"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by supplier name, code, contact, or email..."
            className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pr-3 pl-9 text-xs text-[#1A120B] outline-none focus:border-[#3C2A21]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] outline-none focus:border-[#3C2A21]"
        >
          <option value="all">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
          <option value="Archived">Archived</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "name" | "leadTime" | "spend")}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] outline-none focus:border-[#3C2A21]"
        >
          <option value="name">Sort: Name (A–Z)</option>
          <option value="spend">Sort: Highest Spend</option>
          <option value="leadTime">Sort: Fastest Lead Time</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
        {pagedSuppliers.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No matching suppliers"
              description="Try clearing your search or status filter."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Terms & Lead</th>
                  <th className="px-4 py-3 font-semibold text-right">POs / Spend</th>
                  <th className="px-4 py-3 font-semibold text-right">On-Time / Quality</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedSuppliers.map((s) => {
                  const perf = performanceMap.get(s.id);
                  return (
                    <tr key={s.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#1A120B]">{s.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {s.code} · {s.city}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-700">{s.contactPerson}</div>
                        <div className="text-[11px] text-slate-500">{s.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#1A120B]">{s.paymentTerms}</div>
                        <div className="text-[11px] text-slate-500">{s.leadTimeDays} days lead</div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-semibold text-[#1A120B]">
                          {formatCents(perf?.totalSpendCents ?? 0)}
                        </div>
                        <div className="text-[11px] text-slate-500">{perf?.totalPos ?? 0} POs</div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-medium text-slate-700">
                          {perf?.onTimeRatePercent !== null && perf?.onTimeRatePercent !== undefined
                            ? `${perf.onTimeRatePercent}% on-time`
                            : "No GRNs yet"}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {perf?.qualityAcceptancePercent !== null &&
                          perf?.qualityAcceptancePercent !== undefined
                            ? `${perf.qualityAcceptancePercent}% accepted`
                            : "—"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedSupplier(s)}
                            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#1A120B]"
                            title="View details & performance"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#1A120B]"
                            title="Edit supplier"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          {s.status !== "Archived" ? (
                            <button
                              type="button"
                              onClick={() => setArchiveTarget(s)}
                              className="rounded-md p-1.5 text-amber-600 hover:bg-amber-50"
                              title="Archive supplier"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSupplierStatus(s.id, "Active")}
                              className="rounded-md p-1.5 text-emerald-600 hover:bg-emerald-50"
                              title="Reactivate supplier"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-[#D5CEA3] px-4 py-3">
          <PaginationControls
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={filteredSuppliers.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      </div>

      {/* Add / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D5CEA3] bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-[#1A120B]">
              {editingSupplier ? `Edit Supplier — ${editingSupplier.code}` : "Add New Supplier"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Changes are stored in local demo state for this frontend prototype.
            </p>
            <form onSubmit={handleSaveSupplier} className="mt-4 space-y-4 text-xs">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700">
                  {formError}
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Supplier Name *</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Contact Person *</label>
                  <input
                    type="text"
                    value={form.contactPerson}
                    onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Email *</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Phone</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Address</label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">City / State</label>
                  <input
                    type="text"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Payment Terms</label>
                  <select
                    value={form.paymentTerms}
                    onChange={(e) =>
                      setForm({ ...form, paymentTerms: e.target.value as Supplier["paymentTerms"] })
                    }
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  >
                    <option value="Net 15">Net 15</option>
                    <option value="Net 30">Net 30</option>
                    <option value="Net 45">Net 45</option>
                    <option value="Net 60">Net 60</option>
                    <option value="Due on Receipt">Due on Receipt</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Lead Time (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={form.leadTimeDays}
                    onChange={(e) => setForm({ ...form, leadTimeDays: Number(e.target.value) })}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Tax ID</label>
                  <input
                    type="text"
                    value={form.taxId}
                    onChange={(e) => setForm({ ...form, taxId: e.target.value })}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as SupplierStatus })}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Archived">Archived</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#1A120B]">
                  Categories (comma-separated)
                </label>
                <input
                  type="text"
                  value={form.categoriesText}
                  onChange={(e) => setForm({ ...form, categoriesText: e.target.value })}
                  placeholder="Packaging, Thermal Media"
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#1A120B]">Notes</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 outline-none focus:border-[#3C2A21]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-[#D5CEA3] px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#1A120B] px-4 py-2 font-semibold text-white hover:bg-[#3C2A21]"
                >
                  {editingSupplier ? "Save Changes" : "Create Supplier"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Supplier Detail & Performance Modal */}
      {selectedSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D5CEA3] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-[#1A120B]">{selectedSupplier.name}</h2>
                  <StatusBadge status={selectedSupplier.status} />
                </div>
                <p className="text-xs text-slate-500">
                  {selectedSupplier.code} · Tax ID: {selectedSupplier.taxId || "N/A"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSupplier(null)}
                className="rounded-lg border border-[#D5CEA3] px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            {(() => {
              const perf = performanceMap.get(selectedSupplier.id);
              return (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] p-3">
                    <div className="text-[11px] text-slate-500">Total Spend</div>
                    <div className="mt-1 text-sm font-bold text-[#1A120B]">
                      {formatCents(perf?.totalSpendCents ?? 0)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] p-3">
                    <div className="text-[11px] text-slate-500">On-Time Rate</div>
                    <div className="mt-1 text-sm font-bold text-[#1A120B]">
                      {perf?.onTimeRatePercent !== null && perf?.onTimeRatePercent !== undefined
                        ? `${perf.onTimeRatePercent}%`
                        : "N/A"}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] p-3">
                    <div className="text-[11px] text-slate-500">Quality Acceptance</div>
                    <div className="mt-1 text-sm font-bold text-[#1A120B]">
                      {perf?.qualityAcceptancePercent !== null &&
                      perf?.qualityAcceptancePercent !== undefined
                        ? `${perf.qualityAcceptancePercent}%`
                        : "N/A"}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] p-3">
                    <div className="text-[11px] text-slate-500">Returns Filed</div>
                    <div className="mt-1 text-sm font-bold text-[#1A120B]">
                      {perf?.returnCount ?? 0}
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="mt-4 grid gap-3 rounded-xl border border-[#D5CEA3] p-4 text-xs sm:grid-cols-2">
              <div>
                <span className="text-slate-500">Contact:</span>{" "}
                <strong className="text-[#1A120B]">{selectedSupplier.contactPerson}</strong>
              </div>
              <div>
                <span className="text-slate-500">Email:</span>{" "}
                <strong className="text-[#1A120B]">{selectedSupplier.email}</strong>
              </div>
              <div>
                <span className="text-slate-500">Phone:</span>{" "}
                <strong className="text-[#1A120B]">{selectedSupplier.phone}</strong>
              </div>
              <div>
                <span className="text-slate-500">Location:</span>{" "}
                <strong className="text-[#1A120B]">
                  {selectedSupplier.address}, {selectedSupplier.city}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Payment Terms:</span>{" "}
                <strong className="text-[#1A120B]">{selectedSupplier.paymentTerms}</strong>
              </div>
              <div>
                <span className="text-slate-500">Lead Time:</span>{" "}
                <strong className="text-[#1A120B]">{selectedSupplier.leadTimeDays} days</strong>
              </div>
            </div>
            {selectedSupplier.notes && (
              <p className="mt-3 text-xs text-slate-600">{selectedSupplier.notes}</p>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive Supplier"
        description={
          archiveTarget
            ? `Archive "${archiveTarget.name}"? Existing PO history remains intact, and you can reactivate them later.`
            : ""
        }
        confirmLabel="Archive Supplier"
        confirmTone="danger"
        onConfirm={() => {
          if (archiveTarget) {
            setSupplierStatus(archiveTarget.id, "Archived");
            setArchiveTarget(null);
          }
        }}
        onClose={() => setArchiveTarget(null)}
      />
    </div>
  );
}
