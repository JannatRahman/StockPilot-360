import {
  FINANCE_REFERENCE_DATE,
  MOCK_FINANCE_AVAILABILITY,
  MOCK_FINANCE_INVOICES,
  MOCK_FINANCE_PAYMENTS,
  MOCK_FINANCE_PRODUCTS,
  MOCK_FINANCE_PURCHASES,
  MOCK_FINANCE_SALES,
  MOCK_FINANCE_SUPPLIERS,
  MOCK_FINANCE_WAREHOUSES,
} from "../_data/mock-finance";
import type { ValuationMethod } from "../_data/types";
import { runFifoLedger } from "./fifo";
import { runWacLedger } from "./weighted-average";

export type DateFilterPreset = "7d" | "30d" | "90d" | "month" | "year" | "custom";

export function resolveDateWindow(
  preset: DateFilterPreset,
  customStart = "2026-10-01",
  customEnd = FINANCE_REFERENCE_DATE
): { start: string; end: string } {
  const end = preset === "custom" ? customEnd : FINANCE_REFERENCE_DATE;
  switch (preset) {
    case "7d":
      return { start: "2026-12-19", end };
    case "30d":
      return { start: "2026-11-26", end };
    case "90d":
      return { start: "2026-09-27", end };
    case "month":
      return { start: "2026-12-01", end };
    case "year":
      return { start: "2026-01-01", end };
    case "custom":
      return { start: customStart, end };
  }
}

export interface ValuedInventoryRow {
  key: string;
  productId: string;
  sku: string;
  productName: string;
  category: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  onHandQty: number;
  availableQty: number;
  fifoUnitCostMinor: number;
  fifoTotalValueMinor: number;
  wacUnitCostMinor: number;
  wacTotalValueMinor: number;
  lastUpdated: string;
}

export function buildInventoryValuationRows(): ValuedInventoryRow[] {
  const fifo = runFifoLedger(MOCK_FINANCE_PURCHASES, MOCK_FINANCE_SALES);
  const wac = runWacLedger(MOCK_FINANCE_PURCHASES, MOCK_FINANCE_SALES);

  const rows: ValuedInventoryRow[] = [];
  for (const [key, fifoRes] of fifo.valuationByKey.entries()) {
    const [productId, warehouseId] = key.split("::");
    const prod = MOCK_FINANCE_PRODUCTS.find((p) => p.id === productId);
    const wh = MOCK_FINANCE_WAREHOUSES.find((w) => w.id === warehouseId);
    if (!prod || !wh) continue;

    const wacRes = wac.valuationByKey.get(key);
    const avail = MOCK_FINANCE_AVAILABILITY.find(
      (a) => a.productId === productId && a.warehouseId === warehouseId
    );
    const reserved = avail?.reservedQty ?? 0;
    const nonSellable = avail?.nonSellableQty ?? 0;
    const availableQty = Math.max(0, fifoRes.onHandQty - reserved - nonSellable);

    rows.push({
      key,
      productId,
      sku: prod.sku,
      productName: prod.name,
      category: prod.category,
      warehouseId,
      warehouseCode: wh.code,
      warehouseName: wh.name,
      onHandQty: fifoRes.onHandQty,
      availableQty,
      fifoUnitCostMinor: fifoRes.effectiveUnitCostMinor,
      fifoTotalValueMinor: fifoRes.totalValueMinor,
      wacUnitCostMinor: wacRes?.wacUnitCostMinor ?? 0,
      wacTotalValueMinor: wacRes?.totalValueMinor ?? 0,
      lastUpdated: avail?.lastUpdated ?? FINANCE_REFERENCE_DATE,
    });
  }
  return rows;
}

export interface PurchaseCostComparisonRow {
  productId: string;
  sku: string;
  productName: string;
  previousUnitCostMinor: number;
  currentUnitCostMinor: number;
  diffMinor: number;
  percentChange: number;
  latestPurchaseDate: string;
}

export function buildPurchaseCostComparisons(): PurchaseCostComparisonRow[] {
  const rows: PurchaseCostComparisonRow[] = [];
  for (const prod of MOCK_FINANCE_PRODUCTS) {
    const txs = MOCK_FINANCE_PURCHASES.filter((p) => p.productId === prod.id).sort((a, b) =>
      a.purchaseDate.localeCompare(b.purchaseDate)
    );
    if (txs.length < 2) continue;
    const prev = txs[txs.length - 2];
    const curr = txs[txs.length - 1];
    const diffMinor = curr.unitCostMinor - prev.unitCostMinor;
    const percentChange =
      prev.unitCostMinor > 0
        ? Number(((diffMinor / prev.unitCostMinor) * 100).toFixed(1))
        : 0;
    rows.push({
      productId: prod.id,
      sku: prod.sku,
      productName: prod.name,
      previousUnitCostMinor: prev.unitCostMinor,
      currentUnitCostMinor: curr.unitCostMinor,
      diffMinor,
      percentChange,
      latestPurchaseDate: curr.purchaseDate,
    });
  }
  return rows;
}

export interface SaleFinancialRow {
  saleId: string;
  orderNumber: string;
  customerName: string;
  productId: string;
  sku: string;
  productName: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  quantity: number;
  revenueMinor: number;
  unitCostMinor: number;
  cogsMinor: number;
  grossProfitMinor: number;
  grossMarginPercent: number;
  saleDate: string;
  method: ValuationMethod;
}

export function buildSalesFinancialRows(method: ValuationMethod): SaleFinancialRow[] {
  const fifo = runFifoLedger(MOCK_FINANCE_PURCHASES, MOCK_FINANCE_SALES);
  const wac = runWacLedger(MOCK_FINANCE_PURCHASES, MOCK_FINANCE_SALES);

  return MOCK_FINANCE_SALES.map((sale) => {
    const prod = MOCK_FINANCE_PRODUCTS.find((p) => p.id === sale.productId);
    const wh = MOCK_FINANCE_WAREHOUSES.find((w) => w.id === sale.warehouseId);
    const revenueMinor = sale.quantity * sale.unitSellingPriceMinor;
    const cogsRec =
      method === "FIFO" ? fifo.saleCogsById.get(sale.id) : wac.saleCogsById.get(sale.id);
    const cogsMinor = cogsRec?.cogsMinor ?? 0;
    const unitCostMinor = cogsRec?.unitCostMinor ?? 0;
    const grossProfitMinor = revenueMinor - cogsMinor;
    const grossMarginPercent =
      revenueMinor > 0 ? Number(((grossProfitMinor / revenueMinor) * 100).toFixed(1)) : 0;

    return {
      saleId: sale.id,
      orderNumber: sale.orderNumber,
      customerName: sale.customerName,
      productId: sale.productId,
      sku: prod?.sku ?? "",
      productName: prod?.name ?? sale.productId,
      warehouseId: sale.warehouseId,
      warehouseCode: wh?.code ?? "",
      warehouseName: wh?.name ?? sale.warehouseId,
      quantity: sale.quantity,
      revenueMinor,
      unitCostMinor,
      cogsMinor,
      grossProfitMinor,
      grossMarginPercent,
      saleDate: sale.saleDate,
      method,
    };
  });
}

export type PayableStatus = "Paid" | "Partially Paid" | "Unpaid" | "Overdue";

export interface SupplierPayableRow {
  invoiceId: string;
  invoiceNumber: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  invoiceDate: string;
  dueDate: string;
  amountMinor: number;
  paidMinor: number;
  outstandingMinor: number;
  status: PayableStatus;
}

export function buildSupplierPayableRows(): SupplierPayableRow[] {
  return MOCK_FINANCE_INVOICES.map((inv) => {
    const sup = MOCK_FINANCE_SUPPLIERS.find((s) => s.id === inv.supplierId);
    const paidMinor = MOCK_FINANCE_PAYMENTS.filter((p) => p.invoiceId === inv.id).reduce(
      (s, p) => s + p.amountMinor,
      0
    );
    const outstandingMinor = Math.max(0, inv.amountMinor - paidMinor);

    let status: PayableStatus = "Unpaid";
    if (outstandingMinor === 0) {
      status = "Paid";
    } else if (inv.dueDate < FINANCE_REFERENCE_DATE) {
      status = "Overdue";
    } else if (paidMinor > 0) {
      status = "Partially Paid";
    }

    return {
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      poNumber: inv.poNumber,
      supplierId: inv.supplierId,
      supplierName: sup?.name ?? inv.supplierId,
      invoiceDate: inv.invoiceDate,
      dueDate: inv.dueDate,
      amountMinor: inv.amountMinor,
      paidMinor,
      outstandingMinor,
      status,
    };
  });
}

export function computeGrossMarginPercent(revenueMinor: number, grossProfitMinor: number): number {
  if (revenueMinor <= 0) return 0;
  return Number(((grossProfitMinor / revenueMinor) * 100).toFixed(1));
}
