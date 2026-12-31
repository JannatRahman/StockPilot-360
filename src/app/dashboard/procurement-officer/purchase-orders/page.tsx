"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Eye, FileText, Plus, Search, Trash2 } from "lucide-react";
import { useProcurement } from "@/components/dashboards/procurement-officer/ProcurementContext";
import {
  ConfirmDialog,
  EmptyState,
  KpiCard,
  PageHeader,
  StatusBadge,
} from "@/components/dashboards/super-admin/ui";
import {
  computePoAcceptedQty,
  computePoOrderedQty,
  computePoOutstandingQty,
  computePoSubtotalCents,
  computePoTotalCents,
  formatCents,
  isPoOverdue,
} from "@/lib/procurement-officer/calculations";
import type { PurchaseOrder } from "@/types/procurement-officer";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";
import { apiRequest } from "@/lib/api-client";

const LIVE_PO_PAGE_SIZE = 7;

interface LivePurchaseOrder {
  id: string;
  orderNumber: string;
  status: string;
  expectedAt: string | null;
  note: string | null;
  supplier: { name: string; code: string };
  warehouse: { name: string; code: string } | null;
  items: Array<{ id: string; productId: string; product?: { name: string; sku: string }; orderedQuantity: string; receivedQuantity: string; unitCost: string }>;
}

interface LivePurchaseOrdersResponse {
  items: LivePurchaseOrder[];
  total: number;
  page: number;
  pageSize: number;
}

type LivePurchaseOrderAction =
  | "SUBMIT_FOR_APPROVAL"
  | "APPROVE"
  | "REJECT"
  | "SEND_TO_SUPPLIER"
  | "CANCEL";

const LIVE_PO_ACTION_STATUS: Record<LivePurchaseOrderAction, string> = {
  SUBMIT_FOR_APPROVAL: "SUBMITTED",
  APPROVE: "APPROVED",
  REJECT: "DRAFT",
  SEND_TO_SUPPLIER: "SENT_TO_SUPPLIER",
  CANCEL: "CANCELLED",
};

interface LiveSupplierOptionsResponse {
  items: Array<{ id: string; name: string; code: string; isActive: boolean }>;
  total: number;
}

interface LiveWarehouseOptionsResponse {
  items: Array<{ id: string; name: string; code: string }>;
  total: number;
}

interface LiveProductOptionsResponse {
  items: Array<{ id: string; name: string; sku: string; status: string }>;
  total: number;
}

interface PoLineDraft {
  id: string;
  productId: string;
  orderedQty: number;
  unitCostCents: number;
}

export default function PurchaseOrdersPage() {
  const organization = useOrganization();
  const currentOrganizationIdRef = useRef(organization.organizationId);
  const organizationGenerationRef = useRef(0);
  useEffect(() => {
    currentOrganizationIdRef.current = organization.organizationId;
    organizationGenerationRef.current += 1;
  }, [organization.organizationId]);
  const [createOpen, setCreateOpen] = useState(false);
  const [livePoPagination, setLivePoPagination] = useState<{ orgId: string | null; page: number }>({
    orgId: null,
    page: 1,
  });
  const currentLivePoPage =
    livePoPagination.orgId === organization.organizationId ? livePoPagination.page : 1;
  const livePurchaseOrders = useLiveApiQuery<LivePurchaseOrdersResponse>(
    organization.organizationId
      ? `/api/v1/purchase-orders?organizationId=${encodeURIComponent(organization.organizationId)}&page=${currentLivePoPage}&pageSize=${LIVE_PO_PAGE_SIZE}`
      : null,
  );
  const liveSuppliers = useLiveApiQuery<LiveSupplierOptionsResponse>(
    createOpen && organization.organizationId
      ? `/api/v1/suppliers?organizationId=${encodeURIComponent(organization.organizationId)}&isActive=true&page=1&pageSize=100`
      : null,
  );
  const liveWarehouses = useLiveApiQuery<LiveWarehouseOptionsResponse>(
    createOpen && organization.organizationId
      ? `/api/v1/warehouses?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=100`
      : null,
  );
  const liveProducts = useLiveApiQuery<LiveProductOptionsResponse>(
    createOpen && organization.organizationId
      ? `/api/v1/products?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=100`
      : null,
  );
  const {
    purchaseOrders,
    requisitions,
    grns,
    getSupplierName,
    getWarehouseName,
    getProductName,
    getProductSku,
  } = useProcurement();

  const [tab, setTab] = useState<"all" | "pending" | "partial" | "overdue">("all");
  const [search, setSearch] = useState("");
  const [selectedPo, setSelectedPo] = useState<PurchaseOrder | null>(null);
  const [liveCancelTarget, setLiveCancelTarget] = useState<LivePurchaseOrder | null>(null);
  const [decisionTarget, setDecisionTarget] = useState<LivePurchaseOrder | null>(null);
  const [decisionReason, setDecisionReason] = useState("");
  const [transitioningPo, setTransitioningPo] = useState<{ id: string; organizationId: string; generation: number } | null>(null);
  const transitioningPoId = transitioningPo?.organizationId === organization.organizationId ? transitioningPo.id : null;
  const [poNumber, setPoNumber] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creatingScope, setCreatingScope] = useState<{ organizationId: string; generation: number } | null>(null);
  const creating = creatingScope?.organizationId === organization.organizationId;
  const [actionNotice, setActionNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const roleKeys = organization.organization?.roleKeys ?? [];
  const isReadOnlyMember =
    roleKeys.length > 0 && roleKeys.every((key) => key === "VIEWER" || key === "AUDITOR");
  const canWritePurchaseOrders =
    !isReadOnlyMember &&
    (organization.organization?.permissions.includes("PURCHASE_ORDER_WRITE") ?? false);
  const canApprovePurchaseOrders =
    !isReadOnlyMember &&
    (organization.organization?.permissions.includes("PURCHASE_ORDER_APPROVE") ?? false);
  const approvedRequisitions = requisitions.filter((r) => r.status === "Approved");
  const liveOptionsError = organization.error || liveSuppliers.error || liveWarehouses.error || liveProducts.error;
  const liveOptionsLoading =
    organization.loading ||
    (!liveOptionsError &&
      (liveSuppliers.loading || liveWarehouses.loading || liveProducts.loading ||
        !liveSuppliers.data || !liveWarehouses.data || !liveProducts.data));

  const [supplierId, setSupplierId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [requisitionId, setRequisitionId] = useState<string>("");
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("2027-01-08");
  const [paymentTerms, setPaymentTerms] = useState("Net 30");
  const [discountDollars, setDiscountDollars] = useState("0");
  const [taxDollars, setTaxDollars] = useState("0");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<PoLineDraft[]>([
    {
      id: "pol-1",
      productId: "",
      orderedQty: 15,
      unitCostCents: 0,
    },
  ]);

  const supplierOptions = liveSuppliers.data?.items ?? [];
  const warehouseOptions = liveWarehouses.data?.items ?? [];
  const productOptions = liveProducts.data?.items ?? [];
  const selectedSupplierId = supplierOptions.some((item) => item.id === supplierId)
    ? supplierId
    : (supplierOptions[0]?.id ?? "");
  const selectedWarehouseId = warehouseOptions.some((item) => item.id === warehouseId)
    ? warehouseId
    : (warehouseOptions[0]?.id ?? "");
  const resolveLineProductId = (productId: string) =>
    productOptions.some((item) => item.id === productId)
      ? productId
      : (productOptions[0]?.id ?? "");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return purchaseOrders.filter((po) => {
      if (tab === "pending") {
        if (
          po.status !== "Draft" &&
          po.status !== "Pending Approval" &&
          po.status !== "Approved" &&
          po.status !== "Sent to Supplier"
        ) {
          return false;
        }
      } else if (tab === "partial" && po.status !== "Partially Received") {
        return false;
      } else if (tab === "overdue" && !isPoOverdue(po)) {
        return false;
      }

      if (
        q &&
        !po.poNumber.toLowerCase().includes(q) &&
        !getSupplierName(po.supplierId).toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [purchaseOrders, tab, search, getSupplierName]);

  const handlePrefillFromReq = (reqId: string) => {
    setRequisitionId(reqId);
    const req = requisitions.find((r) => r.id === reqId);
    if (!req) return;
    setWarehouseId(req.warehouseId);
    setExpectedDeliveryDate(req.neededByDate);
    setLines(
      req.items.map((item, idx) => ({
        id: `pol-req-${idx}-${Date.now()}`,
        productId: item.productId,
        orderedQty: item.requestedQty,
        unitCostCents: item.estimatedUnitCostCents,
      }))
    );
  };

  const draftSubtotalCents = computePoSubtotalCents(
    lines.map((l) => ({
      id: l.id,
      productId: l.productId,
      orderedQty: l.orderedQty,
      acceptedQty: 0,
      damagedQty: 0,
      rejectedQty: 0,
      unitCostCents: l.unitCostCents,
    }))
  );
  const draftDiscountCents = Math.max(0, Math.round((Number(discountDollars) || 0) * 100));
  const draftTaxCents = Math.max(0, Math.round((Number(taxDollars) || 0) * 100));
  const draftTotalCents = Math.max(0, draftSubtotalCents - draftDiscountCents + draftTaxCents);
  const formatDraftCurrency = (cents: number) => {
    const currencyCode = organization.organization?.baseCurrencyCode;
    if (!currencyCode) return formatCents(cents);
    try {
      return new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: currencyCode,
      }).format(cents / 100);
    } catch {
      return `${currencyCode} ${(cents / 100).toFixed(2)}`;
    }
  };

  const handleCreatePo = async (submitForApproval: boolean) => {
    setCreateError(null);
    if (!canWritePurchaseOrders) {
      setCreateError("Your organization membership does not include PURCHASE_ORDER_WRITE.");
      return;
    }
    if (!organization.organizationId) {
      setCreateError("Select an active organization before saving a purchase order.");
      return;
    }
    if (!poNumber.trim()) {
      setCreateError("Enter a purchase order number.");
      return;
    }
    if (requisitionId) {
      setCreateError("The persistent purchase order API does not support linking a requisition yet. Clear the requisition selection to save this draft.");
      return;
    }
    if (draftDiscountCents > 0 || draftTaxCents > 0) {
      setCreateError("The persistent purchase order API does not support aggregate discounts or tax. Set both values to zero to save this draft.");
      return;
    }

    if (!selectedSupplierId || !supplierOptions.some((item) => item.id === selectedSupplierId)) {
      setCreateError("No active persistent supplier is available for this organization.");
      return;
    }
    if (!selectedWarehouseId || !warehouseOptions.some((item) => item.id === selectedWarehouseId)) {
      setCreateError("Choose a warehouse returned for the selected organization.");
      return;
    }
    if (lines.length === 0 || lines.some((line) => !productOptions.some((item) => item.id === resolveLineProductId(line.productId)))) {
      setCreateError("Choose a persistent product for every purchase order line.");
      return;
    }
    if (lines.some((line) => !Number.isFinite(line.orderedQty) || line.orderedQty <= 0 || !Number.isFinite(line.unitCostCents) || line.unitCostCents < 0)) {
      setCreateError("Enter a valid positive quantity and non-negative unit price for every line.");
      return;
    }

    const requestOrganizationId = organization.organizationId;
    const requestGeneration = organizationGenerationRef.current;
    setCreatingScope({ organizationId: requestOrganizationId, generation: requestGeneration });
    try {
      const created = await apiRequest<{ purchaseOrder: { id: string; orderNumber: string; status: string } }>("/api/v1/purchase-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-organization-id": requestOrganizationId },
        body: JSON.stringify({
          organizationId: requestOrganizationId,
          orderNumber: poNumber.trim(),
          supplierId: selectedSupplierId,
          warehouseId: selectedWarehouseId,
          expectedAt: expectedDeliveryDate || null,
          note: notes.trim() || null,
          items: lines.map((line) => ({
            productId: resolveLineProductId(line.productId),
            orderedQuantity: Number(line.orderedQty).toFixed(4),
            unitCost: (Number(line.unitCostCents) / 100).toFixed(4),
          })),
        }),
      });
      if (currentOrganizationIdRef.current !== requestOrganizationId || organizationGenerationRef.current !== requestGeneration) return;

      if (submitForApproval) {
        try {
          const submitted = await apiRequest<{
            purchaseOrder: { id: string; orderNumber: string; status: string };
          }>("/api/v1/purchase-orders", {
            method: "PATCH",
            headers: { "Content-Type": "application/json", "x-organization-id": requestOrganizationId },
            body: JSON.stringify({
              organizationId: requestOrganizationId,
              purchaseOrderId: created.purchaseOrder.id,
              action: "SUBMIT_FOR_APPROVAL",
            }),
          });
          if (submitted.purchaseOrder.status !== LIVE_PO_ACTION_STATUS.SUBMIT_FOR_APPROVAL) {
            throw new Error("The backend did not confirm submission for approval.");
          }
          if (currentOrganizationIdRef.current !== requestOrganizationId || organizationGenerationRef.current !== requestGeneration) return;
          setActionNotice({
            tone: "success",
            text: `Purchase order ${submitted.purchaseOrder.orderNumber} was submitted for approval.`,
          });
        } catch (error) {
          if (currentOrganizationIdRef.current !== requestOrganizationId || organizationGenerationRef.current !== requestGeneration) return;
          setActionNotice({
            tone: "error",
            text: `Purchase order ${created.purchaseOrder.orderNumber} was saved as a persistent draft, but approval submission failed: ${error instanceof Error ? error.message : "request failed"}`,
          });
        }
      } else {
        setActionNotice({
          tone: "success",
          text: `Purchase order ${created.purchaseOrder.orderNumber} was saved as a persistent draft. Payment terms are not stored by the current API.`,
        });
      }
      if (currentOrganizationIdRef.current !== requestOrganizationId || organizationGenerationRef.current !== requestGeneration) return;
      if (organization.organizationId === requestOrganizationId) livePurchaseOrders.refetch();
      setCreateOpen(false);
      setPoNumber("");
      setNotes("");
      setRequisitionId("");
    } catch (error) {
      if (currentOrganizationIdRef.current === requestOrganizationId && organizationGenerationRef.current === requestGeneration) setCreateError(error instanceof Error ? error.message : "Unable to save the purchase order.");
    } finally {
      if (currentOrganizationIdRef.current === requestOrganizationId && organizationGenerationRef.current === requestGeneration) setCreatingScope(null);
    }
  };

  const handleLivePurchaseOrderAction = async (
    purchaseOrder: LivePurchaseOrder,
    action: LivePurchaseOrderAction,
    reason?: string,
  ) => {
    const requestOrganizationId = organization.organizationId;
    const requestGeneration = organizationGenerationRef.current;
    if (!requestOrganizationId) {
      setActionNotice({ tone: "error", text: "Select an active organization before changing a purchase order." });
      return;
    }
    if (transitioningPoId) return;
    setLiveCancelTarget(null);
    setDecisionTarget(null);
    setDecisionReason("");
    setTransitioningPo({ id: purchaseOrder.id, organizationId: requestOrganizationId, generation: requestGeneration });
    setActionNotice(null);
    try {
      const result = await apiRequest<{
        purchaseOrder: { id: string; orderNumber: string; status: string };
      }>("/api/v1/purchase-orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-organization-id": requestOrganizationId },
        body: JSON.stringify({
          organizationId: requestOrganizationId,
          purchaseOrderId: purchaseOrder.id,
          action,
          ...(reason ? { reason } : {}),
        }),
      });
      if (result.purchaseOrder.id !== purchaseOrder.id || result.purchaseOrder.status !== LIVE_PO_ACTION_STATUS[action]) {
        throw new Error("The backend response did not confirm the requested purchase-order status.");
      }
      if (currentOrganizationIdRef.current !== requestOrganizationId || organizationGenerationRef.current !== requestGeneration) return;
      setActionNotice({
        tone: "success",
          text: `${result.purchaseOrder.orderNumber} is now ${result.purchaseOrder.status.replaceAll("_", " ")}.`,
      });
      livePurchaseOrders.refetch();
    } catch (error) {
      if (currentOrganizationIdRef.current !== requestOrganizationId || organizationGenerationRef.current !== requestGeneration) return;
      setActionNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Unable to update the purchase order.",
      });
    } finally {
      if (currentOrganizationIdRef.current === requestOrganizationId && organizationGenerationRef.current === requestGeneration) setTransitioningPo(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchase Orders"
        description="Create vendor orders, track approval & dispatch, and monitor partial receiving progress."
        badge={`${livePurchaseOrders.data?.total ?? 0} Live Orders`}
        actions={
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setActionNotice(null);
              setCreateOpen(true);
            }}
            disabled={!canWritePurchaseOrders || organization.loading}
            title={!canWritePurchaseOrders ? "Requires PURCHASE_ORDER_WRITE permission" : undefined}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3C2A21] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Purchase Order
          </button>
        }
      />

      {actionNotice ? (
        <div
          role="status"
          className={`rounded-lg border px-3 py-2 text-xs ${
            actionNotice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-300 bg-amber-50 text-amber-900"
          }`}
        >
          {actionNotice.text}
        </div>
      ) : null}

      <section className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#1A120B]">Live Purchase Orders</h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span>{livePurchaseOrders.data?.total ?? 0} total purchase orders</span>
            {(livePurchaseOrders.data?.total ?? 0) > LIVE_PO_PAGE_SIZE ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentLivePoPage <= 1 || livePurchaseOrders.loading}
                  onClick={() =>
                    setLivePoPagination({
                      orgId: organization.organizationId,
                      page: Math.max(1, currentLivePoPage - 1),
                    })
                  }
                  className="rounded border border-[#D5CEA3] px-2 py-1 font-semibold text-[#3C2A21] disabled:opacity-50"
                >
                  Prev
                </button>
                <span>
                  Page {currentLivePoPage} /{" "}
                  {Math.max(1, Math.ceil((livePurchaseOrders.data?.total ?? 0) / LIVE_PO_PAGE_SIZE))}
                </span>
                <button
                  type="button"
                  disabled={
                    currentLivePoPage >=
                      Math.max(1, Math.ceil((livePurchaseOrders.data?.total ?? 0) / LIVE_PO_PAGE_SIZE)) ||
                    livePurchaseOrders.loading
                  }
                  onClick={() =>
                    setLivePoPagination({
                      orgId: organization.organizationId,
                      page: currentLivePoPage + 1,
                    })
                  }
                  className="rounded border border-[#D5CEA3] px-2 py-1 font-semibold text-[#3C2A21] disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            ) : null}
          </div>
        </div>
        <LiveDataStatusStrip
          label="Purchase orders"
          loading={organization.loading || livePurchaseOrders.loading}
          error={organization.error || livePurchaseOrders.error}
          empty={!organization.loading && !livePurchaseOrders.loading && !organization.error && !livePurchaseOrders.error && (livePurchaseOrders.data?.total ?? 0) === 0}
          organizationName={organization.organization?.name}
          onRefresh={() => { organization.refetch(); livePurchaseOrders.refetch(); }}
          emptyMessage="No live purchase orders found for this organization."
        />
        {!organization.loading && !livePurchaseOrders.loading && !organization.error && !livePurchaseOrders.error && livePurchaseOrders.data?.items.length ? (
          <div className="mt-3 space-y-3">
            {livePurchaseOrders.data.items.map((po) => (
              <article key={po.id} className="rounded-lg border border-[#D5CEA3]/70 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-[#1A120B]">{po.orderNumber}</h3>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <span className="text-slate-600">{po.status.replaceAll("_", " ")} · Expected {po.expectedAt ? new Date(po.expectedAt).toLocaleDateString() : "—"}</span>
                    {po.status === "DRAFT" && canWritePurchaseOrders ? (
                      <>
                        <button type="button" disabled={transitioningPoId === po.id} onClick={() => void handleLivePurchaseOrderAction(po, "SUBMIT_FOR_APPROVAL")} className="rounded-md border border-[#D5CEA3] px-2.5 py-1.5 font-semibold text-[#3C2A21] hover:bg-[#FAF8F2] disabled:opacity-50">Submit for approval</button>
                        <button type="button" disabled={transitioningPoId === po.id} onClick={() => setLiveCancelTarget(po)} className="rounded-md border border-rose-200 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">Cancel</button>
                      </>
                    ) : null}
                    {po.status === "SUBMITTED" ? (
                      <>
                        {canApprovePurchaseOrders ? (
                          <>
                            <button type="button" disabled={transitioningPoId === po.id} onClick={() => void handleLivePurchaseOrderAction(po, "APPROVE")} className="rounded-md bg-emerald-700 px-2.5 py-1.5 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">Approve</button>
                            <button type="button" disabled={transitioningPoId === po.id} onClick={() => { setDecisionReason(""); setDecisionTarget(po); }} className="rounded-md border border-rose-200 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">Reject</button>
                          </>
                        ) : null}
                        {canWritePurchaseOrders ? <button type="button" disabled={transitioningPoId === po.id} onClick={() => setLiveCancelTarget(po)} className="rounded-md border border-rose-200 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">Cancel</button> : null}
                      </>
                    ) : null}
                    {po.status === "APPROVED" && canWritePurchaseOrders ? (
                      <button type="button" disabled={transitioningPoId === po.id} onClick={() => void handleLivePurchaseOrderAction(po, "SEND_TO_SUPPLIER")} className="rounded-md bg-[#3C2A21]/10 px-2.5 py-1.5 font-semibold text-[#3C2A21] hover:bg-[#3C2A21]/20 disabled:opacity-50">Send PO</button>
                    ) : null}
                    {transitioningPoId === po.id ? <span className="text-slate-500">Updating…</span> : null}
                  </div>
                </div>
                <p className="mt-1 text-slate-600">Supplier: {po.supplier.name} ({po.supplier.code}) · Warehouse: {po.warehouse ? `${po.warehouse.name} (${po.warehouse.code})` : "—"} · {po.items.length} items</p>
                <ul className="mt-2 divide-y divide-[#D5CEA3]/50">
                  {po.items.map((item) => (
                    <li key={item.id} className="py-1.5 text-slate-600">
                      {item.product?.name ?? item.productId} ({item.product?.sku ?? "SKU unavailable"}) · Ordered {item.orderedQuantity} · Received {item.receivedQuantity} · Unit cost {item.unitCost}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
        <p className="font-semibold">Local demo workspace (browser-only sample data)</p>
        <p className="mt-0.5">
          The KPIs and table below use sample procurement state, not your organization database. Use Live Purchase Orders above for persisted create, submit, approve, reject, send, and cancel actions.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="Open / Pending POs"
          value={String(
            purchaseOrders.filter((p) => p.status !== "Received" && p.status !== "Cancelled").length
          )}
          icon={FileText}
          subtitle="Active procurement pipeline"
        />
        <KpiCard
          title="Partially Received"
          value={String(purchaseOrders.filter((p) => p.status === "Partially Received").length)}
          icon={FileText}
          subtitle="Awaiting remaining tranches"
        />
        <KpiCard
          title="Overdue Deliveries"
          value={String(purchaseOrders.filter((p) => isPoOverdue(p)).length)}
          icon={FileText}
          subtitle="Past expected delivery date"
        />
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: "All POs" },
            { id: "pending", label: "Pending / Sent" },
            { id: "partial", label: "Partially Received" },
            { id: "overdue", label: "Overdue" },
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
            placeholder="Search PO # or supplier..."
            className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-1.5 pr-3 pl-9 text-xs text-[#1A120B] outline-none focus:border-[#3C2A21]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No purchase orders match"
              description="Try switching tabs or clearing your search."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">PO #</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold">Expected Date</th>
                  <th className="px-4 py-3 font-semibold">Received / Ordered</th>
                  <th className="px-4 py-3 font-semibold text-right">Total</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((po) => {
                  const overdue = isPoOverdue(po);
                  return (
                    <tr key={po.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3 font-semibold text-[#1A120B]">{po.poNumber}</td>
                      <td className="px-4 py-3 font-medium text-slate-700">
                        {getSupplierName(po.supplierId)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{getWarehouseName(po.warehouseId)}</td>
                      <td className="px-4 py-3">
                        <span className={overdue ? "font-semibold text-red-600" : "text-slate-600"}>
                          {po.expectedDeliveryDate}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {computePoAcceptedQty(po)} / {computePoOrderedQty(po)} (
                        {computePoOutstandingQty(po)} open)
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#1A120B]">
                        {formatCents(computePoTotalCents(po))}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={po.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedPo(po)}
                            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#1A120B]"
                            title="View PO details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create PO Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D5CEA3] bg-white p-6 shadow-xl text-xs">
            <h2 className="text-base font-semibold text-[#1A120B]">Create Purchase Order</h2>
            <p className="mt-1 text-slate-500">
              Persistent drafts use the selected organization’s suppliers, warehouses, and products. Payment terms remain local because the current API has no field for them.
            </p>
            <div className="mt-4 space-y-4">
              <LiveDataStatusStrip
                label="purchase order options"
                loading={liveOptionsLoading}
                error={liveOptionsError}
                empty={Boolean(liveSuppliers.data && liveWarehouses.data && liveProducts.data && (!liveSuppliers.data.items.length || !liveWarehouses.data.items.length || !liveProducts.data.items.length))}
                organizationName={organization.organization?.name}
                onRefresh={() => {
                  organization.refetch();
                  liveSuppliers.refetch();
                  liveWarehouses.refetch();
                  liveProducts.refetch();
                }}
                emptyMessage="A persistent supplier, warehouse, and product are required before a draft can be saved."
              />
              {createError ? (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {createError}
                </p>
              ) : null}
              <div>
                <label className="mb-1 block font-semibold text-[#1A120B]">PO Number</label>
                <input
                  type="text"
                  value={poNumber}
                  onChange={(event) => setPoNumber(event.target.value)}
                  maxLength={100}
                  required
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2"
                />
              </div>
              {approvedRequisitions.length > 0 && (
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">
                    Convert Approved Requisition (Optional)
                  </label>
                  <select
                    value={requisitionId}
                    onChange={(e) => handlePrefillFromReq(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2"
                  >
                    <option value="">— Standalone Purchase Order —</option>
                    {approvedRequisitions.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.requisitionNumber} — {r.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Supplier</label>
                  <select
                    value={selectedSupplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2"
                  >
                    {supplierOptions.map((supplier) => (
                      <option key={supplier.id} value={supplier.id}>
                        {supplier.name} ({supplier.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Destination Warehouse</label>
                  <select
                    value={selectedWarehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2"
                  >
                    {warehouseOptions.map((warehouse) => (
                      <option key={warehouse.id} value={warehouse.id}>
                        {warehouse.name} ({warehouse.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Expected Delivery</label>
                  <input
                    type="date"
                    value={expectedDeliveryDate}
                    onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Payment Terms</label>
                  <input
                    type="text"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-[#1A120B]">
                    Order Lines · Unit price in {organization.organization?.baseCurrencyCode ?? "organization currency"}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        {
                          id: `pol-${Date.now()}`,
                          productId: liveProducts.data?.items[0]?.id ?? "",
                          orderedQty: 10,
                          unitCostCents: 0,
                        },
                      ])
                    }
                    className="font-semibold text-[#3C2A21] hover:underline"
                  >
                    + Add Line
                  </button>
                </div>
                <div className="space-y-2">
                  {lines.map((line) => (
                    <div
                      key={line.id}
                      className="grid grid-cols-12 items-center gap-2 rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] p-2"
                    >
                      <select
                        value={resolveLineProductId(line.productId)}
                        onChange={(e) => {
                          setLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id
                                ? {
                                    ...l,
                                    productId: e.target.value,
                                    unitCostCents: 0,
                                  }
                                : l
                            )
                          );
                        }}
                        className="col-span-4 rounded border border-[#D5CEA3] bg-white px-2 py-1.5"
                      >
                        {productOptions.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.sku} — {product.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={line.orderedQty}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, orderedQty: Number(e.target.value) } : l
                            )
                          )
                        }
                        className="col-span-2 rounded border border-[#D5CEA3] bg-white px-2 py-1.5 text-right"
                      />
                      <label className="col-span-2">
                        <span className="sr-only">Unit price in {organization.organization?.baseCurrencyCode ?? "base currency"}</span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={(line.unitCostCents / 100).toFixed(2)}
                          onChange={(event) =>
                            setLines((prev) =>
                              prev.map((item) =>
                                item.id === line.id
                                  ? { ...item, unitCostCents: Math.round((Number(event.target.value) || 0) * 100) }
                                  : item,
                              ),
                            )
                          }
                          className="w-full rounded border border-[#D5CEA3] bg-white px-2 py-1.5 text-right"
                        />
                      </label>
                      <div className="col-span-3 text-right font-semibold text-[#1A120B]">
                        {formatDraftCurrency(line.orderedQty * line.unitCostCents)}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setLines((prev) =>
                            prev.length > 1 ? prev.filter((l) => l.id !== line.id) : prev
                          )
                        }
                        className="col-span-1 flex justify-center text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                The backend does not persist payment terms, requisition links, or aggregate discount/tax. Requisition linking and non-zero discount or tax are blocked for persistent draft creation.
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Discount ($)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={discountDollars}
                    onChange={(e) => setDiscountDollars(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#1A120B]">Estimated Tax ($)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={taxDollars}
                    onChange={(e) => setTaxDollars(e.target.value)}
                    className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#D5CEA3] bg-[#FAF8F2] p-3 text-right">
                <div className="text-slate-600">Subtotal: {formatDraftCurrency(draftSubtotalCents)}</div>
                <div className="text-sm font-bold text-[#1A120B]">
                  PO Total: {formatDraftCurrency(draftTotalCents)}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#1A120B]">Delivery Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-[#D5CEA3] px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={creating || !organization.organizationId || !canWritePurchaseOrders}
                  onClick={() => void handleCreatePo(false)}
                  className="rounded-lg border border-[#1A120B] px-4 py-2 font-semibold text-[#1A120B] hover:bg-[#FAF8F2]"
                >
                  {creating ? "Saving…" : "Save Draft"}
                </button>
                <button
                  type="button"
                  disabled={creating || !organization.organizationId || !canWritePurchaseOrders}
                  onClick={() => void handleCreatePo(true)}
                  className="rounded-lg bg-[#1A120B] px-4 py-2 font-semibold text-white hover:bg-[#3C2A21]"
                >
                  Submit for Approval
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PO Details Modal */}
      {selectedPo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D5CEA3] bg-white p-6 shadow-xl text-xs">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-[#1A120B]">{selectedPo.poNumber}</h2>
                  <StatusBadge status={selectedPo.status} />
                </div>
                <p className="mt-0.5 text-slate-500">
                  {getSupplierName(selectedPo.supplierId)} ? {getWarehouseName(selectedPo.warehouseId)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPo(null)}
                className="rounded-lg border border-[#D5CEA3] px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-[#D5CEA3] bg-[#FAF8F2] p-3">
              <div>
                <span className="text-slate-500">Order Date:</span>{" "}
                <strong>{selectedPo.orderDate}</strong>
              </div>
              <div>
                <span className="text-slate-500">Expected Delivery:</span>{" "}
                <strong>{selectedPo.expectedDeliveryDate}</strong>
              </div>
              <div>
                <span className="text-slate-500">Payment Terms:</span>{" "}
                <strong>{selectedPo.paymentTerms}</strong>
              </div>
              <div>
                <span className="text-slate-500">Approved By:</span>{" "}
                <strong>{selectedPo.approvedBy ?? "Pending"}</strong>
              </div>
            </div>

            <table className="mt-4 w-full text-left">
              <thead className="border-b border-[#D5CEA3] text-slate-500">
                <tr>
                  <th className="py-2 font-semibold">Product</th>
                  <th className="py-2 font-semibold text-right">Ordered</th>
                  <th className="py-2 font-semibold text-right">Accepted</th>
                  <th className="py-2 font-semibold text-right">Unit Cost</th>
                  <th className="py-2 font-semibold text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedPo.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2">
                      <div className="font-medium text-[#1A120B]">{getProductName(item.productId)}</div>
                      <div className="text-[11px] text-slate-500">{getProductSku(item.productId)}</div>
                    </td>
                    <td className="py-2 text-right">{item.orderedQty}</td>
                    <td className="py-2 text-right">{item.acceptedQty}</td>
                    <td className="py-2 text-right">{formatCents(item.unitCostCents)}</td>
                    <td className="py-2 text-right font-semibold text-[#1A120B]">
                      {formatCents(item.orderedQty * item.unitCostCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-3 rounded-xl border border-[#D5CEA3] bg-[#FAF8F2] p-3 text-right">
              <div>Subtotal: {formatCents(computePoSubtotalCents(selectedPo.items))}</div>
              <div>Discount: -{formatCents(selectedPo.discountCents)}</div>
              <div>Tax: +{formatCents(selectedPo.taxCents)}</div>
              <div className="mt-1 text-sm font-bold text-[#1A120B]">
                Total: {formatCents(computePoTotalCents(selectedPo))}
              </div>
            </div>

            {(() => {
              const linkedGrns = grns.filter((g) => g.poId === selectedPo.id);
              if (linkedGrns.length === 0) return null;
              return (
                <div className="mt-4">
                  <h3 className="font-semibold text-[#1A120B]">Linked Warehouse GRNs (Read-Only)</h3>
                  <div className="mt-2 space-y-2">
                    {linkedGrns.map((g) => (
                      <div
                        key={g.id}
                        className="flex items-center justify-between rounded-lg border border-[#D5CEA3] px-3 py-2"
                      >
                        <div>
                          <span className="font-semibold text-[#1A120B]">{g.grnNumber}</span> ·{" "}
                          {g.receivedDate} · Bin {g.locationCode}
                        </div>
                        <div className="text-slate-600">
                          Accepted: {g.acceptedQty} | Damaged: {g.damagedQty}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(liveCancelTarget)}
        title="Cancel Purchase Order"
        description={liveCancelTarget ? `Cancel persistent purchase order ${liveCancelTarget.orderNumber}? This transition will be recorded in the organization audit log.` : ""}
        confirmLabel="Cancel PO"
        confirmTone="danger"
        onConfirm={() => {
          if (liveCancelTarget) void handleLivePurchaseOrderAction(liveCancelTarget, "CANCEL");
        }}
        onClose={() => setLiveCancelTarget(null)}
      />

      {decisionTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="reject-po-title" className="w-full max-w-md rounded-2xl border border-[#D5CEA3] bg-white p-5 shadow-xl">
            <h2 id="reject-po-title" className="text-base font-semibold text-[#1A120B]">Reject {decisionTarget.orderNumber}</h2>
            <p className="mt-1 text-xs text-slate-600">A rejection returns the order to DRAFT for revision. The reason, actor, and timestamp are saved in the persistent audit log.</p>
            <label className="mt-4 block text-xs font-semibold text-[#1A120B]">
              Rejection reason
              <textarea rows={3} required value={decisionReason} onChange={(event) => setDecisionReason(event.target.value)} className="mt-1 w-full rounded-lg border border-[#D5CEA3] px-3 py-2 font-normal" />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setDecisionTarget(null)} className="rounded-lg border border-[#D5CEA3] px-3.5 py-2 text-xs font-semibold text-slate-600">Keep submitted</button>
              <button type="button" disabled={!decisionReason.trim() || transitioningPoId === decisionTarget.id} onClick={() => void handleLivePurchaseOrderAction(decisionTarget, "REJECT", decisionReason.trim())} className="rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50">Reject PO</button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
