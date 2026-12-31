"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Eye, Search } from "lucide-react";
import {
  PageHeader,
  StatusBadge,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

const LIVE_WAREHOUSE_PAGE_SIZE = 100;

interface LiveWarehouse {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  createdAt: string;
}

interface LiveWarehousesResponse {
  items: LiveWarehouse[];
  total: number;
  page: number;
  pageSize: number;
}

export default function WarehouseListingPage() {
  const organization = useOrganization();
  const liveWarehouses = useLiveApiQuery<LiveWarehousesResponse>(
    organization.organizationId
      ? `/api/v1/warehouses?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=${LIVE_WAREHOUSE_PAGE_SIZE}`
      : null,
  );
  const liveBalances = useLiveApiQuery<{ items: Array<{ warehouseId: string; quantity: string }> }>(
    organization.organizationId
      ? `/api/v1/inventory?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=100`
      : null,
  );

  const [tab, setTab] = useState<"warehouses" | "locations">("warehouses");
  const [search, setSearch] = useState("");

  const warehouses = useMemo(() => liveWarehouses.data?.items ?? [], [liveWarehouses.data?.items]);
  const filteredWarehouses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return warehouses.filter(
      (w) =>
        !q ||
        w.name.toLowerCase().includes(q) ||
        w.code.toLowerCase().includes(q)
    );
  }, [warehouses, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warehouses & Storage Locations"
        description="View organization warehouses and current stock totals."
        badge={`${liveWarehouses.data?.total ?? 0} Warehouses`}
      />

      <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#1A120B]">Live Warehouses</h2>
          <span className="text-xs text-slate-500">
            {liveWarehouses.data?.total ?? 0} total warehouses
          </span>
        </div>
        <LiveDataStatusStrip
          label="warehouses"
          loading={organization.loading || liveWarehouses.loading}
          error={organization.error || liveWarehouses.error}
          empty={
            !organization.loading &&
            !liveWarehouses.loading &&
            !organization.error &&
            !liveWarehouses.error &&
            (liveWarehouses.data?.total ?? 0) === 0
          }
          organizationName={organization.organization?.name}
          onRefresh={() => {
            organization.refetch();
            liveWarehouses.refetch();
          }}
          emptyMessage="No live warehouses found for this organization."
        />
        <div className="mt-2"><LiveDataStatusStrip label="warehouse inventory totals" loading={organization.loading || liveBalances.loading} error={organization.error || liveBalances.error} empty={!organization.loading && !liveBalances.loading && !organization.error && !liveBalances.error && (liveBalances.data?.items.length ?? 0) === 0} onRefresh={liveBalances.refetch} emptyMessage="No inventory balances are recorded yet." /></div>
        {!organization.loading &&
        !liveWarehouses.loading &&
        !organization.error &&
        !liveWarehouses.error &&
        liveWarehouses.data?.items.length ? (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {liveWarehouses.data.items.map((warehouse) => (
              <article
                key={warehouse.id}
                className="rounded-lg border border-[#D5CEA3]/70 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-[#1A120B]">
                    {warehouse.name} ({warehouse.code})
                  </h3>
                  <span className="text-slate-600">
                    {warehouse.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
                <p className="mt-1 text-slate-600">Created: {warehouse.createdAt}</p>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      <LiveDataStatusStrip label="warehouses" loading={organization.loading || liveWarehouses.loading} error={organization.error || liveWarehouses.error} empty={!organization.loading && !liveWarehouses.loading && !organization.error && !liveWarehouses.error && warehouses.length === 0} organizationName={organization.organization?.name} onRefresh={() => { organization.refetch(); liveWarehouses.refetch(); liveBalances.refetch(); }} emptyMessage="No warehouses are configured for this organization." />

      <div className="flex flex-wrap items-center gap-2 border-b border-[#D5CEA3] pb-3">
        <button
          type="button"
          onClick={() => setTab("warehouses")}
          className={`rounded-lg px-3.5 py-2 text-xs font-medium ${
            tab === "warehouses"
              ? "bg-[#1A120B] text-white"
              : "border border-[#D5CEA3] bg-white text-[#1A120B]"
          }`}
        >
          Assigned Warehouses ({warehouses.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("locations")}
          className={`rounded-lg px-3.5 py-2 text-xs font-medium ${
            tab === "locations"
              ? "bg-[#1A120B] text-white"
              : "border border-[#D5CEA3] bg-white text-[#1A120B]"
          }`}
        >
          Storage Locations & Bins (Unavailable)
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by warehouse name or code..."
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pl-9 pr-3 text-xs text-[#1A120B]"
            />
          </div>
        </div>
      </div>

      {tab === "warehouses" ? (
        <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Warehouse</th>
                  <th className="px-4 py-3.5 font-medium">Products</th>
                  <th className="px-4 py-3.5 font-medium">Stock Units</th>
                  <th className="px-4 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 text-right font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {filteredWarehouses.map((w) => {
                  const whBal = (liveBalances.data?.items ?? []).filter((b) => b.warehouseId === w.id);
                  const totalUnits = whBal.reduce((sum, balance) => sum + Number(balance.quantity), 0);

                  return (
                    <tr key={w.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/dashboard/warehouse-manager/warehouses/${w.id}`}
                          className="font-semibold text-[#1A120B] hover:text-[#3C2A21] hover:underline"
                        >
                          {w.name} ({w.code})
                        </Link>
                        <p className="text-[11px] text-slate-500">Organization warehouse record</p>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-[#1A120B]">
                        {whBal.length}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-[#1A120B]">
                        {formatNumber(totalUnits)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={w.isActive ? "active" : "suspended"} label={w.isActive ? "Active" : "Inactive"} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={`/dashboard/warehouse-manager/warehouses/${w.id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D5CEA3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
                        >
                          <Eye className="h-3 w-3" />
                          View
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="status">
          Storage locations, bins, capacity, and occupancy are unavailable because the current backend has no organization-scoped storage-location endpoint.
        </div>
      )}
    </div>
  );
}
