"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, PackageCheck, Plus, Search } from "lucide-react";
import { useProcurement } from "@/components/dashboards/procurement-officer/ProcurementContext";
import { EmptyState, KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { computePoOutstandingQty, isPoOverdue } from "@/lib/procurement-officer/calculations";
import type {
  DiscrepancyResolutionStatus,
  ProcurementGrnSummary,
  ReceivingDiscrepancy,
} from "@/types/procurement-officer";
import {
  invalidateLiveApiQueries,
  LiveDataStatusStrip,
  useLiveApiQuery,
} from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";
import { apiRequest } from "@/lib/api-client";

const LIVE_GRN_PAGE_SIZE = 7;

interface LiveGrn {
  id: string;
  grnNumber: string;
  receivedAt: string;
  purchaseOrderId: string;
  purchaseOrder?: { orderNumber: string; status: string };
  warehouse?: { name: string; code: string };
  note: string | null;
  items: Array<{
    id: string;
    productId: string;
    product?: { name: string; sku: string };
    receivedQuantity: string;
  }>;
}

interface LiveGrnResponse {
  items: LiveGrn[];
  total: number;
  page: number;
  pageSize: number;
}

interface LivePurchaseOrder {
  id: string;
  orderNumber: string;
  status: string;
  expectedAt: string | null;
  supplier: { id: string; name: string; code: string };
  warehouse: { id: string; name: string; code: string } | null;
  items: Array<{
    id: string;
    productId: string;
    product?: { name: string; sku: string };
    orderedQuantity: string;
    receivedQuantity: string;
    unitCost: string;
  }>;
}

interface LivePurchaseOrdersResponse {
  items: LivePurchaseOrder[];
  total: number;
  page: number;
  pageSize: number;
}

interface ReceiptDraftLine {
  poItemId: string;
  productId: string;
  productName: string;
  productSku: string;
  orderedQty: string;
  alreadyReceivedQty: string;
  receivedQty: string;
}

const RECEIVING_PO_STATUSES = new Set(["APPROVED", "SENT_TO_SUPPLIER", "PARTIALLY_RECEIVED"]);
const RECEIVING_REFERENCE_PAGE_SIZE = 100;

export default function GoodsReceivedMonitoringPage() {
  const organization = useOrganization();
  const currentOrganizationIdRef = useRef(organization.organizationId);
  const organizationGenerationRef = useRef(0);
  useEffect(() => {
    currentOrganizationIdRef.current = organization.organizationId;
    organizationGenerationRef.current += 1;
  }, [organization.organizationId]);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedPurchaseOrderId, setSelectedPurchaseOrderId] = useState("");
  const [grnNumber, setGrnNumber] = useState("");
  const [receivedDate, setReceivedDate] = useState(new Date().toISOString().slice(0, 10));
  const [receiptNotes, setReceiptNotes] = useState("");
  const [receiptLineEdits, setReceiptLineEdits] = useState<Record<string, { receivedQty: string }>>({});
  const [savingScope, setSavingScope] = useState<{ organizationId: string; generation: number } | null>(null);
  const savingDraft = savingScope?.organizationId === organization.organizationId;
  const [workflowError, setWorkflowError] = useState<string | null>(null);
  const [workflowNotice, setWorkflowNotice] = useState<string | null>(null);
  const liveGrns = useLiveApiQuery<LiveGrnResponse>(
    organization.organizationId
      ? `/api/v1/goods-received-notes?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=${LIVE_GRN_PAGE_SIZE}`
      : null,
  );
  const livePurchaseOrders = useLiveApiQuery<LivePurchaseOrdersResponse>(
    organization.organizationId
      ? `/api/v1/purchase-orders?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=${RECEIVING_REFERENCE_PAGE_SIZE}`
      : null,
  );
  const {
    grns,
    discrepancies,
    purchaseOrders,
    getSupplierName,
    getWarehouseName,
    getProductName,
    updateDiscrepancy,
  } = useProcurement();

  const [tab, setTab] = useState<"grns" | "discrepancies" | "expected">("grns");
  const [search, setSearch] = useState("");
  const [selectedGrn, setSelectedGrn] = useState<ProcurementGrnSummary | null>(null);
  const [editingDisc, setEditingDisc] = useState<ReceivingDiscrepancy | null>(null);
  const [discStatus, setDiscStatus] = useState<DiscrepancyResolutionStatus>("Open");
  const [discNotes, setDiscNotes] = useState("");

  const roleKeys = organization.organization?.roleKeys ?? [];
  const isReadOnlyMember =
    roleKeys.length > 0 && roleKeys.every((key) => key === "VIEWER" || key === "AUDITOR");
  const canReceiveGoods =
    !isReadOnlyMember &&
    (organization.organization?.permissions.includes("PROCUREMENT_RECEIVE") ?? false);
  const eligiblePurchaseOrders = useMemo(
    () =>
      (livePurchaseOrders.data?.items ?? []).filter(
        (po) =>
          RECEIVING_PO_STATUSES.has(po.status) &&
          po.items.some((item) => Number(item.orderedQuantity) > Number(item.receivedQuantity)),
      ),
    [livePurchaseOrders.data],
  );
  const selectedPurchaseOrder =
    eligiblePurchaseOrders.find((po) => po.id === selectedPurchaseOrderId) ??
    eligiblePurchaseOrders[0] ??
    null;
  const receiptOptionsError = organization.error || livePurchaseOrders.error;
  const receiptOptionsLoading =
    organization.loading ||
    livePurchaseOrders.loading ||
    (!receiptOptionsError && createOpen && !livePurchaseOrders.data);

  const receiptLines = useMemo<ReceiptDraftLine[]>(() => {
    if (!selectedPurchaseOrder) return [];
    return selectedPurchaseOrder.items
      .filter((item) => Number(item.orderedQuantity) > Number(item.receivedQuantity))
      .map((item) => {
        const edit = receiptLineEdits[item.id];
        return {
          poItemId: item.id,
          productId: item.productId,
          productName: item.product?.name ?? item.productId,
          productSku: item.product?.sku ?? item.productId,
          orderedQty: item.orderedQuantity,
          alreadyReceivedQty: item.receivedQuantity,
          receivedQty: edit?.receivedQty ?? "0",
        };
      });
  }, [selectedPurchaseOrder, receiptLineEdits]);

  const closeCreateDialog = () => {
    setCreateOpen(false);
    setReceiptLineEdits({});
  };

  const handleSaveGrnDraft = async () => {
    const requestOrganizationId = organization.organizationId;
    const requestGeneration = organizationGenerationRef.current;
    setWorkflowError(null);
    if (!canReceiveGoods) {
      setWorkflowError("Your active organization membership does not include PROCUREMENT_RECEIVE.");
      return;
    }
    if (!requestOrganizationId || !selectedPurchaseOrder?.warehouse) {
      setWorkflowError("Select an eligible persistent purchase order.");
      return;
    }
    if (!grnNumber.trim()) {
      setWorkflowError("Enter a GRN number.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedDate)) {
      setWorkflowError("Enter a valid received date.");
      return;
    }

    const submittedLines = receiptLines.filter((line) => Number(line.receivedQty) > 0);
    if (submittedLines.length === 0) {
      setWorkflowError("Enter a received quantity for at least one purchase order item.");
      return;
    }
    for (const line of submittedLines) {
      const quantity = Number(line.receivedQty);
      const ordered = Number(line.orderedQty);
      const alreadyReceived = Number(line.alreadyReceivedQty);
      const outstanding = ordered - alreadyReceived;
      if (
        !/^\d+(\.\d{1,4})?$/.test(line.receivedQty) ||
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        quantity > outstanding
      ) {
        setWorkflowError(`Received quantity for ${line.productSku} must be greater than zero and no more than the current outstanding PO quantity (${Math.max(0, outstanding)}).`);
        return;
      }
    }

    setSavingScope({ organizationId: requestOrganizationId, generation: requestGeneration });
    try {
      const result = await apiRequest<{
        goodsReceivedNote: { id: string; grnNumber: string; organizationId: string; receivedAt: string };
      }>("/api/v1/goods-received-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-organization-id": requestOrganizationId },
        body: JSON.stringify({
          organizationId: requestOrganizationId,
          grnNumber: grnNumber.trim(),
          warehouseId: selectedPurchaseOrder.warehouse?.id,
          purchaseOrderId: selectedPurchaseOrder.id,
          receivedAt: receivedDate,
          note: receiptNotes.trim() || null,
          idempotencyKey: crypto.randomUUID(),
          items: submittedLines.map((line) => ({
            purchaseOrderItemId: line.poItemId,
            receivedQuantity: Number(line.receivedQty).toFixed(4),
          })),
        }),
      });

      if (currentOrganizationIdRef.current !== requestOrganizationId || organizationGenerationRef.current !== requestGeneration) return;
      if (result.goodsReceivedNote.organizationId !== requestOrganizationId) {
        throw new Error("The backend returned a GRN outside the currently selected organization.");
      }
      setWorkflowNotice(`GRN ${result.goodsReceivedNote.grnNumber} was recorded. The backend updated inventory and purchase-order received quantities.`);
      setCreateOpen(false);
      setReceiptLineEdits({});
      setGrnNumber("");
      setReceiptNotes("");
      invalidateLiveApiQueries(requestOrganizationId);
    } catch (error) {
      if (currentOrganizationIdRef.current === requestOrganizationId && organizationGenerationRef.current === requestGeneration) setWorkflowError(error instanceof Error ? error.message : "Unable to record the goods receipt.");
    } finally {
      if (currentOrganizationIdRef.current === requestOrganizationId && organizationGenerationRef.current === requestGeneration) setSavingScope(null);
    }
  };

  const filteredGrns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return grns.filter(
      (g) =>
        !q ||
        g.grnNumber.toLowerCase().includes(q) ||
        g.poNumber.toLowerCase().includes(q) ||
        getSupplierName(g.supplierId).toLowerCase().includes(q)
    );
  }, [grns, search, getSupplierName]);

  const expectedPos = useMemo(
    () =>
      purchaseOrders.filter(
        (po) =>
          po.status === "Sent to Supplier" ||
          po.status === "Approved" ||
          po.status === "Partially Received"
      ),
    [purchaseOrders]
  );

  const openDiscrepancyCount = discrepancies.filter((d) => d.resolutionStatus !== "Resolved").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Receiving & GRN Monitoring"
        description="Record goods receipts against persistent purchase orders and review receipt history."
        badge="Goods Receiving"
        actions={
          <button
            type="button"
            onClick={() => {
              setWorkflowError(null);
              setWorkflowNotice(null);
              setReceiptLineEdits({});
              setCreateOpen(true);
            }}
            disabled={!canReceiveGoods || organization.loading}
            title={!canReceiveGoods ? "Requires PROCUREMENT_RECEIVE permission" : undefined}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3C2A21] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Record Goods Received
          </button>
        }
      />

      {workflowNotice ? (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {workflowNotice}
        </div>
      ) : null}
      {workflowError ? (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {workflowError}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="Recorded GRNs"
          value={String(grns.length)}
          icon={PackageCheck}
          subtitle="Logged by warehouse receiving teams"
        />
        <KpiCard
          title="Open Discrepancies"
          value={String(openDiscrepancyCount)}
          icon={AlertTriangle}
          subtitle="Damaged or short-shipped lines"
        />
        <KpiCard
          title="Expected / Overdue POs"
          value={String(expectedPos.length)}
          icon={CheckCircle2}
          subtitle={`${expectedPos.filter((p) => isPoOverdue(p)).length} overdue`}
        />
      </div>

      <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#1A120B]">Live Goods Received Notes</h2>
          <span className="text-xs text-slate-500">{liveGrns.data?.total ?? 0} total GRNs</span>
        </div>
        <LiveDataStatusStrip
          label="Goods received notes"
          loading={organization.loading || liveGrns.loading}
          error={organization.error || liveGrns.error}
          empty={!organization.loading && !liveGrns.loading && !organization.error && !liveGrns.error && (liveGrns.data?.total ?? 0) === 0}
          organizationName={organization.organization?.name}
          onRefresh={() => { organization.refetch(); liveGrns.refetch(); livePurchaseOrders.refetch(); }}
          emptyMessage="No live goods received notes found for this organization."
        />
        {!organization.loading && !liveGrns.loading && !organization.error && !liveGrns.error && liveGrns.data?.items.length ? (
          <div className="mt-3 space-y-3">
            {liveGrns.data.items.map((grn) => (
              <article key={grn.id} className="rounded-lg border border-[#D5CEA3]/70 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-[#1A120B]">{grn.grnNumber}</h3>
                  <div className="flex items-center gap-2">
                  <span className="text-slate-600">Received {new Date(grn.receivedAt).toLocaleDateString()}</span>
                  </div>
                </div>
                <p className="mt-1 text-slate-600">
                  Warehouse: {grn.warehouse ? `${grn.warehouse.name} (${grn.warehouse.code})` : "—"} · PO: {grn.purchaseOrder?.orderNumber ?? grn.purchaseOrderId}
                </p>
                <p className="mt-2 font-medium text-slate-700">{grn.items.length} items</p>
                <ul className="mt-1 divide-y divide-[#D5CEA3]/50">
                  {grn.items.map((item) => (
                    <li key={item.id} className="py-1.5 text-slate-600">
                      {item.product?.name ?? item.productId} ({item.product?.sku ?? "SKU unavailable"}) · Received {item.receivedQuantity}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        The discrepancy coordination, expected-delivery table and related KPIs below use browser-only demo records. Persistent GRN history and receipt actions are shown above; backend finance posting and landed-cost features remain unavailable.
      </div>

      {createOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/45 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-grn-title"
            className="my-6 max-h-[calc(100vh-3rem)] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#D5CEA3] bg-white p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="create-grn-title" className="text-base font-semibold text-[#1A120B]">Record Goods Received</h2>
                <p className="mt-1 text-xs text-slate-600">Record a receipt against an approved purchase order. The backend updates inventory and received quantities immediately.</p>
              </div>
              <button type="button" onClick={closeCreateDialog} disabled={savingDraft} className="rounded-lg border border-[#D5CEA3] px-3 py-1.5 text-xs font-semibold text-slate-600 disabled:opacity-50">Close</button>
            </div>

            {workflowError ? (
              <div role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {workflowError}
              </div>
            ) : null}

            {!canReceiveGoods ? (
              <div role="alert" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                This organization membership does not include PROCUREMENT_RECEIVE. Receiving is unavailable.
              </div>
            ) : null}

            <div className="mt-4">
              <LiveDataStatusStrip
                label="Receipt options"
                loading={receiptOptionsLoading}
                error={receiptOptionsError}
                empty={!receiptOptionsLoading && !receiptOptionsError && (livePurchaseOrders.data?.items.length ?? 0) > 0 && eligiblePurchaseOrders.length === 0}
                organizationName={organization.organization?.name}
                onRefresh={() => {
                  livePurchaseOrders.refetch();
                }}
                emptyMessage="No approved or partially received purchase orders have outstanding items."
              />
            </div>

            {!receiptOptionsLoading && !receiptOptionsError && organization.organizationId && eligiblePurchaseOrders.length === 0 && (livePurchaseOrders.data?.items.length ?? 0) === 0 ? (
              <p className="mt-3 rounded-lg border border-[#D5CEA3]/70 bg-[#FAF8F2] px-3 py-2 text-xs text-slate-600">
                No purchase orders are available in the first 100 organization-scoped records. Refresh or check the Purchase Orders page.
              </p>
            ) : null}

            {selectedPurchaseOrder?.warehouse ? (
              <div className="mt-4 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-[#1A120B]">
                    Purchase order
                    <select value={selectedPurchaseOrder.id} onChange={(event) => { setSelectedPurchaseOrderId(event.target.value); setReceiptLineEdits({}); }} className="mt-1 w-full rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs font-normal">
                      {eligiblePurchaseOrders.map((po) => <option key={po.id} value={po.id}>{po.orderNumber} · {po.status}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-[#1A120B]">
                    GRN number
                    <input value={grnNumber} onChange={(event) => setGrnNumber(event.target.value)} maxLength={100} className="mt-1 w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-xs font-normal" placeholder="Enter GRN reference" />
                  </label>
                  <label className="text-xs font-semibold text-[#1A120B]">
                    Received date
                    <input type="date" value={receivedDate} onChange={(event) => setReceivedDate(event.target.value)} className="mt-1 w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-xs font-normal" />
                  </label>
                  <div className="rounded-lg border border-[#D5CEA3]/70 bg-[#FAF8F2] px-3 py-2 text-xs text-slate-700">
                    <div><span className="font-semibold">Supplier:</span> {selectedPurchaseOrder.supplier.name} ({selectedPurchaseOrder.supplier.code})</div>
                    <div className="mt-1"><span className="font-semibold">Warehouse:</span> {selectedPurchaseOrder.warehouse.name} ({selectedPurchaseOrder.warehouse.code})</div>
                    <div className="mt-1"><span className="font-semibold">Order:</span> {selectedPurchaseOrder.orderNumber}</div>
                  </div>
                </div>

                <label className="block text-xs font-semibold text-[#1A120B]">
                  Notes (optional)
                  <textarea rows={2} value={receiptNotes} onChange={(event) => setReceiptNotes(event.target.value)} className="mt-1 w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-xs font-normal" />
                </label>

                <div className="overflow-x-auto rounded-lg border border-[#D5CEA3]">
                  <table className="w-full min-w-[720px] text-left text-xs">
                    <thead className="bg-[#FAF8F2] text-slate-600">
                      <tr>
                        <th className="px-3 py-2">PO item / product</th>
                        <th className="px-3 py-2 text-right">Ordered</th>
                        <th className="px-3 py-2 text-right">Previously received</th>
                        <th className="px-3 py-2">Receive now</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {receiptLines.map((line) => (
                        <tr key={line.poItemId}>
                          <td className="px-3 py-2">
                            <div className="font-semibold text-[#1A120B]">{line.productName}</div>
                            <div className="text-slate-500">{line.productSku}</div>
                          </td>
                          <td className="px-3 py-2 text-right">{line.orderedQty}</td>
                          <td className="px-3 py-2 text-right">{line.alreadyReceivedQty}</td>
                          <td className="px-3 py-2">
                            <input type="number" min="0" max={Math.max(0, Number(line.orderedQty) - Number(line.alreadyReceivedQty))} step="0.0001" value={line.receivedQty} onChange={(event) => setReceiptLineEdits((current) => ({ ...current, [line.poItemId]: { receivedQty: event.target.value } }))} className="w-28 rounded-md border border-[#D5CEA3] px-2 py-1.5" />
                            <div className="mt-1 text-[10px] text-slate-500">Outstanding: {Math.max(0, Number(line.orderedQty) - Number(line.alreadyReceivedQty))}</div>
                          </td>
                        </tr>
                      ))}
                      {receiptLines.length === 0 ? <tr><td colSpan={4} className="px-3 py-4 text-center text-slate-500">This purchase order has no outstanding item quantities.</td></tr> : null}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" onClick={closeCreateDialog} disabled={savingDraft} className="rounded-lg border border-[#D5CEA3] px-3.5 py-2 text-xs font-semibold text-slate-600 disabled:opacity-50">Cancel</button>
                  <button type="button" onClick={() => void handleSaveGrnDraft()} disabled={savingDraft || !canReceiveGoods || !organization.organizationId || receiptOptionsLoading || Boolean(receiptOptionsError)} className="rounded-lg bg-[#1A120B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3C2A21] disabled:cursor-not-allowed disabled:opacity-50">
                    {savingDraft ? "Recording receipt…" : "Record Goods Receipt"}
                  </button>
                </div>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "grns", label: `GRN History (${grns.length})` },
            { id: "discrepancies", label: `Discrepancies (${discrepancies.length})` },
            { id: "expected", label: `Expected Deliveries (${expectedPos.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === item.id
                  ? "bg-[#1A120B] text-white"
                  : "bg-[#FAF8F2] text-slate-600 hover:bg-[#D5CEA3]/50"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px]">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search GRN #, PO #, or supplier..."
            className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-1.5 pr-3 pl-9 text-xs text-[#1A120B] outline-none focus:border-[#3C2A21]"
          />
        </div>
      </div>

      {tab === "grns" && (
        <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          {filteredGrns.length === 0 ? (
            <div className="p-8">
              <EmptyState title="No GRNs found" description="Try clearing your search query." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">GRN #</th>
                    <th className="px-4 py-3 font-semibold">PO #</th>
                    <th className="px-4 py-3 font-semibold">Supplier</th>
                    <th className="px-4 py-3 font-semibold">Warehouse</th>
                    <th className="px-4 py-3 font-semibold">Received Date</th>
                    <th className="px-4 py-3 font-semibold text-right">Accepted / Damaged</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">View</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredGrns.map((grn) => (
                    <tr key={grn.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3 font-semibold text-[#1A120B]">{grn.grnNumber}</td>
                      <td className="px-4 py-3 font-medium text-[#3C2A21]">{grn.poNumber}</td>
                      <td className="px-4 py-3 text-slate-700">{getSupplierName(grn.supplierId)}</td>
                      <td className="px-4 py-3 text-slate-600">{getWarehouseName(grn.warehouseId)}</td>
                      <td className="px-4 py-3 text-slate-600">{grn.receivedDate}</td>
                      <td className="px-4 py-3 text-right">
                        <span className="font-semibold text-emerald-700">{grn.acceptedQty}</span>
                        {" / "}
                        <span className={grn.damagedQty > 0 ? "font-semibold text-red-600" : "text-slate-500"}>
                          {grn.damagedQty}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={grn.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedGrn(grn)}
                          className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#1A120B]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "discrepancies" && (
        <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">GRN / PO</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Issue</th>
                  <th className="px-4 py-3 font-semibold text-right">Affected Qty</th>
                  <th className="px-4 py-3 font-semibold">Resolution</th>
                  <th className="px-4 py-3 font-semibold text-right">Coordinate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {discrepancies.map((d) => (
                  <tr key={d.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#1A120B]">{d.grnNumber}</div>
                      <div className="text-[11px] text-slate-500">{d.poNumber}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{getSupplierName(d.supplierId)}</td>
                    <td className="px-4 py-3 text-slate-700">{getProductName(d.productId)}</td>
                    <td className="px-4 py-3 font-medium text-amber-700">{d.discrepancyType}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#1A120B]">
                      {d.affectedQty}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={d.resolutionStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDisc(d);
                          setDiscStatus(d.resolutionStatus);
                          setDiscNotes(d.coordinationNotes);
                        }}
                        className="rounded-lg border border-[#D5CEA3] px-2.5 py-1 text-[11px] font-semibold text-[#3C2A21] hover:bg-[#FAF8F2]"
                      >
                        Update Note
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "expected" && (
        <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">PO #</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold">Expected Delivery</th>
                  <th className="px-4 py-3 font-semibold text-right">Outstanding Units</th>
                  <th className="px-4 py-3 font-semibold">Schedule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expectedPos.map((po) => {
                  const overdue = isPoOverdue(po);
                  return (
                    <tr key={po.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3 font-semibold text-[#1A120B]">{po.poNumber}</td>
                      <td className="px-4 py-3 text-slate-700">{getSupplierName(po.supplierId)}</td>
                      <td className="px-4 py-3 text-slate-600">{getWarehouseName(po.warehouseId)}</td>
                      <td className="px-4 py-3">{po.expectedDeliveryDate}</td>
                      <td className="px-4 py-3 text-right font-semibold text-[#1A120B]">
                        {computePoOutstandingQty(po)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={overdue ? "Overdue" : "Scheduled"} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* GRN Detail Modal */}
      {selectedGrn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#D5CEA3] bg-white p-6 shadow-xl text-xs">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#1A120B]">{selectedGrn.grnNumber}</h2>
                <p className="text-slate-500">
                  Linked to {selectedGrn.poNumber} · Recorded by {selectedGrn.recordedBy}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGrn(null)}
                className="rounded-lg border border-[#D5CEA3] px-3 py-1.5 font-medium text-slate-600"
              >
                Close
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#D5CEA3] bg-[#FAF8F2] p-3">
              <div>
                <span className="text-slate-500">Supplier:</span>{" "}
                <strong>{getSupplierName(selectedGrn.supplierId)}</strong>
              </div>
              <div>
                <span className="text-slate-500">Warehouse:</span>{" "}
                <strong>{getWarehouseName(selectedGrn.warehouseId)}</strong>
              </div>
              <div>
                <span className="text-slate-500">Accepted:</span>{" "}
                <strong className="text-emerald-700">{selectedGrn.acceptedQty}</strong>
              </div>
              <div>
                <span className="text-slate-500">Damaged / Rejected:</span>{" "}
                <strong className="text-red-600">
                  {selectedGrn.damagedQty} / {selectedGrn.rejectedQty}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Bin Location:</span>{" "}
                <strong>{selectedGrn.locationCode}</strong>
              </div>
              <div>
                <span className="text-slate-500">Received Date:</span>{" "}
                <strong>{selectedGrn.receivedDate}</strong>
              </div>
            </div>
            <p className="mt-3 text-slate-600">
              <strong>Warehouse Notes:</strong> {selectedGrn.notes}
            </p>
          </div>
        </div>
      )}

      {/* Discrepancy Coordination Modal */}
      {editingDisc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#D5CEA3] bg-white p-6 shadow-xl text-xs">
            <h2 className="text-base font-semibold text-[#1A120B]">
              Coordinate Discrepancy — {editingDisc.grnNumber}
            </h2>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block font-semibold text-[#1A120B]">Resolution Status</label>
                <select
                  value={discStatus}
                  onChange={(e) => setDiscStatus(e.target.value as DiscrepancyResolutionStatus)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2"
                >
                  <option value="Open">Open</option>
                  <option value="Supplier Contacted">Supplier Contacted</option>
                  <option value="Credit Note Issued">Credit Note Issued</option>
                  <option value="Replacement Shipped">Replacement Shipped</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#1A120B]">Coordination Notes</label>
                <textarea
                  rows={3}
                  value={discNotes}
                  onChange={(e) => setDiscNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingDisc(null)}
                  className="rounded-lg border border-[#D5CEA3] px-4 py-2 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateDiscrepancy(editingDisc.id, discStatus, discNotes);
                    setEditingDisc(null);
                  }}
                  className="rounded-lg bg-[#1A120B] px-4 py-2 font-semibold text-white"
                >
                  Save Update
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
