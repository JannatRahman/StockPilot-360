"use client";

import React, { useMemo, useState } from "react";
import { BarChart3, Download } from "lucide-react";
import { KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { useFinance } from "../_components/FinanceContext";
import {
  MOCK_FINANCE_PRODUCTS,
  MOCK_FINANCE_PURCHASES,
  MOCK_FINANCE_SUPPLIERS,
  MOCK_FINANCE_WAREHOUSES,
} from "../_data/mock-finance";
import { exportFinanceCsv, formatTaka, formatTakaCompact } from "../_lib/currency";
import {
  buildInventoryValuationRows,
  buildPurchaseCostComparisons,
  buildSalesFinancialRows,
  buildSupplierPayableRows,
  computeGrossMarginPercent,
} from "../_lib/financial-calculations";

type ReportTab =
  | "summary"
  | "valuation"
  | "purchases"
  | "cogs"
  | "profit"
  | "payables";

export default function FinancialReportsPage() {
  const { valuationMethod, setValuationMethod, notify } = useFinance();
  const [tab, setTab] = useState<ReportTab>("summary");
  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [productFilter, setProductFilter] = useState("all");

  const valuationRows = useMemo(
    () =>
      buildInventoryValuationRows().filter(
        (r) =>
          (warehouseFilter === "all" || r.warehouseId === warehouseFilter) &&
          (productFilter === "all" || r.productId === productFilter)
      ),
    [warehouseFilter, productFilter]
  );

  const purchaseRows = useMemo(
    () =>
      MOCK_FINANCE_PURCHASES.filter(
        (p) =>
          (warehouseFilter === "all" || p.warehouseId === warehouseFilter) &&
          (supplierFilter === "all" || p.supplierId === supplierFilter) &&
          (productFilter === "all" || p.productId === productFilter)
      ),
    [warehouseFilter, supplierFilter, productFilter]
  );

  const salesRows = useMemo(
    () =>
      buildSalesFinancialRows(valuationMethod).filter(
        (s) =>
          (warehouseFilter === "all" || s.warehouseId === warehouseFilter) &&
          (productFilter === "all" || s.productId === productFilter)
      ),
    [valuationMethod, warehouseFilter, productFilter]
  );

  const payableRows = useMemo(
    () =>
      buildSupplierPayableRows().filter(
        (p) => supplierFilter === "all" || p.supplierId === supplierFilter
      ),
    [supplierFilter]
  );

  const costComparisons = useMemo(() => buildPurchaseCostComparisons(), []);

  const totalValuationMinor = valuationRows.reduce(
    (s, r) =>
      s + (valuationMethod === "FIFO" ? r.fifoTotalValueMinor : r.wacTotalValueMinor),
    0
  );
  const totalPurchaseSpendMinor = purchaseRows.reduce(
    (s, p) => s + p.quantity * p.unitCostMinor,
    0
  );
  const totalRevenueMinor = salesRows.reduce((s, r) => s + r.revenueMinor, 0);
  const totalCogsMinor = salesRows.reduce((s, r) => s + r.cogsMinor, 0);
  const grossProfitMinor = totalRevenueMinor - totalCogsMinor;
  const grossMarginPct = computeGrossMarginPercent(totalRevenueMinor, grossProfitMinor);
  const outstandingPayablesMinor = payableRows.reduce(
    (s, p) => s + p.outstandingMinor,
    0
  );

  const handleExportCsv = () => {
    if (tab === "valuation") {
      exportFinanceCsv(
        "finance-inventory-valuation.csv",
        ["SKU", "Product", "Warehouse", "On-Hand", "FIFO Value (BDT)", "WAC Value (BDT)"],
        valuationRows.map((r) => [
          r.sku,
          r.productName,
          r.warehouseName,
          r.onHandQty,
          (r.fifoTotalValueMinor / 100).toFixed(2),
          (r.wacTotalValueMinor / 100).toFixed(2),
        ])
      );
    } else if (tab === "purchases") {
      exportFinanceCsv(
        "finance-purchase-costs.csv",
        ["PO #", "Product", "Warehouse", "Qty", "Unit Cost (BDT)", "Total (BDT)", "Date"],
        purchaseRows.map((p) => [
          p.poNumber,
          p.productId,
          p.warehouseId,
          p.quantity,
          (p.unitCostMinor / 100).toFixed(2),
          ((p.quantity * p.unitCostMinor) / 100).toFixed(2),
          p.purchaseDate,
        ])
      );
    } else if (tab === "payables") {
      exportFinanceCsv(
        "finance-supplier-payables.csv",
        ["Invoice #", "Supplier", "PO #", "Amount (BDT)", "Paid (BDT)", "Outstanding (BDT)", "Status"],
        payableRows.map((r) => [
          r.invoiceNumber,
          r.supplierName,
          r.poNumber,
          (r.amountMinor / 100).toFixed(2),
          (r.paidMinor / 100).toFixed(2),
          (r.outstandingMinor / 100).toFixed(2),
          r.status,
        ])
      );
    } else {
      exportFinanceCsv(
        "finance-cogs-profitability.csv",
        ["Order #", "Product", "Customer", "Qty", "Revenue (BDT)", "COGS (BDT)", "Gross Profit (BDT)", "Method"],
        salesRows.map((r) => [
          r.orderNumber,
          r.productName,
          r.customerName,
          r.quantity,
          (r.revenueMinor / 100).toFixed(2),
          (r.cogsMinor / 100).toFixed(2),
          (r.grossProfitMinor / 100).toFixed(2),
          r.method,
        ])
      );
    }
    notify("Financial CSV report exported from current filtered mock dataset.");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Reports"
        description="Unified financial reporting across Inventory Valuation, Purchase Costs, COGS, Gross Profit, and Supplier Payables."
        badge={`Costing: ${valuationMethod}`}
        actions={
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#3C2A21] px-3.5 py-2 text-xs font-semibold text-[#E5E5CB] hover:bg-[#1A120B] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        }
      />

      {/* Global Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <select
          value={warehouseFilter}
          onChange={(e) => setWarehouseFilter(e.target.value)}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="all">All Warehouses</option>
          {MOCK_FINANCE_WAREHOUSES.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <select
          value={supplierFilter}
          onChange={(e) => setSupplierFilter(e.target.value)}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="all">All Suppliers</option>
          {MOCK_FINANCE_SUPPLIERS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          value={productFilter}
          onChange={(e) => setProductFilter(e.target.value)}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="all">All Products</option>
          {MOCK_FINANCE_PRODUCTS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          value={valuationMethod}
          onChange={(e) => setValuationMethod(e.target.value as "FIFO" | "WAC")}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-semibold text-[#1A120B]"
        >
          <option value="FIFO">Valuation: FIFO</option>
          <option value="WAC">Valuation: WAC</option>
        </select>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#D5CEA3]/75 bg-white p-3 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        {[
          { id: "summary", label: "Financial Summary" },
          { id: "valuation", label: "Inventory Valuation" },
          { id: "purchases", label: "Purchase Cost" },
          { id: "cogs", label: "COGS Report" },
          { id: "profit", label: "Gross Profit" },
          { id: "payables", label: "Supplier Payables" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as ReportTab)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === item.id
                ? "bg-[#3C2A21] text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]"
                : "bg-[#FAF8F2] text-[#6E5D53] hover:bg-[#EFEBD6]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "summary" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <KpiCard
            title="Inventory Valuation"
            value={formatTakaCompact(totalValuationMinor)}
            icon={BarChart3}
            subtitle={`${valuationMethod} basis`}
          />
          <KpiCard
            title="Purchase Spending"
            value={formatTakaCompact(totalPurchaseSpendMinor)}
            icon={BarChart3}
            subtitle={`${purchaseRows.length} transactions`}
          />
          <KpiCard
            title="Sales Revenue"
            value={formatTakaCompact(totalRevenueMinor)}
            icon={BarChart3}
            subtitle={`${salesRows.length} orders`}
          />
          <KpiCard
            title="COGS"
            value={formatTakaCompact(totalCogsMinor)}
            icon={BarChart3}
            subtitle={`${valuationMethod} costing`}
          />
          <KpiCard
            title="Gross Profit"
            value={formatTakaCompact(grossProfitMinor)}
            icon={BarChart3}
            delta={`${grossMarginPct}% margin`}
            trend="up"
          />
          <KpiCard
            title="Outstanding Payables"
            value={formatTakaCompact(outstandingPayablesMinor)}
            icon={BarChart3}
            subtitle="Open supplier balances"
          />
        </div>
      )}

      {tab === "valuation" && (
        <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold text-right">On-Hand</th>
                  <th className="px-4 py-3 font-semibold text-right">FIFO Value</th>
                  <th className="px-4 py-3 font-semibold text-right">WAC Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40">
                {valuationRows.map((r) => (
                  <tr key={r.key}>
                    <td className="px-4 py-3 font-semibold">{r.productName}</td>
                    <td className="px-4 py-3 text-[#6E5D53]">{r.warehouseName}</td>
                    <td className="px-4 py-3 text-right">{r.onHandQty}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatTaka(r.fifoTotalValueMinor)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatTaka(r.wacTotalValueMinor)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "purchases" && (
        <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold text-right">Prev Unit Cost</th>
                  <th className="px-4 py-3 font-semibold text-right">Current Unit Cost</th>
                  <th className="px-4 py-3 font-semibold text-right">Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40">
                {costComparisons.map((c) => (
                  <tr key={c.productId}>
                    <td className="px-4 py-3 font-semibold">{c.productName}</td>
                    <td className="px-4 py-3 text-right">{formatTaka(c.previousUnitCostMinor)}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatTaka(c.currentUnitCostMinor)}
                    </td>
                    <td className="px-4 py-3 text-right">{c.percentChange}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(tab === "cogs" || tab === "profit") && (
        <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Order</th>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold text-right">Revenue</th>
                  <th className="px-4 py-3 font-semibold text-right">COGS ({valuationMethod})</th>
                  <th className="px-4 py-3 font-semibold text-right">Gross Profit</th>
                  <th className="px-4 py-3 font-semibold text-right">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40">
                {salesRows.map((r) => (
                  <tr key={r.saleId}>
                    <td className="px-4 py-3 font-semibold">{r.orderNumber}</td>
                    <td className="px-4 py-3">{r.productName}</td>
                    <td className="px-4 py-3 text-right">{formatTaka(r.revenueMinor)}</td>
                    <td className="px-4 py-3 text-right">{formatTaka(r.cogsMinor)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {formatTaka(r.grossProfitMinor)}
                    </td>
                    <td className="px-4 py-3 text-right">{r.grossMarginPercent}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "payables" && (
        <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Invoice #</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold text-right">Amount</th>
                  <th className="px-4 py-3 font-semibold text-right">Paid</th>
                  <th className="px-4 py-3 font-semibold text-right">Outstanding</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40">
                {payableRows.map((r) => (
                  <tr key={r.invoiceId}>
                    <td className="px-4 py-3 font-semibold">{r.invoiceNumber}</td>
                    <td className="px-4 py-3">{r.supplierName}</td>
                    <td className="px-4 py-3 text-right">{formatTaka(r.amountMinor)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">
                      {formatTaka(r.paidMinor)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatTaka(r.outstandingMinor)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
