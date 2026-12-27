"use client";

import { useMemo, useState } from "react";
import { IconTruck } from "@/components/modules/sales/icons";
import {
  EmptyState,
  FilterSelect,
  KpiCard,
  PageHeader,
  PanelCard,
  SearchInput,
  StatusBadge,
} from "@/components/modules/finance/ui";
import {
  getBatchExpiryStatus,
  getOrderStatusBadgeVariant,
  getOrderStatusLabel,
  ORDER_WORKFLOW,
  SALES_REFERENCE_DATE,
} from "@/components/modules/sales/helpers";
import { DispatchOrderModal } from "@/components/modules/sales/modals";
import { useSales } from "@/components/modules/sales/sales-context";
import { formatDateShort, formatNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { SalesOrder } from "@/types/sales";

export function FulfillmentView() {
  const {
    orders,
    batches,
    reserveOrder,
    packOrder,
    markDelivered,
    dispatchPartial,
  } = useSales();

  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("ALL");
  const [dispatchTarget, setDispatchTarget] = useState<SalesOrder | null>(null);

  const fulfillmentOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (o.status === "CANCELLED") return false;
      const matchStage = stageFilter === "ALL" || o.status === stageFilter;
      const matchQ =
        q.length === 0 ||
        o.orderNo.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.productName.toLowerCase().includes(q);
      return matchStage && matchQ;
    });
  }, [orders, search, stageFilter]);

  const packedCount = orders.filter((o) => o.status === "PACKED").length;
  const backorderOrders = orders.filter((o) => o.backorderQty > 0).length;
  const expiredBatchCount = batches.filter(
    (b) => getBatchExpiryStatus(b.expiryDate, SALES_REFERENCE_DATE).status === "EXPIRED",
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Outbound Operations"
        title="Fulfillment & Partial Dispatch"
        description="Advance orders across Pending → Reserved → Packed → Dispatched → Delivered, dispatch partial quantities, and block expired stock batches."
      />

      <section className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Ready to Dispatch (Packed)"
          value={String(packedCount)}
          sublabel="Batches awaiting outbound scan"
          tone="primary"
          icon={<IconTruck className="size-4" />}
        />
        <KpiCard
          label="Partial / Backorder Orders"
          value={String(backorderOrders)}
          sublabel="Open remaining balance to ship"
          tone={backorderOrders > 0 ? "warning" : "positive"}
        />
        <KpiCard
          label="Expired Batches Blocked"
          value={String(expiredBatchCount)}
          sublabel="Dispatch guard enforced"
          tone={expiredBatchCount > 0 ? "danger" : "positive"}
        />
      </section>

      <PanelCard>
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search order, customer, or product..."
            ariaLabel="Search fulfillment orders"
            className="w-full sm:max-w-sm"
          />
          <FilterSelect
            ariaLabel="Filter by workflow stage"
            value={stageFilter}
            onChange={setStageFilter}
            options={[
              { value: "ALL", label: "All Workflow Stages" },
              { value: "PENDING", label: "Pending" },
              { value: "RESERVED", label: "Reserved" },
              { value: "PACKED", label: "Packed" },
              { value: "DISPATCHED", label: "Dispatched" },
              { value: "DELIVERED", label: "Delivered" },
            ]}
          />
        </div>
      </PanelCard>

      {fulfillmentOrders.length === 0 ? (
        <PanelCard>
          <EmptyState
            title="No fulfillment orders match"
            description="Clear filters to view orders across the dispatch workflow."
          />
        </PanelCard>
      ) : (
        <div className="space-y-4">
          {fulfillmentOrders.map((order) => {
            const activeIndex = ORDER_WORKFLOW.indexOf(order.status);
            const pct =
              order.quantity > 0
                ? Math.round((order.dispatchedQty / order.quantity) * 100)
                : 0;
            return (
              <PanelCard key={order.id}>
                <div className="space-y-4 p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                          {order.orderNo}
                        </h2>
                        <StatusBadge variant={getOrderStatusBadgeVariant(order.status)}>
                          {getOrderStatusLabel(order.status)}
                        </StatusBadge>
                        {order.backorderQty > 0 ? (
                          <StatusBadge variant="warning">
                            Backorder: {formatNumber(order.backorderQty)} {order.unit}
                          </StatusBadge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-[#697870] dark:text-[#91a59b]">
                        {order.customerName} · {order.productName} ({order.warehouseName})
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {order.status === "PENDING" ? (
                        <button
                          type="button"
                          onClick={() => reserveOrder(order.id)}
                          className="rounded-xl bg-[#174d3b] px-3.5 py-2 text-xs font-semibold text-white dark:bg-[#2f8c6a]"
                        >
                          Reserve Stock
                        </button>
                      ) : null}
                      {order.status === "RESERVED" ? (
                        <button
                          type="button"
                          onClick={() => packOrder(order.id)}
                          className="rounded-xl bg-[#174d3b] px-3.5 py-2 text-xs font-semibold text-white dark:bg-[#2f8c6a]"
                        >
                          Mark Packed
                        </button>
                      ) : null}
                      {order.status === "PACKED" ||
                      (order.status === "DISPATCHED" && order.backorderQty > 0) ? (
                        <button
                          type="button"
                          onClick={() => setDispatchTarget(order)}
                          className="rounded-xl bg-[#174d3b] px-3.5 py-2 text-xs font-semibold text-white dark:bg-[#2f8c6a]"
                        >
                          {order.dispatchedQty > 0
                            ? "Dispatch Backorder"
                            : "Dispatch / Partial"}
                        </button>
                      ) : null}
                      {order.status === "DISPATCHED" && order.backorderQty === 0 ? (
                        <button
                          type="button"
                          onClick={() => markDelivered(order.id)}
                          className="rounded-xl bg-[#175e3c] px-3.5 py-2 text-xs font-semibold text-white"
                        >
                          Mark Delivered
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Stepper */}
                  <div className="flex flex-wrap items-center gap-2">
                    {ORDER_WORKFLOW.map((step, idx) => (
                      <div key={step} className="flex items-center gap-2">
                        <span
                          className={cn(
                            "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                            idx <= activeIndex
                              ? "border-[#174d3b] bg-[#174d3b] text-white dark:border-[#2f8c6a] dark:bg-[#2f8c6a]"
                              : "border-[#e5eae5] text-[#78867f] dark:border-[#24352e] dark:text-[#788c83]",
                          )}
                        >
                          {idx + 1}. {getOrderStatusLabel(step)}
                        </span>
                        {idx < ORDER_WORKFLOW.length - 1 ? (
                          <span className="text-xs text-[#9aa49e]">→</span>
                        ) : null}
                      </div>
                    ))}
                  </div>

                  {/* Fulfillment Progress */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between text-xs text-[#5a6962] tabular-nums dark:text-[#9db0a7]">
                      <span>
                        Dispatched: <strong>{order.dispatchedQty}</strong> /{" "}
                        {order.quantity} {order.unit} ({pct}%)
                      </span>
                      <span>
                        Reserved: {order.reservedQty} · Backorder: {order.backorderQty}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#edf1ec] dark:bg-[#1d2c26]">
                      <div
                        className="h-full rounded-full bg-[#174d3b] transition-all dark:bg-[#5cb88a]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {order.dispatches.length > 0 ? (
                    <div className="rounded-xl border border-[#edf0ed] bg-[#fbfcfa] p-3 text-xs dark:border-[#1d2c26] dark:bg-[#192621]">
                      <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                        Dispatch History
                      </p>
                      <ul className="mt-1.5 space-y-1 text-[#5a6962] dark:text-[#9db0a7]">
                        {order.dispatches.map((dsp) => (
                          <li key={dsp.id} className="flex flex-wrap justify-between gap-2">
                            <span>
                              <strong>{dsp.dispatchCode}</strong> · {dsp.quantity} {order.unit}{" "}
                              from batch <span className="font-mono">{dsp.batchCode}</span>
                            </span>
                            <span>
                              {formatDateShort(dsp.dispatchedAt)} · {dsp.dispatchedBy}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </PanelCard>
            );
          })}
        </div>
      )}

      <DispatchOrderModal
        key={dispatchTarget?.id ?? "closed"}
        order={dispatchTarget}
        batches={batches}
        onClose={() => setDispatchTarget(null)}
        onConfirmDispatch={dispatchPartial}
      />
    </div>
  );
}
