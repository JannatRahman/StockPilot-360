"use client";

import React, { useMemo, useState } from "react";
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

export default function StockReservationsPage() {
  const organization = useOrganization();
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
        badge={`${reservations.length} Records`}
      />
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
            try {
              await apiRequest(`/api/v1/reservations?orderId=${encodeURIComponent(releaseTarget.orderId)}`, { method: "DELETE", headers: { "x-organization-id": organization.organizationId ?? "" } });
              setReleaseSuccess(`Reservation released for ${releaseTarget.orderNumber}.`);
            } catch (error) {
              setReleaseError(error instanceof Error ? error.message : "Unable to release reservation.");
            }
            setReleaseTarget(null);
          }
        }}
        onClose={() => setReleaseTarget(null)}
      />
    </div>
  );
}
