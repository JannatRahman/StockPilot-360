import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import {
  loadApAgingReportScoped,
  loadApSnapshotData,
  loadApSupplierBalancesScoped,
} from "./accounts-payable.service";
import { formatUtcIsoDate, parseUtcIsoDate, toUtcDateOnly } from "./ap-math";
import { assertFinancePermission, type VerifiedFinanceActor } from "./auth";
import {
  computeLayerValuation,
  computeWeightedAverageUnitCost,
} from "./costing-math";
import {
  addDecimalStrings,
  compareDecimalStrings,
  multiplyDecimalStringsHalfUp,
  subtractDecimalStrings,
} from "./decimal";
import { FinanceServiceError } from "./errors";
import { PostgresFxRateProvider, type FxRateProvider } from "./fx-provider";

export interface FinancialReportQueryOptions {
  supplierId?: string;
  warehouseId?: string;
  productId?: string;
  currencyCode?: string;
  status?: string;
  costType?: "FREIGHT" | "CUSTOMS_DUTY" | "INSURANCE" | "HANDLING" | "OTHER";
  allocationMethod?: "QUANTITY" | "VALUE" | "WEIGHT" | "VOLUME";
  eventType?: string;
  fromDate?: string;
  toDate?: string;
  asOfDate?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

function parseReportDate(iso: string | undefined, field: string): Date | undefined {
  if (!iso) return undefined;
  try {
    return parseUtcIsoDate(iso);
  } catch {
    throw new FinanceServiceError(
      400,
      "INVALID_DATE",
      `Invalid ${field} "${iso}". Expected YYYY-MM-DD.`,
    );
  }
}

function resolveAsOf(asOfDate?: string): Date {
  return parseReportDate(asOfDate, "asOfDate") ?? toUtcDateOnly(new Date());
}

function normalizePagination(options: FinancialReportQueryOptions) {
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));
  return { page, pageSize, skip: (page - 1) * pageSize };
}

function assertReportRead(actor: VerifiedFinanceActor): void {
  assertFinancePermission(actor, "FINANCE_REPORT_READ");
}

// ============================================================================
// 1. SUPPLIER INVOICE REPORT
// ============================================================================

export async function getSupplierInvoiceReport(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: FinancialReportQueryOptions = {},
) {
  assertReportRead(actor);
  const { page, pageSize, skip } = normalizePagination(options);
  const fromDate = parseReportDate(options.fromDate, "fromDate");
  const toDate = parseReportDate(options.toDate, "toDate");
  const sortOrder = options.sortOrder === "asc" ? "asc" : "desc";

  const where: Prisma.SupplierInvoiceWhereInput = {
    organizationId: actor.organizationId,
    ...(options.supplierId ? { supplierId: options.supplierId } : {}),
    ...(options.currencyCode ? { currencyCode: options.currencyCode.toUpperCase() } : {}),
    ...(options.status &&
    ["DRAFT", "SUBMITTED", "APPROVED", "POSTED", "CANCELLED"].includes(options.status)
      ? {
          status: options.status as
            | "DRAFT"
            | "SUBMITTED"
            | "APPROVED"
            | "POSTED"
            | "CANCELLED",
        }
      : {}),
    ...(fromDate || toDate
      ? {
          invoiceDate: {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lte: toDate } : {}),
          },
        }
      : {}),
  };

  let orderBy: Prisma.SupplierInvoiceOrderByWithRelationInput[];
  switch (options.sortBy) {
    case "dueDate":
      orderBy = [{ dueDate: sortOrder }, { invoiceNumber: "asc" }, { id: "asc" }];
      break;
    case "totalAmount":
      orderBy = [{ totalAmount: sortOrder }, { invoiceNumber: "asc" }, { id: "asc" }];
      break;
    case "invoiceNumber":
      orderBy = [{ invoiceNumber: sortOrder }, { id: "asc" }];
      break;
    default:
      orderBy = [{ invoiceDate: sortOrder }, { invoiceNumber: "asc" }, { id: "asc" }];
  }

  const allMatching = await prisma.supplierInvoice.findMany({
    where,
    select: {
      currencyCode: true,
      subtotal: true,
      taxTotal: true,
      totalAmount: true,
      settledAmount: true,
      outstandingAmount: true,
      status: true,
    },
  });

  const byCurrency = new Map<
    string,
    {
      currencyCode: string;
      invoiceCount: number;
      subtotalTotal: string;
      taxTotal: string;
      invoicedTotal: string;
      settledTotal: string;
      outstandingTotal: string;
    }
  >();

  for (const inv of allMatching) {
    const existing = byCurrency.get(inv.currencyCode) ?? {
      currencyCode: inv.currencyCode,
      invoiceCount: 0,
      subtotalTotal: "0.0000",
      taxTotal: "0.0000",
      invoicedTotal: "0.0000",
      settledTotal: "0.0000",
      outstandingTotal: "0.0000",
    };
    existing.invoiceCount += 1;
    existing.subtotalTotal = addDecimalStrings(existing.subtotalTotal, inv.subtotal.toString(), 4);
    existing.taxTotal = addDecimalStrings(existing.taxTotal, inv.taxTotal.toString(), 4);
    existing.invoicedTotal = addDecimalStrings(existing.invoicedTotal, inv.totalAmount.toString(), 4);
    existing.settledTotal = addDecimalStrings(existing.settledTotal, inv.settledAmount.toString(), 4);
    existing.outstandingTotal = addDecimalStrings(existing.outstandingTotal, inv.outstandingAmount.toString(), 4);
    byCurrency.set(inv.currencyCode, existing);
  }

  const pageRows = await prisma.supplierInvoice.findMany({
    where,
    include: {
      supplier: { select: { id: true, code: true, name: true } },
    },
    orderBy,
    skip,
    take: pageSize,
  });

  return {
    items: pageRows.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      supplierId: inv.supplierId,
      supplierCode: inv.supplier.code,
      supplierName: inv.supplier.name,
      currencyCode: inv.currencyCode,
      status: inv.status,
      isNonPo: inv.isNonPo,
      invoiceDate: formatUtcIsoDate(inv.invoiceDate),
      dueDate: formatUtcIsoDate(inv.dueDate),
      subtotal: addDecimalStrings("0", inv.subtotal.toString(), 4),
      taxTotal: addDecimalStrings("0", inv.taxTotal.toString(), 4),
      totalAmount: addDecimalStrings("0", inv.totalAmount.toString(), 4),
      baseTotalAmount: addDecimalStrings("0", inv.baseTotalAmount.toString(), 4),
      fxRate: inv.fxRate ? inv.fxRate.toString() : null,
      settledAmount: addDecimalStrings("0", inv.settledAmount.toString(), 4),
      outstandingAmount: addDecimalStrings("0", inv.outstandingAmount.toString(), 4),
    })),
    total: allMatching.length,
    page,
    pageSize,
    currencySummaries: Array.from(byCurrency.values()).sort((a, b) =>
      a.currencyCode.localeCompare(b.currencyCode),
    ),
  };
}

// ============================================================================
// 2. SUPPLIER PAYMENT REPORT
// ============================================================================

export async function getSupplierPaymentReport(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: FinancialReportQueryOptions = {},
) {
  assertReportRead(actor);
  const { page, pageSize, skip } = normalizePagination(options);
  const fromDate = parseReportDate(options.fromDate, "fromDate");
  const toDate = parseReportDate(options.toDate, "toDate");
  const sortOrder = options.sortOrder === "asc" ? "asc" : "desc";

  const where: Prisma.SupplierPaymentWhereInput = {
    organizationId: actor.organizationId,
    ...(options.supplierId ? { supplierId: options.supplierId } : {}),
    ...(options.currencyCode ? { currencyCode: options.currencyCode.toUpperCase() } : {}),
    ...(options.status &&
    ["DRAFT", "POSTED", "REVERSED", "CANCELLED"].includes(options.status)
      ? {
          status: options.status as "DRAFT" | "POSTED" | "REVERSED" | "CANCELLED",
        }
      : {}),
    ...(fromDate || toDate
      ? {
          paymentDate: {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lte: toDate } : {}),
          },
        }
      : {}),
  };

  let orderBy: Prisma.SupplierPaymentOrderByWithRelationInput[];
  switch (options.sortBy) {
    case "amount":
      orderBy = [{ amount: sortOrder }, { paymentNumber: "asc" }, { id: "asc" }];
      break;
    case "paymentNumber":
      orderBy = [{ paymentNumber: sortOrder }, { id: "asc" }];
      break;
    default:
      orderBy = [{ paymentDate: sortOrder }, { paymentNumber: "asc" }, { id: "asc" }];
  }

  const allMatching = await prisma.supplierPayment.findMany({
    where,
    select: {
      currencyCode: true,
      status: true,
      amount: true,
      allocatedAmount: true,
      unallocatedAmount: true,
    },
  });

  const byCurrency = new Map<
    string,
    {
      currencyCode: string;
      paymentCount: number;
      postedAmountTotal: string;
      allocatedTotal: string;
      unallocatedCreditTotal: string;
      reversedAmountTotal: string;
    }
  >();

  for (const p of allMatching) {
    const existing = byCurrency.get(p.currencyCode) ?? {
      currencyCode: p.currencyCode,
      paymentCount: 0,
      postedAmountTotal: "0.0000",
      allocatedTotal: "0.0000",
      unallocatedCreditTotal: "0.0000",
      reversedAmountTotal: "0.0000",
    };
    existing.paymentCount += 1;
    if (p.status === "POSTED") {
      existing.postedAmountTotal = addDecimalStrings(existing.postedAmountTotal, p.amount.toString(), 4);
      existing.allocatedTotal = addDecimalStrings(existing.allocatedTotal, p.allocatedAmount.toString(), 4);
      existing.unallocatedCreditTotal = addDecimalStrings(
        existing.unallocatedCreditTotal,
        p.unallocatedAmount.toString(),
        4,
      );
    } else if (p.status === "REVERSED") {
      existing.reversedAmountTotal = addDecimalStrings(existing.reversedAmountTotal, p.amount.toString(), 4);
    }
    byCurrency.set(p.currencyCode, existing);
  }

  const pageRows = await prisma.supplierPayment.findMany({
    where,
    include: {
      supplier: { select: { id: true, code: true, name: true } },
      reversal: { select: { reversalNumber: true, reversalDate: true, reason: true } },
    },
    orderBy,
    skip,
    take: pageSize,
  });

  return {
    items: pageRows.map((p) => ({
      id: p.id,
      paymentNumber: p.paymentNumber,
      supplierId: p.supplierId,
      supplierCode: p.supplier.code,
      supplierName: p.supplier.name,
      currencyCode: p.currencyCode,
      status: p.status,
      paymentMethod: p.paymentMethod,
      paymentReference: p.paymentReference,
      paymentDate: formatUtcIsoDate(p.paymentDate),
      amount: addDecimalStrings("0", p.amount.toString(), 4),
      baseAmount: p.baseAmount ? addDecimalStrings("0", p.baseAmount.toString(), 4) : null,
      fxRate: p.fxRate ? p.fxRate.toString() : null,
      allocatedAmount: addDecimalStrings("0", p.allocatedAmount.toString(), 4),
      unallocatedAmount: addDecimalStrings("0", p.unallocatedAmount.toString(), 4),
      reversal: p.reversal
        ? {
            reversalNumber: p.reversal.reversalNumber,
            reversalDate: formatUtcIsoDate(p.reversal.reversalDate),
            reason: p.reversal.reason,
          }
        : null,
    })),
    total: allMatching.length,
    page,
    pageSize,
    currencySummaries: Array.from(byCurrency.values()).sort((a, b) =>
      a.currencyCode.localeCompare(b.currencyCode),
    ),
  };
}

// ============================================================================
// 3. ACCOUNTS PAYABLE AGING (REUSE AUTHORITATIVE 5F-5 ENGINE)
// ============================================================================

export async function getApAgingAnalyticsReport(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: FinancialReportQueryOptions = {},
) {
  assertReportRead(actor);
  return loadApAgingReportScoped(prisma, actor.organizationId, {
    supplierId: options.supplierId,
    currencyCode: options.currencyCode,
    asOfDate: options.asOfDate,
    page: options.page,
    pageSize: options.pageSize,
  });
}

// ============================================================================
// 4. SUPPLIER OUTSTANDING BALANCES (REUSE AUTHORITATIVE 5F-5 ENGINE)
// ============================================================================

export async function getSupplierOutstandingBalancesReport(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: FinancialReportQueryOptions = {},
) {
  assertReportRead(actor);
  return loadApSupplierBalancesScoped(prisma, actor.organizationId, {
    supplierId: options.supplierId,
    currencyCode: options.currencyCode,
    asOfDate: options.asOfDate,
    page: options.page,
    pageSize: options.pageSize,
  });
}

// ============================================================================
// 5. INVENTORY VALUATION (LIVE OR HISTORICAL AS-OF-DATE)
// ============================================================================

export async function getInventoryValuationReport(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: FinancialReportQueryOptions = {},
) {
  assertReportRead(actor);
  const { page, pageSize } = normalizePagination(options);
  const normalizedCurrency = options.currencyCode?.toUpperCase();
  const asOfDateObj = options.asOfDate ? resolveAsOf(options.asOfDate) : null;

  interface ValuationRow {
    warehouseId: string;
    warehouseCode: string;
    warehouseName: string;
    productId: string;
    productSku: string;
    productName: string;
    currencyCode: string;
    quantityOnHand: string;
    totalValuation: string;
    weightedAvgUnitCost: string;
    openLayerCount: number;
  }

  const byPool = new Map<string, ValuationRow>();

  if (asOfDateObj) {
    // Reconstruct historical valuation from append-only InventoryCostEvent ledger <= asOfDate
    const events = await prisma.inventoryCostEvent.findMany({
      where: {
        organizationId: actor.organizationId,
        businessDate: { lte: asOfDateObj },
        ...(options.warehouseId ? { warehouseId: options.warehouseId } : {}),
        ...(options.productId ? { productId: options.productId } : {}),
      },
      include: {
        warehouse: { select: { id: true, code: true, name: true } },
        product: { select: { id: true, sku: true, name: true } },
        layer: { select: { id: true, currencyCode: true } },
      },
      orderBy: [{ businessDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    });

    const org = await prisma.organization.findUnique({
      where: { id: actor.organizationId },
      select: { baseCurrencyCode: true },
    });
    const fallbackCurrency = org?.baseCurrencyCode ?? "BDT";
    const layerIdsSeen = new Map<string, Set<string>>();

    for (const e of events) {
      const currencyCode = e.layer?.currencyCode ?? fallbackCurrency;
      if (normalizedCurrency && currencyCode !== normalizedCurrency) continue;
      const key = `${e.warehouseId}::${e.productId}::${currencyCode}`;
      const existing = byPool.get(key) ?? {
        warehouseId: e.warehouseId,
        warehouseCode: e.warehouse.code,
        warehouseName: e.warehouse.name,
        productId: e.productId,
        productSku: e.product.sku,
        productName: e.product.name,
        currencyCode,
        quantityOnHand: "0.0000",
        totalValuation: "0.0000",
        weightedAvgUnitCost: "0.000000",
        openLayerCount: 0,
      };
      existing.quantityOnHand = addDecimalStrings(existing.quantityOnHand, e.quantityDelta.toString(), 4);
      existing.totalValuation = addDecimalStrings(existing.totalValuation, e.valueDelta.toString(), 4);
      byPool.set(key, existing);

      if (e.layerId) {
        const set = layerIdsSeen.get(key) ?? new Set<string>();
        set.add(e.layerId);
        layerIdsSeen.set(key, set);
      }
    }

    for (const [key, row] of byPool.entries()) {
      row.openLayerCount = layerIdsSeen.get(key)?.size ?? 0;
    }
  } else {
    // Current authoritative valuation directly from open InventoryCostLayer records
    const layers = await prisma.inventoryCostLayer.findMany({
      where: {
        organizationId: actor.organizationId,
        isClosed: false,
        remainingQty: { gt: 0 },
        ...(options.warehouseId ? { warehouseId: options.warehouseId } : {}),
        ...(options.productId ? { productId: options.productId } : {}),
        ...(normalizedCurrency ? { currencyCode: normalizedCurrency } : {}),
      },
      include: {
        warehouse: { select: { id: true, code: true, name: true } },
        product: { select: { id: true, sku: true, name: true } },
      },
      orderBy: [{ warehouseId: "asc" }, { productId: "asc" }, { receivedAt: "asc" }, { id: "asc" }],
    });

    for (const layer of layers) {
      const key = `${layer.warehouseId}::${layer.productId}::${layer.currencyCode}`;
      const existing = byPool.get(key) ?? {
        warehouseId: layer.warehouseId,
        warehouseCode: layer.warehouse.code,
        warehouseName: layer.warehouse.name,
        productId: layer.productId,
        productSku: layer.product.sku,
        productName: layer.product.name,
        currencyCode: layer.currencyCode,
        quantityOnHand: "0.0000",
        totalValuation: "0.0000",
        weightedAvgUnitCost: "0.000000",
        openLayerCount: 0,
      };
      const qty = layer.remainingQty.toString();
      const val = computeLayerValuation(qty, layer.effectiveUnitCost.toString());
      existing.quantityOnHand = addDecimalStrings(existing.quantityOnHand, qty, 4);
      existing.totalValuation = addDecimalStrings(existing.totalValuation, val, 4);
      existing.openLayerCount += 1;
      byPool.set(key, existing);
    }
  }

  const allRows = Array.from(byPool.values())
    .filter((r) => compareDecimalStrings(r.quantityOnHand, "0.0000", 4) > 0)
    .map((r) => ({
      ...r,
      weightedAvgUnitCost: computeWeightedAverageUnitCost(r.quantityOnHand, r.totalValuation),
    }))
    .sort((a, b) => {
      const wCmp = a.warehouseCode.localeCompare(b.warehouseCode);
      if (wCmp !== 0) return wCmp;
      const pCmp = a.productSku.localeCompare(b.productSku);
      if (pCmp !== 0) return pCmp;
      return a.currencyCode.localeCompare(b.currencyCode);
    });

  const byCurrency = new Map<
    string,
    { currencyCode: string; totalQuantity: string; totalValuation: string; poolCount: number }
  >();
  for (const r of allRows) {
    const cur = byCurrency.get(r.currencyCode) ?? {
      currencyCode: r.currencyCode,
      totalQuantity: "0.0000",
      totalValuation: "0.0000",
      poolCount: 0,
    };
    cur.totalQuantity = addDecimalStrings(cur.totalQuantity, r.quantityOnHand, 4);
    cur.totalValuation = addDecimalStrings(cur.totalValuation, r.totalValuation, 4);
    cur.poolCount += 1;
    byCurrency.set(r.currencyCode, cur);
  }

  const start = (page - 1) * pageSize;
  return {
    asOfDate: asOfDateObj ? formatUtcIsoDate(asOfDateObj) : formatUtcIsoDate(toUtcDateOnly(new Date())),
    mode: asOfDateObj ? "AS_OF_LEDGER" : "LIVE_OPEN_LAYERS",
    items: allRows.slice(start, start + pageSize),
    total: allRows.length,
    page,
    pageSize,
    currencySummaries: Array.from(byCurrency.values()).sort((a, b) =>
      a.currencyCode.localeCompare(b.currencyCode),
    ),
  };
}

// ============================================================================
// 6. FIFO COST HISTORY REPORT
// ============================================================================

export async function getFifoCostHistoryReport(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: FinancialReportQueryOptions = {},
) {
  assertReportRead(actor);
  const { page, pageSize, skip } = normalizePagination(options);
  const fromDate = parseReportDate(options.fromDate, "fromDate");
  const toDate = parseReportDate(options.toDate, "toDate");
  const sortOrder = options.sortOrder === "desc" ? "desc" : "asc";

  const where: Prisma.InventoryCostEventWhereInput = {
    organizationId: actor.organizationId,
    ...(options.warehouseId ? { warehouseId: options.warehouseId } : {}),
    ...(options.productId ? { productId: options.productId } : {}),
    ...(options.eventType
      ? { eventType: options.eventType as Prisma.InventoryCostEventWhereInput["eventType"] }
      : {}),
    ...(fromDate || toDate
      ? {
          businessDate: {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lte: toDate } : {}),
          },
        }
      : {}),
  };

  const allEvents = await prisma.inventoryCostEvent.findMany({
    where,
    select: { quantityDelta: true, valueDelta: true, eventType: true },
  });

  let totalPositiveQty = "0.0000";
  let totalNegativeQty = "0.0000";
  let netValueDelta = "0.0000";
  for (const e of allEvents) {
    const q = e.quantityDelta.toString();
    if (compareDecimalStrings(q, "0.0000", 4) >= 0) {
      totalPositiveQty = addDecimalStrings(totalPositiveQty, q, 4);
    } else {
      totalNegativeQty = addDecimalStrings(totalNegativeQty, q, 4);
    }
    netValueDelta = addDecimalStrings(netValueDelta, e.valueDelta.toString(), 4);
  }

  const pageRows = await prisma.inventoryCostEvent.findMany({
    where,
    include: {
      warehouse: { select: { id: true, code: true, name: true } },
      product: { select: { id: true, sku: true, name: true } },
      layer: { select: { id: true, currencyCode: true, sourceType: true, originLayerId: true } },
    },
    orderBy: [{ businessDate: sortOrder }, { createdAt: sortOrder }, { id: "asc" }],
    skip,
    take: pageSize,
  });

  return {
    items: pageRows.map((e) => ({
      id: e.id,
      businessDate: formatUtcIsoDate(e.businessDate),
      eventType: e.eventType,
      warehouseId: e.warehouseId,
      warehouseCode: e.warehouse.code,
      productId: e.productId,
      productSku: e.product.sku,
      layerId: e.layerId,
      originLayerId: e.layer?.originLayerId ?? null,
      currencyCode: e.layer?.currencyCode ?? null,
      quantityDelta: addDecimalStrings("0", e.quantityDelta.toString(), 4),
      unitCost: addDecimalStrings("0", e.unitCost.toString(), 6),
      valueDelta: addDecimalStrings("0", e.valueDelta.toString(), 4),
      stockMovementId: e.stockMovementId,
      referenceType: e.referenceType,
      referenceId: e.referenceId,
      note: e.note,
    })),
    total: allEvents.length,
    page,
    pageSize,
    summary: {
      totalPositiveQty,
      totalNegativeQty,
      netValueDelta,
    },
  };
}

// ============================================================================
// 7. COST OF GOODS SOLD (COGS) REPORT
// ============================================================================

export async function getCogsReport(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: FinancialReportQueryOptions = {},
) {
  assertReportRead(actor);
  const { page, pageSize } = normalizePagination(options);
  const fromDate = parseReportDate(options.fromDate, "fromDate");
  const toDate = parseReportDate(options.toDate, "toDate");
  const normalizedCurrency = options.currencyCode?.toUpperCase();

  // Join through FulfillmentItem -> Fulfillment to filter accurately on business dispatchDate
  const consumptions = await prisma.fifoConsumption.findMany({
    where: {
      organizationId: actor.organizationId,
      sourceType: "SALES_FULFILLMENT",
      ...(options.warehouseId ? { warehouseId: options.warehouseId } : {}),
      ...(options.productId ? { productId: options.productId } : {}),
      ...(normalizedCurrency
        ? { layer: { currencyCode: normalizedCurrency } }
        : {}),
    },
    include: {
      warehouse: { select: { id: true, code: true, name: true } },
      product: { select: { id: true, sku: true, name: true } },
      layer: { select: { id: true, currencyCode: true, receivedAt: true } },
    },
    orderBy: [{ consumedAt: "desc" }, { id: "asc" }],
  });

  // Load fulfillmentItem dates in one query
  const fItemIds = [...new Set(consumptions.map((c) => c.sourceId))];
  const fItems =
    fItemIds.length > 0
      ? await prisma.fulfillmentItem.findMany({
          where: { organizationId: actor.organizationId, id: { in: fItemIds } },
          include: {
            fulfillment: {
              select: {
                id: true,
                fulfillmentNo: true,
                dispatchDate: true,
                salesOrder: { select: { orderNumber: true } },
              },
            },
          },
        })
      : [];
  const fItemMap = new Map(fItems.map((fi) => [fi.id, fi]));

  const filtered = consumptions
    .map((c) => {
      const fi = fItemMap.get(c.sourceId);
      const dispatchDate = fi?.fulfillment.dispatchDate ?? toUtcDateOnly(c.consumedAt);
      return { c, fi, dispatchDate };
    })
    .filter((entry) => {
      const ms = entry.dispatchDate.getTime();
      if (fromDate && ms < fromDate.getTime()) return false;
      if (toDate && ms > toDate.getTime()) return false;
      return true;
    })
    .sort((a, b) => {
      const dCmp = b.dispatchDate.getTime() - a.dispatchDate.getTime();
      if (dCmp !== 0) return dCmp;
      return a.c.id.localeCompare(b.c.id);
    });

  const byCurrency = new Map<
    string,
    { currencyCode: string; totalQuantitySold: string; totalCogs: string; consumptionLines: number }
  >();
  const byProduct = new Map<
    string,
    {
      productId: string;
      productSku: string;
      productName: string;
      currencyCode: string;
      quantitySold: string;
      totalCogs: string;
    }
  >();

  for (const { c } of filtered) {
    const cur = c.layer.currencyCode;
    const qty = c.quantityConsumed.toString();
    const cost = c.totalCost.toString();

    const curRow = byCurrency.get(cur) ?? {
      currencyCode: cur,
      totalQuantitySold: "0.0000",
      totalCogs: "0.0000",
      consumptionLines: 0,
    };
    curRow.totalQuantitySold = addDecimalStrings(curRow.totalQuantitySold, qty, 4);
    curRow.totalCogs = addDecimalStrings(curRow.totalCogs, cost, 4);
    curRow.consumptionLines += 1;
    byCurrency.set(cur, curRow);

    const pKey = `${c.productId}::${cur}`;
    const pRow = byProduct.get(pKey) ?? {
      productId: c.productId,
      productSku: c.product.sku,
      productName: c.product.name,
      currencyCode: cur,
      quantitySold: "0.0000",
      totalCogs: "0.0000",
    };
    pRow.quantitySold = addDecimalStrings(pRow.quantitySold, qty, 4);
    pRow.totalCogs = addDecimalStrings(pRow.totalCogs, cost, 4);
    byProduct.set(pKey, pRow);
  }

  const start = (page - 1) * pageSize;
  return {
    items: filtered.slice(start, start + pageSize).map(({ c, fi, dispatchDate }) => ({
      consumptionId: c.id,
      dispatchDate: formatUtcIsoDate(dispatchDate),
      fulfillmentNo: fi?.fulfillment.fulfillmentNo ?? null,
      salesOrderNumber: fi?.fulfillment.salesOrder.orderNumber ?? null,
      warehouseCode: c.warehouse.code,
      productId: c.productId,
      productSku: c.product.sku,
      productName: c.product.name,
      layerId: c.layerId,
      layerReceivedAt: c.layer.receivedAt.toISOString(),
      currencyCode: c.layer.currencyCode,
      quantityConsumed: addDecimalStrings("0", c.quantityConsumed.toString(), 4),
      unitCost: addDecimalStrings("0", c.unitCost.toString(), 6),
      totalCost: addDecimalStrings("0", c.totalCost.toString(), 4),
    })),
    total: filtered.length,
    page,
    pageSize,
    currencySummaries: Array.from(byCurrency.values()).sort((a, b) =>
      a.currencyCode.localeCompare(b.currencyCode),
    ),
    productSummaries: Array.from(byProduct.values()).sort((a, b) =>
      a.productSku.localeCompare(b.productSku),
    ),
  };
}

// ============================================================================
// 8. REALIZED FX GAIN / LOSS REPORT
// ============================================================================

export async function getRealizedFxReport(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: FinancialReportQueryOptions = {},
) {
  assertReportRead(actor);
  const { page, pageSize } = normalizePagination(options);
  const asOfDate = resolveAsOf(options.asOfDate);
  const fromDate = parseReportDate(options.fromDate, "fromDate");
  const toDate = parseReportDate(options.toDate, "toDate");
  const normalizedCurrency = options.currencyCode?.toUpperCase();

  const org = await prisma.organization.findUnique({
    where: { id: actor.organizationId },
    select: { baseCurrencyCode: true },
  });

  const allocations = await prisma.paymentAllocation.findMany({
    where: {
      organizationId: actor.organizationId,
      payment: {
        status: { in: ["POSTED", "REVERSED"] },
        paymentDate: {
          lte: toDate && toDate.getTime() < asOfDate.getTime() ? toDate : asOfDate,
          ...(fromDate ? { gte: fromDate } : {}),
        },
        ...(options.supplierId ? { supplierId: options.supplierId } : {}),
      },
      ...(normalizedCurrency ? { invoice: { currencyCode: normalizedCurrency } } : {}),
    },
    include: {
      payment: {
        select: {
          paymentNumber: true,
          paymentDate: true,
          currencyCode: true,
          supplier: { select: { id: true, code: true, name: true } },
        },
      },
      invoice: {
        select: {
          invoiceNumber: true,
          currencyCode: true,
          fxRate: true,
        },
      },
      reversal: { select: { reversalDate: true } },
    },
    orderBy: [{ allocatedAt: "asc" }, { id: "asc" }],
  });

  const asOfMs = asOfDate.getTime();
  const active = allocations.filter(
    (a) =>
      !(
        a.reversal !== null &&
        toUtcDateOnly(a.reversal.reversalDate).getTime() <= asOfMs
      ),
  );

  let totalGainBase = "0.0000";
  let totalLossBase = "0.0000";
  let netRealizedFxBase = "0.0000";
  const byCurrency = new Map<
    string,
    { currencyCode: string; gainBase: string; lossBase: string; netFxBase: string; allocationCount: number }
  >();

  for (const a of active) {
    const fx = addDecimalStrings("0", a.realizedFxGainLossBase.toString(), 4);
    const cmp = compareDecimalStrings(fx, "0.0000", 4);
    if (cmp > 0) {
      totalGainBase = addDecimalStrings(totalGainBase, fx, 4);
    } else if (cmp < 0) {
      totalLossBase = addDecimalStrings(totalLossBase, fx, 4);
    }
    netRealizedFxBase = addDecimalStrings(netRealizedFxBase, fx, 4);

    const cur = a.invoice.currencyCode;
    const cRow = byCurrency.get(cur) ?? {
      currencyCode: cur,
      gainBase: "0.0000",
      lossBase: "0.0000",
      netFxBase: "0.0000",
      allocationCount: 0,
    };
    if (cmp > 0) cRow.gainBase = addDecimalStrings(cRow.gainBase, fx, 4);
    if (cmp < 0) cRow.lossBase = addDecimalStrings(cRow.lossBase, fx, 4);
    cRow.netFxBase = addDecimalStrings(cRow.netFxBase, fx, 4);
    cRow.allocationCount += 1;
    byCurrency.set(cur, cRow);
  }

  const start = (page - 1) * pageSize;
  return {
    asOfDate: formatUtcIsoDate(asOfDate),
    baseCurrencyCode: org?.baseCurrencyCode ?? null,
    signConvention: "positive = FX gain, negative = FX loss (carryingBaseAtInvoiceRate - settlementBaseAtPaymentRate)",
    items: active.slice(start, start + pageSize).map((a) => ({
      allocationId: a.id,
      paymentNumber: a.payment.paymentNumber,
      paymentDate: formatUtcIsoDate(a.payment.paymentDate),
      supplierId: a.payment.supplier.id,
      supplierName: a.payment.supplier.name,
      invoiceNumber: a.invoice.invoiceNumber,
      invoiceCurrencyCode: a.invoice.currencyCode,
      paymentCurrencyCode: a.payment.currencyCode,
      invoiceCurrencyAmount: addDecimalStrings("0", a.invoiceCurrencyAmount.toString(), 4),
      invoiceFxRate: a.invoice.fxRate ? a.invoice.fxRate.toString() : null,
      settlementFxRate: a.settlementFxRate.toString(),
      invoiceBaseAtInvoiceRate: addDecimalStrings("0", a.invoiceBaseAtInvoiceRate.toString(), 4),
      invoiceBaseAtPaymentRate: addDecimalStrings("0", a.invoiceBaseAtPaymentRate.toString(), 4),
      realizedFxGainLossBase: addDecimalStrings("0", a.realizedFxGainLossBase.toString(), 4),
    })),
    total: active.length,
    page,
    pageSize,
    summary: {
      totalGainBase,
      totalLossBase,
      netRealizedFxBase,
    },
    currencySummaries: Array.from(byCurrency.values()).sort((a, b) =>
      a.currencyCode.localeCompare(b.currencyCode),
    ),
  };
}

// ============================================================================
// 9. UNREALIZED FX GAIN / LOSS REPORT (REPORT-TIME ONLY)
// ============================================================================

export async function getUnrealizedFxReport(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: FinancialReportQueryOptions = {},
  deps: { fxProvider?: FxRateProvider } = {},
) {
  assertReportRead(actor);
  const { page, pageSize } = normalizePagination(options);
  const asOfDate = resolveAsOf(options.asOfDate);
  const fxProvider = deps.fxProvider ?? new PostgresFxRateProvider(prisma);

  const org = await prisma.organization.findUnique({
    where: { id: actor.organizationId },
    select: { baseCurrencyCode: true },
  });
  const baseCurrency = org?.baseCurrencyCode ?? null;
  if (!baseCurrency) {
    return {
      asOfDate: formatUtcIsoDate(asOfDate),
      baseCurrencyCode: null,
      items: [],
      total: 0,
      page,
      pageSize,
      summary: { totalGainBase: "0.0000", totalLossBase: "0.0000", netUnrealizedFxBase: "0.0000" },
      currencySummaries: [],
      missingRateCurrencies: [],
    };
  }

  const { invoices } = await loadApSnapshotData(prisma, actor.organizationId, asOfDate, {
    supplierId: options.supplierId,
    currencyCode: options.currencyCode,
  });

  const openForeign = invoices.filter(
    (inv) =>
      inv.currencyCode !== baseCurrency &&
      compareDecimalStrings(inv.outstandingAmount, "0.0000", 4) > 0,
  );

  // Resolve closing FX rate once per foreign currency on or before asOfDate
  const currencies = [...new Set(openForeign.map((i) => i.currencyCode))].sort();
  const rateCache = new Map<
    string,
    { rate: string; rateDate: string; carriedForward: boolean; source: string } | null
  >();
  const missingRateCurrencies: string[] = [];

  for (const cur of currencies) {
    try {
      const r = await fxProvider.resolveRate({
        organizationId: actor.organizationId,
        fromCurrencyCode: cur,
        toCurrencyCode: baseCurrency,
        asOfDate,
        maxCarryForwardDays: 365,
      });
      rateCache.set(cur, {
        rate: r.rate,
        rateDate: formatUtcIsoDate(r.rateDate),
        carriedForward: r.carriedForward,
        source: r.source,
      });
    } catch {
      rateCache.set(cur, null);
      missingRateCurrencies.push(cur);
    }
  }

  let totalGainBase = "0.0000";
  let totalLossBase = "0.0000";
  let netUnrealizedFxBase = "0.0000";

  const byCurrency = new Map<
    string,
    {
      currencyCode: string;
      closingRate: string | null;
      closingRateDate: string | null;
      openForeignBalance: string;
      carryingBaseTotal: string;
      revaluedBaseTotal: string | null;
      unrealizedFxBase: string | null;
    }
  >();

  const rows = openForeign.map((inv) => {
    const closing = rateCache.get(inv.currencyCode) ?? null;
    const revaluedBase = closing
      ? multiplyDecimalStringsHalfUp(inv.outstandingAmount, closing.rate, 4, 8, 4)
      : null;
    const unrealizedFxBase =
      revaluedBase !== null
        ? subtractDecimalStrings(inv.baseCarryingAtInvoiceRate, revaluedBase, 4)
        : null;

    if (unrealizedFxBase !== null) {
      const cmp = compareDecimalStrings(unrealizedFxBase, "0.0000", 4);
      if (cmp > 0) totalGainBase = addDecimalStrings(totalGainBase, unrealizedFxBase, 4);
      if (cmp < 0) totalLossBase = addDecimalStrings(totalLossBase, unrealizedFxBase, 4);
      netUnrealizedFxBase = addDecimalStrings(netUnrealizedFxBase, unrealizedFxBase, 4);
    }

    const cRow = byCurrency.get(inv.currencyCode) ?? {
      currencyCode: inv.currencyCode,
      closingRate: closing?.rate ?? null,
      closingRateDate: closing?.rateDate ?? null,
      openForeignBalance: "0.0000",
      carryingBaseTotal: "0.0000",
      revaluedBaseTotal: closing ? "0.0000" : null,
      unrealizedFxBase: closing ? "0.0000" : null,
    };
    cRow.openForeignBalance = addDecimalStrings(cRow.openForeignBalance, inv.outstandingAmount, 4);
    cRow.carryingBaseTotal = addDecimalStrings(cRow.carryingBaseTotal, inv.baseCarryingAtInvoiceRate, 4);
    if (revaluedBase !== null && cRow.revaluedBaseTotal !== null) {
      cRow.revaluedBaseTotal = addDecimalStrings(cRow.revaluedBaseTotal, revaluedBase, 4);
    }
    if (unrealizedFxBase !== null && cRow.unrealizedFxBase !== null) {
      cRow.unrealizedFxBase = addDecimalStrings(cRow.unrealizedFxBase, unrealizedFxBase, 4);
    }
    byCurrency.set(inv.currencyCode, cRow);

    return {
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      supplierId: inv.supplierId,
      supplierName: inv.supplierName,
      currencyCode: inv.currencyCode,
      outstandingAmount: inv.outstandingAmount,
      invoiceFxRate: inv.fxRate,
      closingFxRate: closing?.rate ?? null,
      closingRateDate: closing?.rateDate ?? null,
      closingRateCarriedForward: closing?.carriedForward ?? null,
      carryingBaseAtInvoiceRate: inv.baseCarryingAtInvoiceRate,
      revaluedBaseAtClosingRate: revaluedBase,
      unrealizedFxGainLossBase: unrealizedFxBase,
      rateMissing: closing === null,
    };
  });

  const start = (page - 1) * pageSize;
  return {
    asOfDate: formatUtcIsoDate(asOfDate),
    baseCurrencyCode: baseCurrency,
    signConvention: "positive = unrealized FX gain, negative = unrealized FX loss (carryingBase - closingRevaluedBase)",
    reportTimeOnly: true,
    items: rows.slice(start, start + pageSize),
    total: rows.length,
    page,
    pageSize,
    summary: {
      totalGainBase,
      totalLossBase,
      netUnrealizedFxBase,
    },
    currencySummaries: Array.from(byCurrency.values()).sort((a, b) =>
      a.currencyCode.localeCompare(b.currencyCode),
    ),
    missingRateCurrencies,
  };
}

// ============================================================================
// 10. LANDED COST SUMMARY REPORT
// ============================================================================

export async function getLandedCostSummaryReport(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: FinancialReportQueryOptions = {},
) {
  assertReportRead(actor);
  const { page, pageSize } = normalizePagination(options);
  const fromDate = parseReportDate(options.fromDate, "fromDate");
  const toDate = parseReportDate(options.toDate, "toDate");

  const where: Prisma.LandedCostDocumentWhereInput = {
    organizationId: actor.organizationId,
    ...(options.currencyCode ? { currencyCode: options.currencyCode.toUpperCase() } : {}),
    ...(options.costType ? { costType: options.costType } : {}),
    ...(options.allocationMethod ? { allocationMethod: options.allocationMethod } : {}),
    ...(options.status && ["DRAFT", "ALLOCATED", "CANCELLED"].includes(options.status)
      ? { status: options.status as "DRAFT" | "ALLOCATED" | "CANCELLED" }
      : {}),
    ...(fromDate || toDate
      ? {
          documentDate: {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lte: toDate } : {}),
          },
        }
      : {}),
  };

  const docs = await prisma.landedCostDocument.findMany({
    where,
    include: {
      allocations: { select: { allocatedAmountBase: true } },
    },
    orderBy: [{ documentDate: "desc" }, { documentNumber: "asc" }, { id: "asc" }],
  });

  const byCostType = new Map<string, { costType: string; documentCount: number; baseTotalAmount: string }>();
  const byMethod = new Map<string, { allocationMethod: string; documentCount: number; baseTotalAmount: string }>();
  const byCurrency = new Map<string, { currencyCode: string; documentCount: number; totalAmount: string; baseTotalAmount: string }>();
  let totalBaseAmount = "0.0000";
  let totalAllocatedBase = "0.0000";

  for (const d of docs) {
    const baseStr = d.baseTotalAmount.toString();
    totalBaseAmount = addDecimalStrings(totalBaseAmount, baseStr, 4);

    let docAllocated = "0.0000";
    for (const a of d.allocations) {
      docAllocated = addDecimalStrings(docAllocated, a.allocatedAmountBase.toString(), 4);
    }
    totalAllocatedBase = addDecimalStrings(totalAllocatedBase, docAllocated, 4);

    const ct = byCostType.get(d.costType) ?? { costType: d.costType, documentCount: 0, baseTotalAmount: "0.0000" };
    ct.documentCount += 1;
    ct.baseTotalAmount = addDecimalStrings(ct.baseTotalAmount, baseStr, 4);
    byCostType.set(d.costType, ct);

    const bm = byMethod.get(d.allocationMethod) ?? { allocationMethod: d.allocationMethod, documentCount: 0, baseTotalAmount: "0.0000" };
    bm.documentCount += 1;
    bm.baseTotalAmount = addDecimalStrings(bm.baseTotalAmount, baseStr, 4);
    byMethod.set(d.allocationMethod, bm);

    const bc = byCurrency.get(d.currencyCode) ?? { currencyCode: d.currencyCode, documentCount: 0, totalAmount: "0.0000", baseTotalAmount: "0.0000" };
    bc.documentCount += 1;
    bc.totalAmount = addDecimalStrings(bc.totalAmount, d.totalAmount.toString(), 4);
    bc.baseTotalAmount = addDecimalStrings(bc.baseTotalAmount, baseStr, 4);
    byCurrency.set(d.currencyCode, bc);
  }

  const start = (page - 1) * pageSize;
  return {
    items: docs.slice(start, start + pageSize).map((d) => ({
      id: d.id,
      documentNumber: d.documentNumber,
      costType: d.costType,
      allocationMethod: d.allocationMethod,
      status: d.status,
      currencyCode: d.currencyCode,
      fxRate: d.fxRate.toString(),
      totalAmount: addDecimalStrings("0", d.totalAmount.toString(), 4),
      baseTotalAmount: addDecimalStrings("0", d.baseTotalAmount.toString(), 4),
      allocationCount: d.allocations.length,
      documentDate: formatUtcIsoDate(d.documentDate),
      allocatedAt: d.allocatedAt?.toISOString() ?? null,
    })),
    total: docs.length,
    page,
    pageSize,
    summary: {
      totalBaseAmount,
      totalAllocatedBase,
    },
    byCostType: Array.from(byCostType.values()).sort((a, b) => a.costType.localeCompare(b.costType)),
    byMethod: Array.from(byMethod.values()).sort((a, b) => a.allocationMethod.localeCompare(b.allocationMethod)),
    currencySummaries: Array.from(byCurrency.values()).sort((a, b) => a.currencyCode.localeCompare(b.currencyCode)),
  };
}

// ============================================================================
// 11. CURRENCY-WISE FINANCIAL SUMMARY
// ============================================================================

export async function getCurrencyFinancialSummaryReport(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: FinancialReportQueryOptions = {},
) {
  assertReportRead(actor);
  const asOfDate = resolveAsOf(options.asOfDate);
  const asOfIso = formatUtcIsoDate(asOfDate);

  const org = await prisma.organization.findUnique({
    where: { id: actor.organizationId },
    select: { baseCurrencyCode: true },
  });

  const ap = await loadApSupplierBalancesScoped(prisma, actor.organizationId, {
    asOfDate: asOfIso,
    currencyCode: options.currencyCode,
    page: 1,
    pageSize: 100,
  });
  const valuation = await getInventoryValuationReport(prisma, actor, {
    currencyCode: options.currencyCode,
    page: 1,
    pageSize: 100,
  });
  const landed = await getLandedCostSummaryReport(prisma, actor, {
    currencyCode: options.currencyCode,
    page: 1,
    pageSize: 100,
  });

  const currencies = new Set<string>([
    ...ap.currencySummaries.map((c) => c.currencyCode),
    ...valuation.currencySummaries.map((c) => c.currencyCode),
    ...landed.currencySummaries.map((c) => c.currencyCode),
  ]);

  const apMap = new Map(ap.currencySummaries.map((c) => [c.currencyCode, c]));
  const valMap = new Map(valuation.currencySummaries.map((c) => [c.currencyCode, c]));
  const lcMap = new Map(landed.currencySummaries.map((c) => [c.currencyCode, c]));

  const summaries = Array.from(currencies)
    .sort()
    .map((currencyCode) => ({
      currencyCode,
      isBaseCurrency: currencyCode === org?.baseCurrencyCode,
      invoicedTotal: apMap.get(currencyCode)?.invoicedTotal ?? "0.0000",
      settledTotal: apMap.get(currencyCode)?.settledTotal ?? "0.0000",
      outstandingApTotal: apMap.get(currencyCode)?.outstandingTotal ?? "0.0000",
      overdueApTotal: apMap.get(currencyCode)?.overdueTotal ?? "0.0000",
      unallocatedCreditTotal: apMap.get(currencyCode)?.unallocatedCreditTotal ?? "0.0000",
      netPayableTotal: apMap.get(currencyCode)?.netPayableTotal ?? "0.0000",
      inventoryValuationTotal: valMap.get(currencyCode)?.totalValuation ?? "0.0000",
      landedCostTotal: lcMap.get(currencyCode)?.totalAmount ?? "0.0000",
    }));

  return {
    asOfDate: asOfIso,
    baseCurrencyCode: org?.baseCurrencyCode ?? null,
    currencySegregated: true,
    summaries,
  };
}

// ============================================================================
// 12. GENERAL FINANCIAL SUMMARY
// ============================================================================

export async function getGeneralFinancialSummaryReport(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: FinancialReportQueryOptions = {},
) {
  assertReportRead(actor);
  const asOfDate = resolveAsOf(options.asOfDate);
  const asOfIso = formatUtcIsoDate(asOfDate);

  const org = await prisma.organization.findUnique({
    where: { id: actor.organizationId },
    select: {
      id: true,
      name: true,
      baseCurrencyCode: true,
      baseCurrencyLockedAt: true,
      timezone: true,
      defaultLandedCostMethod: true,
    },
  });

  const apBalances = await loadApSupplierBalancesScoped(prisma, actor.organizationId, {
    asOfDate: asOfIso,
    page: 1,
    pageSize: 100,
  });
  const valuation = await getInventoryValuationReport(prisma, actor, { page: 1, pageSize: 100 });
  const cogs = await getCogsReport(prisma, actor, {
    fromDate: options.fromDate,
    toDate: options.toDate ?? asOfIso,
    page: 1,
    pageSize: 1,
  });
  const realizedFx = await getRealizedFxReport(prisma, actor, {
    fromDate: options.fromDate,
    toDate: options.toDate,
    asOfDate: asOfIso,
    page: 1,
    pageSize: 1,
  });
  const unrealizedFx = await getUnrealizedFxReport(prisma, actor, {
    asOfDate: asOfIso,
    page: 1,
    pageSize: 1,
  });
  const landedCosts = await getLandedCostSummaryReport(prisma, actor, {
    fromDate: options.fromDate,
    toDate: options.toDate,
    page: 1,
    pageSize: 1,
  });

  return {
    asOfDate: asOfIso,
    organization: {
      id: org?.id ?? actor.organizationId,
      name: org?.name ?? null,
      baseCurrencyCode: org?.baseCurrencyCode ?? null,
      baseCurrencyLocked: org?.baseCurrencyLockedAt !== null,
      timezone: org?.timezone ?? "UTC",
      defaultLandedCostMethod: org?.defaultLandedCostMethod ?? "VALUE",
    },
    accountsPayableByCurrency: apBalances.currencySummaries,
    inventoryValuationByCurrency: valuation.currencySummaries,
    cogsByCurrency: cogs.currencySummaries,
    realizedFxSummaryBase: realizedFx.summary,
    unrealizedFxSummaryBase: unrealizedFx.summary,
    landedCostSummaryBase: landedCosts.summary,
    reportsAvailable: [
      "supplier-invoices",
      "supplier-payments",
      "ap-aging",
      "supplier-balances",
      "inventory-valuation",
      "fifo-cost-history",
      "cogs",
      "realized-fx",
      "unrealized-fx",
      "landed-costs",
      "currency-summary",
      "summary",
    ],
  };
}
