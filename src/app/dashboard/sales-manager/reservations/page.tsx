"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BookmarkCheck, Search, Unlock } from "lucide-react";
import { useSales } from "@/components/dashboards/sales-manager/SalesContext";
import {
  ConfirmDialog,
  EmptyState,
  KpiCard,
  PageHeader,
  StatusBadge,
} from "@/components/dashboards/super-admin/ui";
import { computeEligibleAvailableStock } from "@/lib/sales-manager/calculations";
import type { StockReservation } from "@/types/sales-manager";
import { apiRequest } from "@/lib/api-client";
import { useOrganization } from "@/hooks/use-organization";
import { LiveDataStatusStrip, useLiveApiQuery, invalidateLiveApiQueries } from "@/components/shared/live-data-panel";

interface LiveReservation { id: string; organizationId: string; productId: string; warehouseId: string; quantity: string; status: string; reference: string | null; note: string | null; createdAt: string; product?: { id: string; sku: string; name: string }; warehouse?: { id: string; code: string; name: string } }
interface LiveReservationResponse { items: LiveReservation[]; total: number }
interface LiveBalance { productId: string; warehouseId: string; quantity: string; reservedQuantity: string; availableQuantity: string; product?: { sku: string; name: string }; warehouse?: { code: string; name: string } }
interface LiveBalanceResponse { items: LiveBalance[]; total: number }

export default function StockReservationsPage() {
  const organization = useOrganization();
  const currentOrgRef = useRef(organization.organizationId);
  const generationRef = useRef(0);
  useEffect(() => { currentOrgRef.current = organization.organizationId; generationRef.current += 1; }, [organization.organizationId]);
  const liveReservations = useLiveApiQuery<LiveReservationResponse>(organization.organizationId ? `/api/v1/reservations?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=100` : null);
  const liveBalances = useLiveApiQuery<LiveBalanceResponse>(organization.organizationId ? `/api/v1/inventory?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=100` : null);
  const [liveActionError, setLiveActionError] = useState<string | null>(null);
  const [liveBusyId, setLiveBusyId] = useState<string | null>(null);
  const {
    reservations,
    stockBalances,
    permissions,
    getWarehouseName,
    getProductName,
    getProductSku,
  } = useSales();

  const [tab, setTab] = useState<"reservations" | "availability">("reservations");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [releaseTarget, setReleaseTarget] = useState<StockReservation | null>(null);
  const [releaseError, setReleaseError] = useState<string | null>(null);
  const [releaseSuccess, setReleaseSuccess] = useState<string | null>(null);

  const filteredReservations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reservations.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (
        q &&
        !r.reservationNumber.toLowerCase().includes(q) &&
        !r.orderNumber.toLowerCase().includes(q) &&
        !getProductName(r.productId).toLowerCase().includes(q) &&
        !getProductSku(r.productId).toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [reservations, search, statusFilter, getProductName, getProductSku]);

  const filteredBalances = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stockBalances.filter(
      (b) =>
        !q ||
        getProductName(b.productId).toLowerCase().includes(q) ||
        getProductSku(b.productId).toLowerCase().includes(q) ||
        getWarehouseName(b.warehouseId).toLowerCase().includes(q)
    );
  }, [stockBalances, search, getProductName, getProductSku, getWarehouseName]);

  const activeUnits = reservations
    .filter((r) => r.status === "Active")
    .reduce((s, r) => s + r.reservedQty, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Reservations"
        description="Monitor active stock allocations and distinguish physical on-hand stock from eligible available stock."
        badge={`${liveReservations.data?.total ?? 0} Live Records`}
      />
      <section className="rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs">
        <h2 className="mb-3 text-sm font-semibold text-[#1A120B]">Live Reservations & Stock Availability</h2>
        {liveActionError ? <p role="alert" className="mb-2 rounded bg-rose-50 p-2 text-xs text-rose-800">{liveActionError}</p> : null}
        <LiveDataStatusStrip label="reservations" loading={organization.loading || liveReservations.loading || liveBalances.loading} error={organization.error || liveReservations.error || liveBalances.error} empty={!organization.loading && !liveReservations.loading && !liveBalances.loading && !organization.error && !liveReservations.error && !liveBalances.error && !(liveReservations.data?.total || liveBalances.data?.total)} organizationName={organization.organization?.name} onRefresh={() => { liveReservations.refetch(); liveBalances.refetch(); }} emptyMessage="No live reservations or inventory balances found for this organization." />
        {liveReservations.data?.items.length ? <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-[#FAF8F2]"><tr><th className="p-2">Product</th><th className="p-2">Warehouse</th><th className="p-2">Reference</th><th className="p-2">Quantity</th><th className="p-2">Status</th><th className="p-2">Action</th></tr></thead><tbody className="divide-y">{liveReservations.data.items.map((item) => <tr key={item.id}><td className="p-2">{item.product?.sku ?? item.productId} · {item.product?.name ?? "Product"}</td><td className="p-2">{item.warehouse?.name ?? item.warehouseId}</td><td className="p-2">{item.reference ?? item.note ?? "—"}</td><td className="p-2">{item.quantity}</td><td className="p-2"><StatusBadge status={item.status} /></td><td className="p-2">{item.status === "ACTIVE" ? <button type="button" disabled={liveBusyId === item.id} onClick={async () => { const orgId = organization.organizationId; if (!orgId) return; const generation = generationRef.current; setLiveBusyId(item.id); setLiveActionError(null); try { await apiRequest(`/api/v1/reservations/${encodeURIComponent(item.id)}/release`, { method: "POST", headers: { "x-organization-id": orgId } }); if (currentOrgRef.current !== orgId || generationRef.current !== generation) return; invalidateLiveApiQueries(orgId); } catch (error) { if (currentOrgRef.current === orgId && generationRef.current === generation) setLiveActionError(error instanceof Error ? error.message : "Unable to release reservation."); } finally { if (currentOrgRef.current === orgId && generationRef.current === generation) setLiveBusyId(null); } }} className="rounded border border-[#D5CEA3] px-2 py-1">Release</button> : "—"}</td></tr>)}</tbody></table></div> : null}
        {liveBalances.data?.items.length ? <div className="mt-4 overflow-x-auto"><h3 className="mb-2 text-xs font-semibold">Live available balances</h3><table className="w-full text-left text-xs"><thead className="bg-[#FAF8F2]"><tr><th className="p-2">Product</th><th className="p-2">Warehouse</th><th className="p-2">On hand</th><th className="p-2">Reserved</th><th className="p-2">Available</th></tr></thead><tbody className="divide-y">{liveBalances.data.items.map((item) => <tr key={`${item.productId}:${item.warehouseId}`}><td className="p-2">{item.product?.sku ?? item.productId} · {item.product?.name ?? "Product"}</td><td className="p-2">{item.warehouse?.name ?? item.warehouseId}</td><td className="p-2">{item.quantity}</td><td className="p-2">{item.reservedQuantity}</td><td className="p-2 font-semibold">{item.availableQuantity}</td></tr>)}</tbody></table></div> : null}
      </section>
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">Reservation and inventory tables below use browser-only demo fixtures. The organization-scoped API data above is authoritative.</div>
      {releaseError ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{releaseError}</p> : null}
      {releaseSuccess ? <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{releaseSuccess}</p> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="Active Reservations"
          value={String(reservations.filter((r) => r.status === "Active").length)}
          icon={BookmarkCheck}
          subtitle={`${activeUnits} units held for orders`}
        />
        <KpiCard
          title="Fulfilled Reservations"
          value={String(reservations.filter((r) => r.status === "Fulfilled").length)}
          icon={BookmarkCheck}
          subtitle="Dispatched to customers"
        />
        <KpiCard
          title="Released / Cancelled"
          value={String(
            reservations.filter(
              (r) => r.status === "Released" || r.status === "Cancelled"
            ).length
          )}
          icon={Unlock}
          subtitle="Returned to available pool"
        />
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTab("reservations")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === "reservations"
                ? "bg-[#3C2A21] text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
                : "bg-[#FAF8F2] text-[#6E5D53] hover:bg-[#EFEBD6]"
            }`}
          >
            Reservation History ({reservations.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("availability")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === "availability"
                ? "bg-[#3C2A21] text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
                : "bg-[#FAF8F2] text-[#6E5D53] hover:bg-[#EFEBD6]"
            }`}
          >
            Available vs Reserved Stock
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === "reservations" && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-1.5 text-xs font-medium text-[#1A120B]"
            >
              <option value="all">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Fulfilled">Fulfilled</option>
              <option value="Released">Released</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          )}
          <div className="relative min-w-[210px]">
            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A735D]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order, SKU, or product..."
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-1.5 pr-3 pl-9 text-xs text-[#1A120B] outline-none"
            />
          </div>
        </div>
      </div>

      {tab === "reservations" ? (
        <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
          {filteredReservations.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title="No reservations found"
                description="Try clearing your search or status filter."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Reservation ID</th>
                    <th className="px-4 py-3 font-semibold">Order</th>
                    <th className="px-4 py-3 font-semibold">Product</th>
                    <th className="px-4 py-3 font-semibold">Warehouse</th>
                    <th className="px-4 py-3 font-semibold text-right">Reserved Qty</th>
                    <th className="px-4 py-3 font-semibold">Dates</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5CEA3]/40 dark:divide-[#4A382C]/60">
                  {filteredReservations.map((r) => (
                    <tr key={r.id} className="hover:bg-[#FAF8F2] dark:hover:bg-[#2B2019]">
                      <td className="px-4 py-3 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                        {r.reservationNumber}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/dashboard/sales-manager/orders/${r.orderId}`}
                          className="font-semibold text-[#3C2A21] hover:underline dark:text-[#D5CEA3]"
                        >
                          {r.orderNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#1A120B] dark:text-[#F8F5ED]">
                          {getProductName(r.productId)}
                        </div>
                        <div className="text-[11px] text-[#6E5D53]">
                          {getProductSku(r.productId)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#6E5D53]">
                        {getWarehouseName(r.warehouseId)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {r.reservedQty}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[#6E5D53]">
                        <div>Res: {r.reservationDate}</div>
                        <div>Exp: {r.expirationDate}</div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {r.status === "Active" && permissions.canReleaseReservations ? (
                          <button
                            type="button"
                            onClick={() => setReleaseTarget(r)}
                            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2.5 py-1 text-[11px] font-semibold text-[#3C2A21] hover:bg-[#EFEBD6]"
                          >
                            Release
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#6E5D53]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold text-right">Physical On-Hand</th>
                  <th className="px-4 py-3 font-semibold text-right">Reserved</th>
                  <th className="px-4 py-3 font-semibold text-right">Non-Sellable</th>
                  <th className="px-4 py-3 font-semibold text-right">Eligible Available</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40 dark:divide-[#4A382C]/60">
                {filteredBalances.slice(0, 16).map((b) => {
                  const nonSellable = b.damagedQty + b.quarantinedQty + b.expiredQty;
                  const eligible = computeEligibleAvailableStock(b);
                  return (
                    <tr key={b.id} className="hover:bg-[#FAF8F2] dark:hover:bg-[#2B2019]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                          {getProductName(b.productId)}
                        </div>
                        <div className="text-[11px] text-[#6E5D53]">
                          {getProductSku(b.productId)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#6E5D53]">
                        {getWarehouseName(b.warehouseId)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium">{b.onHandQty}</td>
                      <td className="px-4 py-3 text-right text-amber-700 font-medium">
                        {b.reservedQty}
                      </td>
                      <td className="px-4 py-3 text-right text-[#6E5D53]">
                        {nonSellable}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-700">
                        {eligible}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(releaseTarget)}
        title="Release Stock Reservation"
        description={
          releaseTarget
            ? `Release ${releaseTarget.reservationNumber} (${releaseTarget.orderNumber})? Unfulfilled reserved units will return to eligible available stock.`
            : ""
        }
        confirmLabel="Release Reservation"
        onConfirm={async () => {
          if (releaseTarget) {
            setReleaseError(null);
            setReleaseSuccess(null);
            setReleaseError("This reservation is a demo fixture and was not changed. Release persistent reservations from the live table above.");
            setReleaseTarget(null);
          }
        }}
        onClose={() => setReleaseTarget(null)}
      />
    </div>
  );
}
