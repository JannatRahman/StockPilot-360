"use client";

import { useMemo, useState } from "react";
import {
  IconAlertTriangle,
  IconPlus,
  IconX,
} from "@/components/modules/finance/icons";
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
  getOrderStatusBadgeVariant,
  getOrderStatusLabel,
} from "@/components/modules/sales/helpers";
import {
  ConfirmActionModal,
  DispatchOrderModal,
} from "@/components/modules/sales/modals";
import { useSales } from "@/components/modules/sales/sales-context";
import { formatBDT, formatDateShort, formatNumber } from "@/lib/formatters";
import type { OversellPolicy, SalesOrder } from "@/types/sales";

const PAGE_SIZE = 5;

export function SalesOrdersView() {
  const {
    orders,
    stock,
    batches,
    createOrder,
    reserveOrder,
    packOrder,
    markDelivered,
    cancelOrder,
    dispatchPartial,
  } = useSales();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  // Create order modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [selectedProductId, setSelectedProductId] = useState(stock[0]?.id ?? "");
  const [quantity, setQuantity] = useState<number>(20);
  const [unitPrice, setUnitPrice] = useState<number>(stock[0]?.unitPrice ?? 0);
  const [oversellPolicy, setOversellPolicy] =
    useState<OversellPolicy>("STRICT_BLOCK");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  // Action modals
  const [cancelTarget, setCancelTarget] = useState<SalesOrder | null>(null);
  const [dispatchTarget, setDispatchTarget] = useState<SalesOrder | null>(null);

  const selectedProduct =
    stock.find((item) => item.id === selectedProductId) ?? stock[0];

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      const matchStatus =
        statusFilter === "ALL" || order.status === statusFilter;
      const matchQuery =
        query.length === 0 ||
        order.orderNo.toLowerCase().includes(query) ||
        order.customerName.toLowerCase().includes(query) ||
        order.productName.toLowerCase().includes(query) ||
        order.productSku.toLowerCase().includes(query) ||
        order.warehouseName.toLowerCase().includes(query);
      return matchStatus && matchQuery;
    });
  }, [orders, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedOrders = useMemo(
    () =>
      filteredOrders.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredOrders, safePage],
  );

  const stats = useMemo(() => {
    const openBackorders = orders.reduce((s, o) => s + o.backorderQty, 0);
    const reservedTotal = orders.reduce((s, o) => s + o.reservedQty, 0);
    const orderValue = filteredOrders.reduce(
      (s, o) => s + o.quantity * o.unitPrice,
      0,
    );
    return { openBackorders, reservedTotal, orderValue };
  }, [orders, filteredOrders]);

  const openCreateModal = () => {
    const first = stock[0];
    setCustomerName("");
    setCustomerEmail("");
    setSelectedProductId(first?.id ?? "");
    setQuantity(20);
    setUnitPrice(first?.unitPrice ?? 0);
    setOversellPolicy("STRICT_BLOCK");
    setNotes("");
    setFormError(null);
    setCreateOpen(true);
  };

  const handleProductChange = (productId: string) => {
    setSelectedProductId(productId);
    const found = stock.find((s) => s.id === productId);
    if (found) setUnitPrice(found.unitPrice);
    setFormError(null);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const result = createOrder({
      customerName,
      customerEmail,
      productId: selectedProductId,
      quantity,
      unitPrice,
      oversellPolicy,
      notes,
    });
    if (!result.ok) {
      setFormError(result.error ?? "Unable to create order.");
      return;
    }
    setCreateOpen(false);
    setPage(1);
  };

  const isExceedingStock =
    selectedProduct ? quantity > selectedProduct.availableQty : false;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Order Management"
        title="Sales Orders"
        description="Create sales orders with real-time stock reservation, overselling protection, partial dispatch, and confirmation safeguards."
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-[#174d3b] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#103d2e] dark:bg-[#2f8c6a] dark:hover:bg-[#3ca37c]"
          >
            <IconPlus className="size-4" />
            Create Sales Order
          </button>
        }
      />

      <section className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Matching Order Value"
          value={formatBDT(stats.orderValue)}
          sublabel={`${filteredOrders.length} orders shown`}
          tone="primary"
        />
        <KpiCard
          label="Units Reserved"
          value={formatNumber(stats.reservedTotal)}
          sublabel="Held from available inventory"
          tone="neutral"
        />
        <KpiCard
          label="Open Backorders"
          value={formatNumber(stats.openBackorders)}
          sublabel="Pending future dispatch"
          tone={stats.openBackorders > 0 ? "warning" : "positive"}
        />
      </section>

      <PanelCard>
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search order #, customer, SKU, warehouse..."
            ariaLabel="Search sales orders"
            className="w-full sm:max-w-sm"
          />
          <FilterSelect
            ariaLabel="Filter orders by status"
            value={statusFilter}
            onChange={(value) => {
              setStatusFilter(value);
              setPage(1);
            }}
            options={[
              { value: "ALL", label: "All Statuses" },
              { value: "PENDING", label: "Pending" },
              { value: "RESERVED", label: "Reserved" },
              { value: "PACKED", label: "Packed" },
              { value: "DISPATCHED", label: "Dispatched" },
              { value: "DELIVERED", label: "Delivered" },
              { value: "CANCELLED", label: "Cancelled" },
            ]}
          />
        </div>
      </PanelCard>

      <PanelCard
        title="Orders Ledger"
        subtitle="Workflow: Pending → Reserved → Packed → Dispatched → Delivered"
      >
        {paginatedOrders.length === 0 ? (
          <EmptyState
            title="No sales orders found"
            description="Adjust search or status filters, or create a new sales order."
            action={
              <button
                type="button"
                onClick={openCreateModal}
                className="rounded-xl bg-[#174d3b] px-4 py-2 text-xs font-semibold text-white dark:bg-[#2f8c6a]"
              >
                Create Sales Order
              </button>
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[980px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                    <th className="px-5 py-3">Order / Customer</th>
                    <th className="px-4 py-3">Product / Warehouse</th>
                    <th className="px-4 py-3 text-right">Ordered</th>
                    <th className="px-4 py-3 text-right">Dispatched</th>
                    <th className="px-4 py-3 text-right">Backorder</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                  {paginatedOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="transition hover:bg-[#f7f8f5]/80 dark:hover:bg-[#192621]/60"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                          {order.orderNo}
                        </p>
                        <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                          {order.customerName} · {formatDateShort(order.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#17231f] dark:text-[#e8f0ec]">
                          {order.productName}
                        </p>
                        <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                          {order.productSku} · {order.warehouseName}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        {formatNumber(order.quantity)}{" "}
                        <span className="text-[11px] text-[#78867f]">{order.unit}</span>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#174d3b] font-semibold dark:text-[#5cb88a]">
                        {formatNumber(order.dispatchedQty)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        {order.backorderQty > 0 ? (
                          <StatusBadge variant="warning">
                            {formatNumber(order.backorderQty)} BO
                          </StatusBadge>
                        ) : (
                          <span className="text-xs text-[#78867f]">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums">
                        {formatBDT(order.quantity * order.unitPrice)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge variant={getOrderStatusBadgeVariant(order.status)}>
                          {getOrderStatusLabel(order.status)}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {order.status === "PENDING" ? (
                            <button
                              type="button"
                              onClick={() => reserveOrder(order.id)}
                              className="rounded-lg bg-[#174d3b] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#103d2e] dark:bg-[#2f8c6a]"
                            >
                              Reserve
                            </button>
                          ) : null}
                          {order.status === "RESERVED" ? (
                            <button
                              type="button"
                              onClick={() => packOrder(order.id)}
                              className="rounded-lg bg-[#174d3b] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#103d2e] dark:bg-[#2f8c6a]"
                            >
                              Pack
                            </button>
                          ) : null}
                          {(order.status === "PACKED" ||
                            (order.status === "DISPATCHED" && order.backorderQty > 0)) ? (
                            <button
                              type="button"
                              onClick={() => setDispatchTarget(order)}
                              className="rounded-lg bg-[#174d3b] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#103d2e] dark:bg-[#2f8c6a]"
                            >
                              Dispatch
                            </button>
                          ) : null}
                          {order.status === "DISPATCHED" && order.backorderQty === 0 ? (
                            <button
                              type="button"
                              onClick={() => markDelivered(order.id)}
                              className="rounded-lg bg-[#175e3c] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#134c30]"
                            >
                              Deliver
                            </button>
                          ) : null}
                          {order.status !== "CANCELLED" &&
                          order.status !== "DELIVERED" &&
                          order.dispatchedQty === 0 ? (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(order)}
                              className="rounded-lg border border-[#f3cdc9] px-2.5 py-1 text-xs font-semibold text-[#a6261c] hover:bg-[#fef1f0] dark:border-[#572622] dark:text-[#f5978f] dark:hover:bg-[#311614]"
                            >
                              Cancel
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26] md:hidden">
              {paginatedOrders.map((order) => (
                <article key={order.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{order.orderNo}</p>
                      <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                        {order.customerName} · {order.productName}
                      </p>
                    </div>
                    <StatusBadge variant={getOrderStatusBadgeVariant(order.status)}>
                      {getOrderStatusLabel(order.status)}
                    </StatusBadge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-lg bg-[#f7f8f5] p-2 dark:bg-[#192621]">
                      <span className="block text-[#697870]">Qty</span>
                      <span className="font-semibold tabular-nums">{order.quantity}</span>
                    </div>
                    <div className="rounded-lg bg-[#edf5ef] p-2 dark:bg-[#173329]">
                      <span className="block text-[#436455]">Dispatched</span>
                      <span className="font-semibold tabular-nums">{order.dispatchedQty}</span>
                    </div>
                    <div className="rounded-lg bg-[#fef9ec] p-2 dark:bg-[#2c220e]">
                      <span className="block text-[#946209]">Backorder</span>
                      <span className="font-semibold tabular-nums">{order.backorderQty}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {order.status === "PACKED" ||
                    (order.status === "DISPATCHED" && order.backorderQty > 0) ? (
                      <button
                        type="button"
                        onClick={() => setDispatchTarget(order)}
                        className="flex-1 rounded-xl bg-[#174d3b] py-2 text-xs font-semibold text-white dark:bg-[#2f8c6a]"
                      >
                        Dispatch / Partial
                      </button>
                    ) : null}
                    {order.status !== "CANCELLED" &&
                    order.status !== "DELIVERED" &&
                    order.dispatchedQty === 0 ? (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(order)}
                        className="rounded-xl border border-[#f3cdc9] px-3 py-2 text-xs font-semibold text-[#a6261c] dark:border-[#572622] dark:text-[#f5978f]"
                      >
                        Cancel
                      </button>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#edf0ed] px-5 py-3.5 text-xs text-[#5a6962] dark:border-[#1d2c26] dark:text-[#9db0a7]">
              <span>
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredOrders.length)} of{" "}
                {filteredOrders.length} orders
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-[#e5eae5] px-3 py-1.5 font-medium disabled:opacity-40 dark:border-[#24352e]"
                >
                  Previous
                </button>
                <span className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-[#e5eae5] px-3 py-1.5 font-medium disabled:opacity-40 dark:border-[#24352e]"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </PanelCard>

      {/* Create Sales Order Modal */}
      {createOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-order-title"
        >
          <button
            type="button"
            aria-label="Close modal"
            className="absolute inset-0 bg-[#0d1512]/50 backdrop-blur-[2px]"
            onClick={() => setCreateOpen(false)}
          />
          <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#e5eae5] bg-white p-6 shadow-2xl dark:border-[#24352e] dark:bg-[#141f1b]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="create-order-title"
                  className="text-lg font-semibold text-[#17231f] dark:text-[#e8f0ec]"
                >
                  Create Sales Order
                </h2>
                <p className="mt-1 text-xs text-[#697870] dark:text-[#91a59b]">
                  Confirmed quantity moves automatically from Available → Reserved.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close"
                className="grid size-8 place-items-center rounded-lg border border-[#e5eae5] dark:border-[#24352e]"
              >
                <IconX className="size-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-5 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Delta Retail Chain"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm dark:border-[#24352e] dark:bg-[#192621]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                    Customer Email
                  </label>
                  <input
                    type="email"
                    placeholder="orders@company.bd"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm dark:border-[#24352e] dark:bg-[#192621]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                  Product &amp; Warehouse
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => handleProductChange(e.target.value)}
                  className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm dark:border-[#24352e] dark:bg-[#192621]"
                >
                  {stock.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} — {item.warehouseName} (Avail: {item.availableQty}{" "}
                      {item.unit})
                    </option>
                  ))}
                </select>
                {selectedProduct ? (
                  <p className="mt-1.5 text-xs text-[#697870] dark:text-[#91a59b]">
                    Available:{" "}
                    <strong className="text-[#174d3b] dark:text-[#5cb88a]">
                      {selectedProduct.availableQty} {selectedProduct.unit}
                    </strong>{" "}
                    · Already Reserved: {selectedProduct.reservedQty}{" "}
                    {selectedProduct.unit}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                    Quantity ({selectedProduct?.unit ?? "units"})
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={quantity}
                    onChange={(e) => {
                      setQuantity(Math.max(1, Math.floor(Number(e.target.value))));
                      setFormError(null);
                    }}
                    className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm font-semibold tabular-nums dark:border-[#24352e] dark:bg-[#192621]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                    Unit Price (৳)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    value={unitPrice}
                    onChange={(e) =>
                      setUnitPrice(Math.max(0, Number(e.target.value)))
                    }
                    className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm font-semibold tabular-nums dark:border-[#24352e] dark:bg-[#192621]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                  Overselling Protection Policy
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setOversellPolicy("STRICT_BLOCK");
                      setFormError(null);
                    }}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      oversellPolicy === "STRICT_BLOCK"
                        ? "border-[#174d3b] bg-[#edf5ef] font-semibold text-[#174d3b] dark:border-[#5cb88a] dark:bg-[#173329] dark:text-[#72cfa0]"
                        : "border-[#e5eae5] dark:border-[#24352e]"
                    }`}
                  >
                    Block Overselling
                    <span className="mt-0.5 block text-[10px] font-normal opacity-80">
                      Error if qty &gt; available
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOversellPolicy("ALLOW_BACKORDER");
                      setFormError(null);
                    }}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      oversellPolicy === "ALLOW_BACKORDER"
                        ? "border-[#174d3b] bg-[#edf5ef] font-semibold text-[#174d3b] dark:border-[#5cb88a] dark:bg-[#173329] dark:text-[#72cfa0]"
                        : "border-[#e5eae5] dark:border-[#24352e]"
                    }`}
                  >
                    Backorder Excess
                    <span className="mt-0.5 block text-[10px] font-normal opacity-80">
                      Reserve available, BO rest
                    </span>
                  </button>
                </div>
              </div>

              {isExceedingStock && selectedProduct ? (
                <div
                  className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    oversellPolicy === "STRICT_BLOCK"
                      ? "border-[#f3cdc9] bg-[#fef1f0] text-[#a6261c] dark:border-[#572622] dark:bg-[#311614] dark:text-[#f5978f]"
                      : "border-[#f0dfb8] bg-[#fef9ec] text-[#946209] dark:border-[#523f19] dark:bg-[#2c220e] dark:text-[#f2c46d]"
                  }`}
                >
                  <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <p>
                    {oversellPolicy === "STRICT_BLOCK"
                      ? `Requested ${quantity} exceeds available stock (${selectedProduct.availableQty}). Submitting will be blocked.`
                      : `${selectedProduct.availableQty} ${selectedProduct.unit} will be reserved now; ${quantity - selectedProduct.availableQty} ${selectedProduct.unit} will be marked as Backorder.`}
                  </p>
                </div>
              ) : null}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Delivery instructions or reference"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm dark:border-[#24352e] dark:bg-[#192621]"
                />
              </div>

              {formError ? (
                <p
                  role="alert"
                  className="rounded-xl border border-[#f3cdc9] bg-[#fef1f0] px-3.5 py-2.5 text-xs font-medium text-[#a6261c] dark:border-[#572622] dark:bg-[#311614] dark:text-[#f5978f]"
                >
                  {formError}
                </p>
              ) : null}

              <div className="flex items-center justify-between border-t border-[#edf0ed] pt-4 text-xs dark:border-[#1d2c26]">
                <span className="text-[#5a6962] dark:text-[#9db0a7]">
                  Order Total:{" "}
                  <strong className="text-sm text-[#17231f] dark:text-[#e8f0ec]">
                    {formatBDT(quantity * unitPrice)}
                  </strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="rounded-xl border border-[#e5eae5] px-4 py-2 font-medium dark:border-[#24352e]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#174d3b] px-4 py-2 font-semibold text-white hover:bg-[#103d2e] dark:bg-[#2f8c6a]"
                  >
                    Confirm Order
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Confirmation Modal for Order Cancellation */}
      <ConfirmActionModal
        open={Boolean(cancelTarget)}
        title={cancelTarget ? `Cancel ${cancelTarget.orderNo}?` : "Cancel order?"}
        description={
          cancelTarget
            ? `Cancelling ${cancelTarget.orderNo} (${cancelTarget.customerName}) will release ${cancelTarget.reservedQty} reserved ${cancelTarget.unit} back into Available stock at ${cancelTarget.warehouseName}. This action cannot be undone.`
            : ""
        }
        confirmLabel="Yes, Cancel Order"
        tone="danger"
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) cancelOrder(cancelTarget.id);
          setCancelTarget(null);
        }}
      />

      {/* Partial Dispatch Modal (with Expired Batch Blocking + Confirmation) */}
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
