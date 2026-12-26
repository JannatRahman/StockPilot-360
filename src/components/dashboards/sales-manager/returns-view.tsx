"use client";

import { useMemo, useState } from "react";
import { IconRotateCcw } from "@/components/modules/sales/icons";
import {
  EmptyState,
  FilterSelect,
  KpiCard,
  PageHeader,
  PanelCard,
  SearchInput,
  StatusBadge,
} from "@/components/modules/finance/ui";
import { useSales } from "@/components/modules/sales/sales-context";
import { formatDateShort } from "@/lib/formatters";

export function ReturnsView() {
  const { returns } = useSales();
  const [search, setSearch] = useState("");
  const [conditionFilter, setConditionFilter] = useState("ALL");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return returns.filter((ret) => {
      const matchCond =
        conditionFilter === "ALL" || ret.condition === conditionFilter;
      const matchQ =
        q.length === 0 ||
        ret.returnNo.toLowerCase().includes(q) ||
        ret.orderNo.toLowerCase().includes(q) ||
        ret.customerName.toLowerCase().includes(q) ||
        ret.productName.toLowerCase().includes(q);
      return matchCond && matchQ;
    });
  }, [returns, search, conditionFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Reverse Logistics"
        title="Sales Returns"
        description="Track customer returns, inspect item condition, and separate restockable units from damaged or expired stock."
      />

      <section className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total Return Requests"
          value={String(returns.length)}
          sublabel="Active & resolved cases"
          tone="primary"
          icon={<IconRotateCcw className="size-4" />}
        />
        <KpiCard
          label="Returned Units"
          value={String(returns.reduce((s, r) => s + r.quantity, 0))}
          sublabel="Across all warehouses"
          tone="neutral"
        />
        <KpiCard
          label="Expired / Damaged Units"
          value={String(
            returns
              .filter((r) => r.condition !== "RESTOCKABLE")
              .reduce((s, r) => s + r.quantity, 0),
          )}
          sublabel="Quarantined from sales stock"
          tone="danger"
        />
      </section>

      <PanelCard
        title="Return Inspection Ledger"
        subtitle="Non-restockable items are excluded from Available inventory"
        actions={
          <>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search return #, customer..."
              ariaLabel="Search returns"
              className="w-full sm:w-56"
            />
            <FilterSelect
              ariaLabel="Filter by return condition"
              value={conditionFilter}
              onChange={setConditionFilter}
              options={[
                { value: "ALL", label: "All Conditions" },
                { value: "RESTOCKABLE", label: "Restockable" },
                { value: "DAMAGED", label: "Damaged" },
                { value: "EXPIRED", label: "Expired" },
              ]}
            />
          </>
        }
      >
        {filtered.length === 0 ? (
          <EmptyState
            title="No sales returns found"
            description="Adjust search or condition filters to inspect return records."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                  <th className="px-5 py-3">Return / Order</th>
                  <th className="px-4 py-3">Customer / Product</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3">Condition</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Requested</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                {filtered.map((ret) => (
                  <tr key={ret.id} className="hover:bg-[#f7f8f5]/80 dark:hover:bg-[#192621]/60">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold">{ret.returnNo}</p>
                      <p className="text-xs text-[#697870] dark:text-[#91a59b]">{ret.orderNo}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-[#17231f] dark:text-[#e8f0ec]">
                        {ret.customerName}
                      </p>
                      <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                        {ret.productName} · {ret.reason}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums">{ret.quantity}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge
                        variant={
                          ret.condition === "RESTOCKABLE"
                            ? "success"
                            : ret.condition === "EXPIRED"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {ret.condition}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge
                        variant={ret.status === "REFUNDED" ? "success" : "info"}
                      >
                        {ret.status}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#5a6962] dark:text-[#9db0a7]">
                      {formatDateShort(ret.requestedDate)}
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
