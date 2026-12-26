"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Eye, Plus, Search, ShoppingBag } from "lucide-react";
import { useSales } from "@/components/dashboards/sales-manager/SalesContext";
import {
  EmptyState,
  KpiCard,
  PageHeader,
  PaginationControls,
  StatusBadge,
} from "@/components/dashboards/super-admin/ui";
import {
  computeOrderTotalUnits,
  computeOrderTotalsCents,
  formatCents,
} from "@/lib/sales-manager/calculations";

const PAGE_SIZE = 6;

export default function SalesOrdersPage() {
  const { orders, getCustomerName, getWarehouseName } = useSales();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "amount">("newest");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (
        q &&
        !o.orderNumber.toLowerCase().includes(q) &&
        !getCustomerName(o.customerId).toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === "amount") {
        return (
          computeOrderTotalsCents(b).grandTotalCents -
          computeOrderTotalsCents(a).grandTotalCents
        );
      }
      return b.orderDate.localeCompare(a.orderDate);
    });
    return list;
  }, [orders, search, statusFilter, sortBy, getCustomerName]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Orders"
        description="Create customer orders, verify stock availability, and track reservation & fulfillment statuses."
        badge={`${orders.length} Orders`}
        actions={
          <Link
            href="/dashboard/sales-manager/orders/create"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#3C2A21] px-3.5 py-2 text-xs font-semibold text-[#E5E5CB] hover:bg-[#1A120B] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Sales Order
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="Pending / Draft"
          value={String(
            orders.filter(
              (o) => o.status === "Pending Confirmation" || o.status === "Draft"
            ).length
          )}
          icon={ShoppingBag}
          subtitle="Awaiting confirmation"
        />
        <KpiCard
          title="Reserved / In Fulfillment"
          value={String(
            orders.filter(
              (o) =>
                o.status === "Reserved" ||
                o.status === "Processing" ||
                o.status === "Partially Fulfilled"
            ).length
          )}
          icon={ShoppingBag}
          subtitle="Stock allocated"
        />
        <KpiCard
          title="Dispatched"
          value={String(orders.filter((o) => o.status === "Dispatched").length)}
          icon={ShoppingBag}
          subtitle="Completed shipments"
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
            placeholder="Search order # or customer..."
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
          <option value="Draft">Draft</option>
          <option value="Pending Confirmation">Pending Confirmation</option>
          <option value="Reserved">Reserved</option>
          <option value="Partially Fulfilled">Partially Fulfilled</option>
          <option value="Dispatched">Dispatched</option>
          <option value="Cancelled">Cancelled</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "newest" | "amount")}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
        >
          <option value="newest">Sort: Newest Date</option>
          <option value="amount">Sort: Highest Amount</option>
        </select>
      </div>

      {/* Table */}
      <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
        {paged.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No matching sales orders"
              description="Adjust your filters or create a new sales order."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#BDB5AA]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Order ID</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold text-right">Units</th>
                  <th className="px-4 py-3 font-semibold text-right">Amount</th>
                  <th className="px-4 py-3 font-semibold">Reservation</th>
                  <th className="px-4 py-3 font-semibold">Fulfillment</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40 dark:divide-[#4A382C]/60">
                {paged.map((o) => (
                  <tr key={o.id} className="hover:bg-[#FAF8F2] dark:hover:bg-[#2B2019]">
                    <td className="px-4 py-3 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                      <div>{o.orderNumber}</div>
                      <div className="text-[11px] font-normal text-[#6E5D53]">
                        {o.orderDate}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#1A120B] dark:text-[#E5E5CB]">
                      {getCustomerName(o.customerId)}
                    </td>
                    <td className="px-4 py-3 text-[#6E5D53] dark:text-[#BDB5AA]">
                      {getWarehouseName(o.warehouseId)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {computeOrderTotalUnits(o)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                      {formatCents(computeOrderTotalsCents(o).grandTotalCents)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={o.reservationStatus} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={o.fulfillmentStatus} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/dashboard/sales-manager/orders/${o.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2.5 py-1 text-[11px] font-semibold text-[#3C2A21] hover:bg-[#EFEBD6] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#D5CEA3]"
                      >
                        <Eye className="h-3 w-3" />
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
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
    </div>
  );
}
