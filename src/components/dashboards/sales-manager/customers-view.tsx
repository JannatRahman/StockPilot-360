"use client";

import { useMemo, useState } from "react";
import { IconUsers } from "@/components/modules/sales/icons";
import {
  EmptyState,
  KpiCard,
  PageHeader,
  PanelCard,
  SearchInput,
  StatusBadge,
} from "@/components/modules/finance/ui";
import { useSales } from "@/components/modules/sales/sales-context";
import { formatBDT, formatDateShort, formatNumber } from "@/lib/formatters";

export function CustomersView() {
  const { orders } = useSales();
  const [search, setSearch] = useState("");

  const customers = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        email: string;
        orderCount: number;
        totalRevenue: number;
        totalUnits: number;
        backorderUnits: number;
        lastOrderDate: string;
      }
    >();

    for (const order of orders) {
      const existing = map.get(order.customerName);
      const revenue = order.status === "CANCELLED" ? 0 : order.quantity * order.unitPrice;
      if (existing) {
        existing.orderCount += 1;
        existing.totalRevenue += revenue;
        existing.totalUnits += order.quantity;
        existing.backorderUnits += order.backorderQty;
        if (order.createdAt > existing.lastOrderDate) {
          existing.lastOrderDate = order.createdAt;
        }
      } else {
        map.set(order.customerName, {
          name: order.customerName,
          email: order.customerEmail,
          orderCount: 1,
          totalRevenue: revenue,
          totalUnits: order.quantity,
          backorderUnits: order.backorderQty,
          lastOrderDate: order.createdAt,
        });
      }
    }

    const q = search.trim().toLowerCase();
    return Array.from(map.values())
      .filter(
        (c) =>
          q.length === 0 ||
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q),
      )
      .sort((a, b) => b.totalRevenue - a.totalRevenue);
  }, [orders, search]);

  const totalRevenue = customers.reduce((s, c) => s + c.totalRevenue, 0);
  const withBackorders = customers.filter((c) => c.backorderUnits > 0).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account Directory"
        title="Customers"
        description="View active B2B accounts, order frequency, revenue contribution, and open backorder balances."
      />

      <section className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Active Customers"
          value={String(customers.length)}
          sublabel="Derived from sales orders"
          tone="primary"
          icon={<IconUsers className="size-4" />}
        />
        <KpiCard
          label="Total Order Value"
          value={formatBDT(totalRevenue)}
          sublabel="Excluding cancelled orders"
          tone="positive"
        />
        <KpiCard
          label="Accounts w/ Backorders"
          value={String(withBackorders)}
          sublabel="Pending partial shipments"
          tone={withBackorders > 0 ? "warning" : "positive"}
        />
      </section>

      <PanelCard
        title="Customer Accounts"
        subtitle="Sorted by cumulative order value (BDT)"
        actions={
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search customer or email..."
            ariaLabel="Search customers"
            className="w-full sm:w-64"
          />
        }
      >
        {customers.length === 0 ? (
          <EmptyState
            title="No customers match your search"
            description="Try clearing the search query to inspect customer accounts."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="px-4 py-3 text-right">Units</th>
                  <th className="px-4 py-3 text-right">Backorder</th>
                  <th className="px-4 py-3">Last Order</th>
                  <th className="px-4 py-3 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                {customers.map((c) => (
                  <tr key={c.name} className="hover:bg-[#f7f8f5]/80 dark:hover:bg-[#192621]/60">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                        {c.name}
                      </p>
                      <p className="text-xs text-[#697870] dark:text-[#91a59b]">{c.email}</p>
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums">{c.orderCount}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums">
                      {formatNumber(c.totalUnits)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {c.backorderUnits > 0 ? (
                        <StatusBadge variant="warning">
                          {formatNumber(c.backorderUnits)}
                        </StatusBadge>
                      ) : (
                        <span className="text-xs text-[#78867f]">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#5a6962] dark:text-[#9db0a7]">
                      {formatDateShort(c.lastOrderDate)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#174d3b] dark:text-[#5cb88a]">
                      {formatBDT(c.totalRevenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PanelCard>
    </div>
  );
}
