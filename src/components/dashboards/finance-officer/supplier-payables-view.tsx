"use client";

import { useMemo, useState } from "react";
import {
  daysDifference,
  derivePayableStatus,
} from "@/components/modules/finance/calculations";
import {
  IconAlertTriangle,
  IconCheckCircle,
  IconClock,
  IconPlus,
  IconReceipt,
  IconX,
} from "@/components/modules/finance/icons";
import {
  INITIAL_PAYMENT_HISTORY,
  INITIAL_SUPPLIER_PAYABLES,
  REFERENCE_DATE,
} from "@/components/modules/finance/mock-data";
import {
  EmptyState,
  FilterSelect,
  KpiCard,
  PageHeader,
  PanelCard,
  SearchInput,
  StatusBadge,
} from "@/components/modules/finance/ui";
import { formatBDT, formatDateShort } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type {
  PayableStatus,
  PaymentMethod,
  SupplierPayable,
  SupplierPaymentRecord,
} from "@/types/finance";

type ActiveTab = "payables" | "history";

const PAYMENT_METHODS: PaymentMethod[] = [
  "Bank Transfer",
  "RTGS",
  "BEFTN",
  "Cheque",
  "Mobile Banking",
];

function PayableStatusBadge({ status }: { status: PayableStatus }) {
  switch (status) {
    case "PAID":
      return <StatusBadge variant="success">Paid</StatusBadge>;
    case "PARTIAL":
      return <StatusBadge variant="info">Partial</StatusBadge>;
    case "OVERDUE":
      return <StatusBadge variant="danger">Overdue</StatusBadge>;
    case "PENDING":
    default:
      return <StatusBadge variant="warning">Pending</StatusBadge>;
  }
}

export function SupplierPayablesView() {
  const [payables, setPayables] = useState<SupplierPayable[]>(
    INITIAL_SUPPLIER_PAYABLES,
  );
  const [payments, setPayments] = useState<SupplierPaymentRecord[]>(
    INITIAL_PAYMENT_HISTORY,
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>("payables");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [methodFilter, setMethodFilter] = useState("ALL");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Record payment modal state
  const [selectedPayableId, setSelectedPayableId] = useState<string | null>(
    null,
  );
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("RTGS");
  const [paymentDate, setPaymentDate] = useState(REFERENCE_DATE);
  const [paymentRef, setPaymentRef] = useState("");
  const [paymentNote, setPaymentNote] = useState("");

  const selectedPayable = useMemo(
    () => payables.find((p) => p.id === selectedPayableId) ?? null,
    [payables, selectedPayableId],
  );

  const summary = useMemo(() => {
    const totalBilled = payables.reduce((s, p) => s + p.totalAmount, 0);
    const totalPaid = payables.reduce((s, p) => s + p.paidAmount, 0);
    const outstanding = payables.reduce(
      (s, p) => s + Math.max(0, p.totalAmount - p.paidAmount),
      0,
    );
    const overdueAmount = payables
      .filter((p) => p.status === "OVERDUE")
      .reduce((s, p) => s + Math.max(0, p.totalAmount - p.paidAmount), 0);
    const overdueCount = payables.filter((p) => p.status === "OVERDUE").length;
    const paidCount = payables.filter((p) => p.status === "PAID").length;
    return {
      totalBilled,
      totalPaid,
      outstanding,
      overdueAmount,
      overdueCount,
      paidCount,
    };
  }, [payables]);

  const filteredPayables = useMemo(() => {
    const query = search.trim().toLowerCase();
    return payables
      .filter((p) => {
        const matchStatus = statusFilter === "ALL" || p.status === statusFilter;
        const matchQuery =
          query.length === 0 ||
          p.supplierName.toLowerCase().includes(query) ||
          p.invoiceNo.toLowerCase().includes(query) ||
          p.poNumber.toLowerCase().includes(query) ||
          p.supplierCategory.toLowerCase().includes(query);
        return matchStatus && matchQuery;
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [payables, search, statusFilter]);

  const filteredPayments = useMemo(() => {
    const query = search.trim().toLowerCase();
    return payments.filter((pmt) => {
      const matchMethod = methodFilter === "ALL" || pmt.method === methodFilter;
      const matchQuery =
        query.length === 0 ||
        pmt.supplierName.toLowerCase().includes(query) ||
        pmt.invoiceNo.toLowerCase().includes(query) ||
        pmt.reference.toLowerCase().includes(query) ||
        pmt.recordedBy.toLowerCase().includes(query);
      return matchMethod && matchQuery;
    });
  }, [payments, search, methodFilter]);

  const openPaymentModal = (payable: SupplierPayable) => {
    const balance = Math.max(0, payable.totalAmount - payable.paidAmount);
    setSelectedPayableId(payable.id);
    setPaymentAmount(String(balance));
    setPaymentMethod("RTGS");
    setPaymentDate(REFERENCE_DATE);
    setPaymentRef(`TXN-RTGS-${46000 + payments.length}`);
    setPaymentNote("");
  };

  const handleRecordPayment = (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedPayable) return;

    const remaining = Math.max(
      0,
      selectedPayable.totalAmount - selectedPayable.paidAmount,
    );
    const amount = Number(paymentAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > remaining) return;

    const newPaidAmount = selectedPayable.paidAmount + amount;
    const nextStatus = derivePayableStatus(
      selectedPayable.totalAmount,
      newPaidAmount,
      selectedPayable.dueDate,
      REFERENCE_DATE,
    );

    const record: SupplierPaymentRecord = {
      id: `pmt-live-${payments.length + 1}`,
      reference: paymentRef.trim() || `TXN-${payments.length + 100}`,
      payableId: selectedPayable.id,
      invoiceNo: selectedPayable.invoiceNo,
      supplierName: selectedPayable.supplierName,
      paidDate: paymentDate || REFERENCE_DATE,
      amount,
      method: paymentMethod,
      recordedBy: "Nadia Rahman",
      note: paymentNote.trim() || undefined,
    };

    setPayables((prev) =>
      prev.map((p) =>
        p.id === selectedPayable.id
          ? { ...p, paidAmount: newPaidAmount, status: nextStatus }
          : p,
      ),
    );
    setPayments((prev) => [record, ...prev]);
    setSelectedPayableId(null);
    setToastMessage(
      `Recorded ${formatBDT(amount)} payment for ${selectedPayable.invoiceNo} (${selectedPayable.supplierName}).`,
    );
  };

  const agingLabel = (payable: SupplierPayable) => {
    if (payable.status === "PAID") return "Settled";
    const diff = daysDifference(REFERENCE_DATE, payable.dueDate);
    if (diff < 0) return `${Math.abs(diff)}d overdue`;
    if (diff === 0) return "Due today";
    return `Due in ${diff}d`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Accounts Payable"
        title="Supplier Payables"
        description="Track supplier invoices, monitor overdue obligations, record partial or full settlements, and audit payment history."
        actions={
          <div
            role="tablist"
            aria-label="Payables view"
            className="inline-flex rounded-xl border border-[#e5eae5] bg-white p-1 dark:border-[#24352e] dark:bg-[#141f1b]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "payables"}
              onClick={() => setActiveTab("payables")}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition",
                activeTab === "payables"
                  ? "bg-[#174d3b] text-white dark:bg-[#2f8c6a]"
                  : "text-[#5a6962] hover:text-[#17231f] dark:text-[#9db0a7] dark:hover:text-[#e8f0ec]",
              )}
            >
              Payables Ledger ({payables.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "history"}
              onClick={() => setActiveTab("history")}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition",
                activeTab === "history"
                  ? "bg-[#174d3b] text-white dark:bg-[#2f8c6a]"
                  : "text-[#5a6962] hover:text-[#17231f] dark:text-[#9db0a7] dark:hover:text-[#e8f0ec]",
              )}
            >
              Payment History ({payments.length})
            </button>
          </div>
        }
      />

      {toastMessage ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#cce5d5] bg-[#edf7f0] px-4 py-3 text-xs font-medium text-[#175e3c] dark:border-[#224d39] dark:bg-[#153125] dark:text-[#70d19e]"
        >
          <span className="inline-flex items-center gap-2">
            <IconCheckCircle className="size-4 shrink-0" />
            {toastMessage}
          </span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss notification"
            className="opacity-75 hover:opacity-100"
          >
            <IconX className="size-4" />
          </button>
        </div>
      ) : null}

      {/* KPI Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Billed"
          value={formatBDT(summary.totalBilled)}
          sublabel={`${payables.length} supplier invoices`}
          tone="neutral"
          icon={<IconReceipt className="size-4" />}
        />
        <KpiCard
          label="Total Paid"
          value={formatBDT(summary.totalPaid)}
          sublabel={`${summary.paidCount} fully settled`}
          tone="positive"
          icon={<IconCheckCircle className="size-4" />}
        />
        <KpiCard
          label="Outstanding Payables"
          value={formatBDT(summary.outstanding)}
          sublabel="Net balance remaining"
          tone="warning"
          icon={<IconClock className="size-4" />}
        />
        <KpiCard
          label="Overdue Amount"
          value={formatBDT(summary.overdueAmount)}
          sublabel={`${summary.overdueCount} overdue invoice${summary.overdueCount === 1 ? "" : "s"}`}
          tone={summary.overdueCount > 0 ? "danger" : "positive"}
          icon={<IconAlertTriangle className="size-4" />}
        />
      </section>

      {/* Filter Bar */}
      <PanelCard>
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={
              activeTab === "payables"
                ? "Search supplier, invoice, or PO..."
                : "Search supplier, reference, or invoice..."
            }
            ariaLabel="Search payables or payment history"
            className="w-full sm:max-w-sm"
          />
          {activeTab === "payables" ? (
            <FilterSelect
              ariaLabel="Filter by payment status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "ALL", label: "All Statuses" },
                { value: "OVERDUE", label: "Overdue" },
                { value: "PARTIAL", label: "Partial" },
                { value: "PENDING", label: "Pending" },
                { value: "PAID", label: "Paid" },
              ]}
            />
          ) : (
            <FilterSelect
              ariaLabel="Filter by payment method"
              value={methodFilter}
              onChange={setMethodFilter}
              options={[
                { value: "ALL", label: "All Methods" },
                ...PAYMENT_METHODS.map((m) => ({ value: m, label: m })),
              ]}
            />
          )}
        </div>
      </PanelCard>

      {/* Tab Content */}
      {activeTab === "payables" ? (
        <PanelCard
          title="Supplier Payables Ledger"
          subtitle={`Aging calculated against ${formatDateShort(REFERENCE_DATE)}`}
        >
          {filteredPayables.length === 0 ? (
            <EmptyState
              title="No supplier invoices found"
              description="Clear the search query or status filter to view outstanding and settled payables."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("ALL");
                  }}
                  className="rounded-xl border border-[#174d3b] px-4 py-2 text-xs font-semibold text-[#174d3b] hover:bg-[#edf5ef] dark:border-[#5cb88a] dark:text-[#5cb88a]"
                >
                  Clear filters
                </button>
              }
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[920px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                      <th className="px-5 py-3">Supplier / Invoice</th>
                      <th className="px-4 py-3">Due &amp; Aging</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-right">Paid</th>
                      <th className="px-4 py-3 text-right">Balance</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                    {filteredPayables.map((payable) => {
                      const balance = Math.max(
                        0,
                        payable.totalAmount - payable.paidAmount,
                      );
                      const paidPct =
                        payable.totalAmount > 0
                          ? Math.round(
                              (payable.paidAmount / payable.totalAmount) * 100,
                            )
                          : 0;
                      return (
                        <tr
                          key={payable.id}
                          className="transition hover:bg-[#f7f8f5]/80 dark:hover:bg-[#192621]/60"
                        >
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                              {payable.supplierName}
                            </p>
                            <p className="mt-0.5 text-xs text-[#697870] dark:text-[#91a59b]">
                              {payable.invoiceNo} · {payable.poNumber} ·{" "}
                              {payable.paymentTerms}
                            </p>
                            <div className="mt-1.5 flex items-center gap-2">
                              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#e5eae5] dark:bg-[#24352e]">
                                <div
                                  className="h-full rounded-full bg-[#174d3b] transition-all dark:bg-[#5cb88a]"
                                  style={{ width: `${paidPct}%` }}
                                />
                              </div>
                              <span className="text-[10px] tabular-nums text-[#697870] dark:text-[#91a59b]">
                                {paidPct}% paid
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            <p className="font-medium text-[#17231f] dark:text-[#e8f0ec]">
                              {formatDateShort(payable.dueDate)}
                            </p>
                            <p
                              className={cn(
                                "mt-0.5",
                                payable.status === "OVERDUE"
                                  ? "font-semibold text-[#a6261c] dark:text-[#f5978f]"
                                  : "text-[#697870] dark:text-[#91a59b]",
                              )}
                            >
                              {agingLabel(payable)}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums text-[#42554a] dark:text-[#b2c2ba]">
                            {formatBDT(payable.totalAmount)}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums text-[#1f7a4d] dark:text-[#62c794]">
                            {formatBDT(payable.paidAmount)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#17231f] dark:text-[#e8f0ec]">
                            {formatBDT(balance)}
                          </td>
                          <td className="px-4 py-3.5">
                            <PayableStatusBadge status={payable.status} />
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            {balance > 0 ? (
                              <button
                                type="button"
                                onClick={() => openPaymentModal(payable)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#174d3b] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#103d2e] dark:bg-[#2f8c6a] dark:hover:bg-[#3ca37c]"
                              >
                                <IconPlus className="size-3.5" />
                                Record
                              </button>
                            ) : (
                              <span className="text-xs font-medium text-[#78867f] dark:text-[#788c83]">
                                Settled
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26] md:hidden">
                {filteredPayables.map((payable) => {
                  const balance = Math.max(
                    0,
                    payable.totalAmount - payable.paidAmount,
                  );
                  return (
                    <article key={payable.id} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                            {payable.supplierName}
                          </p>
                          <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                            {payable.invoiceNo} · Due {formatDateShort(payable.dueDate)}
                          </p>
                        </div>
                        <PayableStatusBadge status={payable.status} />
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className="rounded-lg bg-[#f7f8f5] p-2 dark:bg-[#192621]">
                          <span className="block text-[#697870] dark:text-[#91a59b]">Total</span>
                          <span className="font-semibold tabular-nums">
                            {formatBDT(payable.totalAmount)}
                          </span>
                        </div>
                        <div className="rounded-lg bg-[#edf5ef] p-2 dark:bg-[#173329]">
                          <span className="block text-[#436455] dark:text-[#9db0a7]">Paid</span>
                          <span className="font-semibold tabular-nums text-[#174d3b] dark:text-[#72cfa0]">
                            {formatBDT(payable.paidAmount)}
                          </span>
                        </div>
                        <div className="rounded-lg bg-[#fef9ec] p-2 dark:bg-[#2c220e]">
                          <span className="block text-[#946209] dark:text-[#f2c46d]">Due</span>
                          <span className="font-semibold tabular-nums text-[#946209] dark:text-[#f2c46d]">
                            {formatBDT(balance)}
                          </span>
                        </div>
                      </div>
                      {balance > 0 ? (
                        <button
                          type="button"
                          onClick={() => openPaymentModal(payable)}
                          className="w-full rounded-xl bg-[#174d3b] py-2 text-xs font-semibold text-white dark:bg-[#2f8c6a]"
                        >
                          Record Payment
                        </button>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </PanelCard>
      ) : (
        <PanelCard
          title="Payment History"
          subtitle="Completed disbursements recorded against supplier invoices"
        >
          {filteredPayments.length === 0 ? (
            <EmptyState
              title="No payment records found"
              description="Try clearing your search or payment method filter."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setMethodFilter("ALL");
                  }}
                  className="rounded-xl border border-[#174d3b] px-4 py-2 text-xs font-semibold text-[#174d3b] hover:bg-[#edf5ef] dark:border-[#5cb88a] dark:text-[#5cb88a]"
                >
                  Clear filters
                </button>
              }
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                      <th className="px-5 py-3">Reference</th>
                      <th className="px-4 py-3">Supplier / Invoice</th>
                      <th className="px-4 py-3">Payment Date</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Recorded By</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                    {filteredPayments.map((pmt) => (
                      <tr
                        key={pmt.id}
                        className="transition hover:bg-[#f7f8f5]/80 dark:hover:bg-[#192621]/60"
                      >
                        <td className="px-5 py-3.5">
                          <p className="font-mono text-xs font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                            {pmt.reference}
                          </p>
                          {pmt.note ? (
                            <p className="mt-0.5 text-xs text-[#697870] dark:text-[#91a59b]">
                              {pmt.note}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                            {pmt.supplierName}
                          </p>
                          <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                            {pmt.invoiceNo}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#5a6962] dark:text-[#9db0a7]">
                          {formatDateShort(pmt.paidDate)}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge variant="neutral">{pmt.method}</StatusBadge>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#5a6962] dark:text-[#9db0a7]">
                          {pmt.recordedBy}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#174d3b] dark:text-[#5cb88a]">
                          {formatBDT(pmt.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26] md:hidden">
                {filteredPayments.map((pmt) => (
                  <article key={pmt.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                          {pmt.supplierName}
                        </p>
                        <p className="font-mono text-[11px] text-[#697870] dark:text-[#91a59b]">
                          {pmt.reference} · {pmt.invoiceNo}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums text-[#174d3b] dark:text-[#5cb88a]">
                        {formatBDT(pmt.amount)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#697870] dark:text-[#91a59b]">
                      <StatusBadge variant="neutral">{pmt.method}</StatusBadge>
                      <span>{formatDateShort(pmt.paidDate)}</span>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </PanelCard>
      )}

      {/* Record Payment Modal */}
      {selectedPayable ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-payment-title"
        >
          <button
            type="button"
            aria-label="Close modal"
            className="absolute inset-0 bg-[#0d1512]/50 backdrop-blur-[2px]"
            onClick={() => setSelectedPayableId(null)}
          />
          <div className="relative w-full max-w-md rounded-2xl border border-[#e5eae5] bg-white p-6 shadow-2xl dark:border-[#24352e] dark:bg-[#141f1b]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="record-payment-title"
                  className="text-lg font-semibold text-[#17231f] dark:text-[#e8f0ec]"
                >
                  Record Supplier Payment
                </h2>
                <p className="mt-1 text-xs text-[#697870] dark:text-[#91a59b]">
                  {selectedPayable.supplierName} · {selectedPayable.invoiceNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPayableId(null)}
                aria-label="Close"
                className="grid size-8 place-items-center rounded-lg border border-[#e5eae5] text-[#5a6962] hover:bg-[#f2f5f1] dark:border-[#24352e] dark:text-[#9db0a7]"
              >
                <IconX className="size-4" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl border border-[#edf0ed] bg-[#fbfcfa] px-4 py-3 text-xs dark:border-[#1d2c26] dark:bg-[#192621]">
              <span className="text-[#5a6962] dark:text-[#9db0a7]">
                Outstanding balance
              </span>
              <span className="text-sm font-semibold tabular-nums text-[#17231f] dark:text-[#e8f0ec]">
                {formatBDT(
                  Math.max(
                    0,
                    selectedPayable.totalAmount - selectedPayable.paidAmount,
                  ),
                )}
              </span>
            </div>

            <form onSubmit={handleRecordPayment} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                  Amount (৳)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={Math.max(
                    1,
                    selectedPayable.totalAmount - selectedPayable.paidAmount,
                  )}
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm font-semibold tabular-nums text-[#17231f] focus:border-[#174d3b] focus:bg-white focus:outline-none dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                    Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as PaymentMethod)
                    }
                    className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm text-[#17231f] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm text-[#17231f] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                  Reference Number
                </label>
                <input
                  type="text"
                  required
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 font-mono text-sm text-[#17231f] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g., Bank transfer batch confirmation"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm text-[#17231f] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
                />
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedPayableId(null)}
                  className="rounded-xl border border-[#e5eae5] px-4 py-2 text-sm font-medium text-[#5a6962] hover:bg-[#f2f5f1] dark:border-[#24352e] dark:text-[#9db0a7]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#174d3b] px-4 py-2 text-sm font-semibold text-white hover:bg-[#103d2e] dark:bg-[#2f8c6a] dark:hover:bg-[#3ca37c]"
                >
                  Confirm Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
