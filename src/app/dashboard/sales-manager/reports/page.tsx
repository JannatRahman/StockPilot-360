"use client";

import React, { useMemo, useState } from "react";
import { BarChart3, Download } from "lucide-react";
import {
  MonthlySalesTrendChart,
  OrdersByStatusChart,
  SalesByWarehouseChart,
  TopSellingProductsChart,
} from "@/components/dashboards/sales-manager/SalesCharts";
import { useSales } from "@/components/dashboards/sales-manager/SalesContext";
import { KpiCard, PageHeader, StatusBadge } from "@/components/dashboards/super-admin/ui";
import { MONTHLY_SALES_TRENDS } from "@/data/sales-manager/workspace";
import {
  computeOrderTotalsCents,
  exportToCsv,
  formatCents,
} from "@/lib/sales-manager/calculations";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

interface LiveSalesOrder { id: string; orderNumber: string; status: string; createdAt: string; customerId: string; customer?: { name: string }; warehouseId: string; warehouse?: { name: string }; items: Array<{ quantity: string; unitPrice: string; productId: string; product?: { name: string; sku: string } }> }
interface LiveSalesOrdersResponse { items: LiveSalesOrder[]; total: number }

export default function SalesReportsPage() {
  const organization = useOrganization();
  const liveOrders = useLiveApiQuery<LiveSalesOrdersResponse>(organization.organizationId ? `/api/v1/sales-orders?organizationId=${encodeURIComponent(organization.organizationId)}&page=1&pageSize=100` : null);
  const {
    orders,
    customers,
    warehouses,
    returns,
    getCustomerName,
    getWarehouseName,
    getProductName,
    notify,
  } = useSales();

  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [customerFilter, setCustomerFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (warehouseFilter !== "all" && o.warehouseId !== warehouseFilter) return false;
      if (customerFilter !== "all" && o.customerId !== customerFilter) return false;
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      return true;
    });
  }, [orders, warehouseFilter, customerFilter, statusFilter]);

  const totalSalesCents = filteredOrders
    .filter((o) => o.status !== "Cancelled")
    .reduce((s, o) => s + computeOrderTotalsCents(o).grandTotalCents, 0);

  const cancelledCount = filteredOrders.filter((o) => o.status === "Cancelled").length;

  const statusData = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of filteredOrders) {
      map.set(o.status, (map.get(o.status) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([status, count]) => ({ status, count }));
  }, [filteredOrders]);

  const topProducts = useMemo(() => {
    const map = new Map<string, { revenueCents: number; units: number }>();
    for (const o of filteredOrders) {
      if (o.status === "Cancelled") continue;
      for (const item of o.items) {
        const name = getProductName(item.productId);
        const cur = map.get(name) ?? { revenueCents: 0, units: 0 };
        cur.revenueCents += item.quantity * item.unitPriceCents - item.discountCents;
        cur.units += item.quantity;
        map.set(name, cur);
      }
    }
    return Array.from(map.entries())
      .map(([product, v]) => ({ product, ...v }))
      .sort((a, b) => b.revenueCents - a.revenueCents);
  }, [filteredOrders, getProductName]);

  const warehouseSales = useMemo(() => {
    return warehouses.map((w) => ({
      warehouse: w.code,
      salesCents: filteredOrders
        .filter((o) => o.warehouseId === w.id && o.status !== "Cancelled")
        .reduce((s, o) => s + computeOrderTotalsCents(o).grandTotalCents, 0),
    }));
  }, [warehouses, filteredOrders]);

  const customerSales = useMemo(() => {
    return customers.map((c) => {
      const custOrders = filteredOrders.filter(
        (o) => o.customerId === c.id && o.status !== "Cancelled"
      );
      return {
        customer: c.name,
        company: c.company,
        orders: custOrders.length,
        salesCents: custOrders.reduce(
          (s, o) => s + computeOrderTotalsCents(o).grandTotalCents,
          0
        ),
      };
    });
  }, [customers, filteredOrders]);

  const handleExportCsv = () => {
    exportToCsv(
      "sales-orders-report.csv",
      ["Order #", "Customer", "Warehouse", "Order Date", "Status", "Total ($)"],
      filteredOrders.map((o) => [
        o.orderNumber,
        getCustomerName(o.customerId),
        getWarehouseName(o.warehouseId),
        o.orderDate,
        o.status,
        (computeOrderTotalsCents(o).grandTotalCents / 100).toFixed(2),
      ])
    );
    notify("Sales report exported to CSV from current mock dataset.");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Reports"
        description="Analyze sales revenue, top-selling products, customer & warehouse performance, cancellations, and returns."
        badge="Sales Analytics Only"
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

      <section className="rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-[#1A120B]">Live Sales Order History</h2><span className="text-xs text-slate-500">{liveOrders.data?.total ?? 0} total orders</span></div>
        <LiveDataStatusStrip label="sales order history" loading={organization.loading || liveOrders.loading} error={organization.error || liveOrders.error} empty={!organization.loading && !liveOrders.loading && !organization.error && !liveOrders.error && (liveOrders.data?.total ?? 0) === 0} organizationName={organization.organization?.name} onRefresh={() => { organization.refetch(); liveOrders.refetch(); }} emptyMessage="No persistent sales order history found." />
        {liveOrders.data?.items.length ? <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-xs"><thead className="bg-[#FAF8F2]"><tr><th className="p-2">Order</th><th className="p-2">Date</th><th className="p-2">Customer</th><th className="p-2">Warehouse</th><th className="p-2">Lines</th><th className="p-2">Status</th></tr></thead><tbody className="divide-y">{liveOrders.data.items.map((order) => <tr key={order.id}><td className="p-2 font-semibold">{order.orderNumber}</td><td className="p-2">{new Date(order.createdAt).toLocaleDateString()}</td><td className="p-2">{order.customer?.name ?? order.customerId}</td><td className="p-2">{order.warehouse?.name ?? order.warehouseId}</td><td className="p-2">{order.items.length}</td><td className="p-2"><StatusBadge status={order.status} /></td></tr>)}</tbody></table></div> : null}
      </section>
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">The charts, supplier/warehouse aggregates, returns and CSV export below use browser-only demo fixtures. No live sales reporting aggregate endpoint is available in the current API.</div>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          title="Total Sales"
          value={formatCents(totalSalesCents)}
          icon={BarChart3}
          subtitle={`${filteredOrders.length} orders in scope`}
        />
        <KpiCard
          title="Cancelled Orders"
          value={String(cancelledCount)}
          icon={BarChart3}
          subtitle="Released unfulfilled stock"
        />
        <KpiCard
          title="Sales Returns"
          value={String(returns.length)}
          icon={BarChart3}
          subtitle="Customer return records"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#D5CEA3]/75 bg-white p-4 shadow-xs dark:border-[#4A382C] dark:bg-[#241A14]">
        <select
          value={warehouseFilter}
          onChange={(e) => setWarehouseFilter(e.target.value)}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="all">All Warehouses</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <select
          value={customerFilter}
          onChange={(e) => setCustomerFilter(e.target.value)}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="all">All Customers</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium text-[#1A120B]"
        >
          <option value="all">All Statuses</option>
          <option value="Reserved">Reserved</option>
          <option value="Partially Fulfilled">Partially Fulfilled</option>
          <option value="Dispatched">Dispatched</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <MonthlySalesTrendChart data={MONTHLY_SALES_TRENDS} />
        <OrdersByStatusChart data={statusData} />
        <TopSellingProductsChart data={topProducts} />
        <SalesByWarehouseChart data={warehouseSales} />
      </div>

      {/* Sales by Customer Table */}
      <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="border-b border-[#D5CEA3]/70 px-5 py-3.5 dark:border-[#4A382C]">
          <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            Sales by Customer
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019]">
              <tr>
                <th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Company</th>
                <th className="px-4 py-3 font-semibold text-right">Orders</th>
                <th className="px-4 py-3 font-semibold text-right">Total Sales</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/40 dark:divide-[#4A382C]/60">
              {customerSales.map((row) => (
                <tr key={row.customer} className="hover:bg-[#FAF8F2] dark:hover:bg-[#2B2019]">
                  <td className="px-4 py-3 font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
                    {row.customer}
                  </td>
                  <td className="px-4 py-3 text-[#6E5D53]">{row.company}</td>
                  <td className="px-4 py-3 text-right">{row.orders}</td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {formatCents(row.salesCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cancelled Orders & Sales Returns Summary */}
      <div className="sp-card-surface overflow-hidden rounded-2xl border border-[#D5CEA3]/75 bg-white dark:border-[#4A382C] dark:bg-[#241A14]">
        <div className="border-b border-[#D5CEA3]/70 px-5 py-3.5 dark:border-[#4A382C]">
          <h2 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">
            Sales Returns Summary
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D5CEA3]/70 bg-[#FAF8F2] text-[#6E5D53] dark:border-[#4A382C] dark:bg-[#2B2019]">
              <tr>
                <th className="px-4 py-3 font-semibold">Return #</th>
                <th className="px-4 py-3 font-semibold">Order #</th>
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 font-semibold text-right">Qty</th>
                <th className="px-4 py-3 font-semibold">Disposition</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5CEA3]/40 dark:divide-[#4A382C]/60">
              {returns.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-semibold">{r.returnNumber}</td>
                  <td className="px-4 py-3">{r.orderNumber}</td>
                  <td className="px-4 py-3">{getProductName(r.productId)}</td>
                  <td className="px-4 py-3 text-right">{r.requestedQty}</td>
                  <td className="px-4 py-3 text-[#6E5D53]">{r.disposition}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
