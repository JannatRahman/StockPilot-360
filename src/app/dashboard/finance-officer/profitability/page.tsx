"use client";

import React, { useMemo } from "react";
import { DollarSign, TrendingUp } from "lucide-react";
import { KpiCard, PageHeader } from "@/components/dashboards/super-admin/ui";
import {
  HorizontalBarMetricChart,
  MarginLineChart,
  RevenueCogsProfitChart,
} from "../_components/FinanceCharts";
import { useFinance } from "../_components/FinanceContext";
import {
  MOCK_FINANCE_PRODUCTS,
  MOCK_FINANCE_WAREHOUSES,
} from "../_data/mock-finance";
import { formatTaka, formatTakaCompact } from "../_lib/currency";
import {
  buildSalesFinancialRows,
  computeGrossMarginPercent,
} from "../_lib/financial-calculations";

export default function ProfitabilityPage() {
  const { valuationMethod } = useFinance();
  const rows = useMemo(
    () => buildSalesFinancialRows(valuationMethod),
    [valuationMethod]
  );

  const totalRevenueMinor = rows.reduce((s, r) => s + r.revenueMinor, 0);
  const totalCogsMinor = rows.reduce((s, r) => s + r.cogsMinor, 0);
  const grossProfitMinor = totalRevenueMinor - totalCogsMinor;
  const grossMarginPct = computeGrossMarginPercent(totalRevenueMinor, grossProfitMinor);
  const avgProfitPerOrder =
    rows.length > 0 ? Math.round(grossProfitMinor / rows.length) : 0;

  const byProduct = useMemo(
    () =>
      MOCK_FINANCE_PRODUCTS.map((p) => {
        const pRows = rows.filter((r) => r.productId === p.id);
        const units = pRows.reduce((s, r) => s + r.quantity, 0);
        const rev = pRows.reduce((s, r) => s + r.revenueMinor, 0);
        const cogs = pRows.reduce((s, r) => s + r.cogsMinor, 0);
        const profit = rev - cogs;
        return {
          id: p.id,
          sku: p.sku,
          name: p.name,
          units,
          revenueMinor: rev,
          cogsMinor: cogs,
          profitMinor: profit,
          marginPercent: computeGrossMarginPercent(rev, profit),
        };
      }),
    [rows]
  );

  const byWarehouse = useMemo(
    () =>
      MOCK_FINANCE_WAREHOUSES.map((w) => {
        const wRows = rows.filter((r) => r.warehouseId === w.id);
        const rev = wRows.reduce((s, r) => s + r.revenueMinor, 0);
        const cogs = wRows.reduce((s, r) => s + r.cogsMinor, 0);
        const profit = rev - cogs;
        return {
          id: w.id,
          name: w.name,
          revenueMinor: rev,
          cogsMinor: cogs,
          profitMinor: profit,
          marginPercent: computeGrossMarginPercent(rev, profit),
        };
      }),
    [rows]
  );

  const byCustomer = useMemo(() => {
    const customers = Array.from(new Set(rows.map((r) => r.customerName)));
    return customers.map((cust) => {
      const cRows = rows.filter((r) => r.customerName === cust);
      const rev = cRows.reduce((s, r) => s + r.revenueMinor, 0);
      const cogs = cRows.reduce((s, r) => s + r.cogsMinor, 0);
      return {
        customerName: cust,
        orders: cRows.length,
        revenueMinor: rev,
        cogsMinor: cogs,
        profitMinor: rev - cogs,
      };
    });
  }, [rows]);

  const monthlyChart = useMemo(
    () =>
      [
        { period: "Nov", key: "2026-11" },
        { period: "Dec", key: "2026-12" },
      ].map((m) => {
        const mRows = rows.filter((r) => r.saleDate.startsWith(m.key));
        const rev = mRows.reduce((s, r) => s + r.revenueMinor, 0);
        const cogs = mRows.reduce((s, r) => s + r.cogsMinor, 0);
        const profit = rev - cogs;
        return {
          period: m.period,
          revenueMinor: rev,
          cogsMinor: cogs,
          profitMinor: profit,
          marginPercent: computeGrossMarginPercent(rev, profit),
        };
      }),
    [rows]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gross Profitability Analysis"
        description="Gross Profit = Revenue − COGS. Operating expenses and net profit are excluded without supporting accounting ledgers."
        badge={`Costing: ${valuationMethod}`}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          title="Total Revenue"
          value={formatTakaCompact(totalRevenueMinor)}
          icon={DollarSign}
          subtitle={`${rows.length} sales orders`}
        />
        <KpiCard
          title="Total COGS"
          value={formatTakaCompact(totalCogsMinor)}
          icon={DollarSign}
          subtitle={`Via ${valuationMethod}`}
        />
        <KpiCard
          title="Gross Profit"
          value={formatTakaCompact(grossProfitMinor)}
          icon={TrendingUp}
          subtitle="Revenue minus COGS"
        />
        <KpiCard
          title="Gross Profit Margin"
          value={`${grossMarginPct}%`}
          icon={TrendingUp}
          subtitle="(Gross Profit ÷ Revenue) × 100"
        />
        <KpiCard
          title="Avg Profit / Order"
          value={formatTaka(avgProfitPerOrder)}
          icon={TrendingUp}
          subtitle="Per sales transaction"
        />
      </div>

      {/* Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <RevenueCogsProfitChart data={monthlyChart} />
        <MarginLineChart
          title="Gross Profit Margin Trend"
          subtitle="Monthly margin percentage"
          data={monthlyChart}
        />
        <HorizontalBarMetricChart
          title="Product-Wise Gross Profit"
          subtitle="Gross profit earned per SKU"
          data={byProduct}
          dataKey="profitMinor"
          label="Gross Profit"
        />
        <HorizontalBarMetricChart
          title="Warehouse-Wise Gross Profit"
          subtitle="Gross profit by fulfillment hub"
          data={byWarehouse}
          dataKey="profitMinor"
          label="Gross Profit"
          color="#10B981"
        />
      </div>

      {/* Product-wise Profitability Table */}
      <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="border-b border-[#D5CEA3]/70 px-5 py-3.5 dark:border-[#4A382C]">
          <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            Product-Wise Profitability
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019]">
              <tr>
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 font-semibold text-right">Units Sold</th>
                <th className="px-4 py-3 font-semibold text-right">Revenue</th>
                <th className="px-4 py-3 font-semibold text-right">COGS</th>
                <th className="px-4 py-3 font-semibold text-right">Gross Profit</th>
                <th className="px-4 py-3 font-semibold text-right">Margin %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/40">
              {byProduct.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold">{p.name}</div>
                    <div className="text-[11px] text-[#6E5D53]">{p.sku}</div>
                  </td>
                  <td className="px-4 py-3 text-right">{p.units}</td>
                  <td className="px-4 py-3 text-right">{formatTaka(p.revenueMinor)}</td>
                  <td className="px-4 py-3 text-right">{formatTaka(p.cogsMinor)}</td>
                  <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                    {formatTaka(p.profitMinor)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">{p.marginPercent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Warehouse & Customer Profitability */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="border-b border-[#D5CEA3]/70 px-5 py-3.5 dark:border-[#4A382C]">
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Warehouse-Wise Profitability
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Warehouse</th>
                  <th className="px-4 py-3 font-semibold text-right">Revenue</th>
                  <th className="px-4 py-3 font-semibold text-right">COGS</th>
                  <th className="px-4 py-3 font-semibold text-right">Gross Profit</th>
                  <th className="px-4 py-3 font-semibold text-right">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40">
                {byWarehouse.map((w) => (
                  <tr key={w.id}>
                    <td className="px-4 py-3 font-semibold">{w.name}</td>
                    <td className="px-4 py-3 text-right">{formatTaka(w.revenueMinor)}</td>
                    <td className="px-4 py-3 text-right">{formatTaka(w.cogsMinor)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {formatTaka(w.profitMinor)}
                    </td>
                    <td className="px-4 py-3 text-right">{w.marginPercent}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
          <div className="border-b border-[#D5CEA3]/70 px-5 py-3.5 dark:border-[#4A382C]">
            <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
              Customer-Wise Profitability
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold text-right">Orders</th>
                  <th className="px-4 py-3 font-semibold text-right">Revenue</th>
                  <th className="px-4 py-3 font-semibold text-right">COGS</th>
                  <th className="px-4 py-3 font-semibold text-right">Gross Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/40">
                {byCustomer.map((c) => (
                  <tr key={c.customerName}>
                    <td className="px-4 py-3 font-semibold">{c.customerName}</td>
                    <td className="px-4 py-3 text-right">{c.orders}</td>
                    <td className="px-4 py-3 text-right">{formatTaka(c.revenueMinor)}</td>
                    <td className="px-4 py-3 text-right">{formatTaka(c.cogsMinor)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {formatTaka(c.profitMinor)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
