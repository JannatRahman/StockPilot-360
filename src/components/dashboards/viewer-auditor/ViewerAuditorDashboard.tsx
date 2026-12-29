"use client";

import {useState} from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {RefreshCw, ArrowUpRight} from "lucide-react";
import {useViewerAuditor} from "./ViewerAuditorContext";
import {
  auditAlerts,
  auditLogs,
  financialSummary,
  monthlyActivity,
  movements,
  organization,
  procurementRecords,
  products,
  salesRecords,
  warehouses,
} from "./data";

const surfaceClass =
  "rounded-2xl border border-[#D5CEA3]/70 bg-[#FAF8F2] shadow-sm dark:border-[#4A382C] dark:bg-[#241A14]";
const mutedClass = "text-[#6E5D53] dark:text-[#BDB5AA]";
const headingClass = "text-[#1A120B] dark:text-[#F8F5ED]";
const chartColors = ["#3C2A21", "#8A735D", "#D5CEA3", "#6F8B74", "#B46A55"];
const tooltipStyle = {
  backgroundColor: "var(--sp-surface-elevated)",
  border: "1px solid var(--sp-border)",
  borderRadius: 12,
  color: "var(--foreground)",
  fontSize: 12,
};

function dateLabel(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("en", {month: "short", day: "numeric"}).format(date);
}

function MetricCard({label, value, detail}: {label: string; value: string; detail: string}) {
  return (
    <section className={`${surfaceClass} p-4 transition-transform duration-200 hover:-translate-y-0.5`}>
      <p className={`text-xs font-medium ${mutedClass}`}>{label}</p>
      <p className={`mt-2 text-2xl font-semibold tracking-tight ${headingClass}`}>{value}</p>
      <p className={`mt-1 text-xs ${mutedClass}`}>{detail}</p>
    </section>
  );
}

function ChartPanel({title, detail, children}: {title: string; detail: string; children: React.ReactNode}) {
  return (
    <section className={`${surfaceClass} min-w-0 p-4 sm:p-5`}>
      <div className="mb-4">
        <h2 className={`text-sm font-semibold ${headingClass}`}>{title}</h2>
        <p className={`mt-1 text-xs ${mutedClass}`}>{detail}</p>
      </div>
      <div className="h-64 w-full">{children}</div>
    </section>
  );
}

function statusCounts(rows: {status: string}[]) {
  const counts = new Map<string, number>();
  rows.forEach((row) => counts.set(row.status, (counts.get(row.status) ?? 0) + 1));
  return Array.from(counts, ([status, count]) => ({status, count}));
}

export function ViewerAuditorDashboard() {
  const {permissions} = useViewerAuditor();
  const [range, setRange] = useState("30");
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const today = new Date();
  const currentDate = new Intl.DateTimeFormat("en", {weekday: "long", year: "numeric", month: "long", day: "numeric"}).format(today);
  const refreshTime = lastRefresh
    ? new Intl.DateTimeFormat("en", {hour: "numeric", minute: "2-digit"}).format(lastRefresh)
    : "page load";
  const start = new Date();
  start.setDate(start.getDate() - Number(range));
  const startDate = start.toISOString().slice(0, 10);

  const totalProducts = products.length;
  const totalUnits = products.reduce((total, product) => total + Number(product.total), 0);
  const lowStockCount = products.filter((product) => product.status === "Low stock").length;
  const totalWarehouses = warehouses.length;
  const pendingPurchaseOrders = procurementRecords.filter(
    (record) => record.type === "Purchase order" && record.status !== "Received",
  ).length;
  const activeSalesOrders = salesRecords.filter(
    (record) => record.type === "Sales order" && !["Cancelled", "Dispatched", "Returned"].includes(String(record.status)),
  ).length;
  const goodsReceived = procurementRecords
    .filter((record) => record.type === "Goods received")
    .reduce((total, record) => total + Number(record.total), 0);
  const warehouseDistribution = warehouses.map((warehouse) => ({
    name: String(warehouse.name),
    units: Number(warehouse.stockUnits),
  }));
  const orderStatus = statusCounts(
    salesRecords.filter((record) => record.type === "Sales order").map((record) => ({status: String(record.status)})),
  );
  const procurementTypes = statusCounts(
    procurementRecords.map((record) => ({status: String(record.type)})),
  );
  const activityRows = auditLogs
    .filter((record) => record.date >= startDate)
    .filter((record) =>
      (record.module === "Inventory" && permissions.canViewInventory) ||
      (record.module === "Procurement" && permissions.canViewProcurement) ||
      (record.module === "Sales" && permissions.canViewSales) ||
      (record.module === "Warehouses" && permissions.canViewWarehouses) ||
      (record.module === "Authentication" && permissions.canViewAuditLogs),
    )
    .sort((left, right) => right.date.localeCompare(left.date))
    .slice(0, 6);
  const pendingAdjustments = movements.filter((movement) => movement.type === "Stock adjustment").length;
  const operationalMetrics = [
    permissions.canViewInventory
      ? {label: "Total products", value: totalProducts.toLocaleString(), detail: "Active catalog records"}
      : null,
    permissions.canViewInventory
      ? {label: "Inventory units", value: totalUnits.toLocaleString(), detail: "Available plus reserved across sites"}
      : null,
    permissions.canViewWarehouses
      ? {label: "Warehouses", value: totalWarehouses.toLocaleString(), detail: "Monitored storage locations"}
      : null,
    permissions.canViewInventory
      ? {label: "Low stock items", value: lowStockCount.toLocaleString(), detail: "At or below reorder threshold"}
      : null,
    permissions.canViewProcurement
      ? {label: "Pending purchase orders", value: pendingPurchaseOrders.toLocaleString(), detail: "Orders not yet fully received"}
      : null,
    permissions.canViewSales
      ? {label: "Active sales orders", value: activeSalesOrders.toLocaleString(), detail: "Confirmed or in fulfillment"}
      : null,
    permissions.canViewProcurement
      ? {label: "Goods received", value: goodsReceived.toLocaleString(), detail: "Units recorded in received goods"}
      : null,
    permissions.canViewInventory
      ? {label: "Stock movements", value: movements.length.toLocaleString(), detail: "Recorded movement events"}
      : null,
  ].filter((item): item is {label: string; value: string; detail: string} => item !== null);
  const financialMetrics = [
    permissions.canViewInventoryValuation
      ? {label: "Inventory valuation", value: `BDT ${financialSummary.inventoryValuation.toLocaleString()}`, detail: "Permitted valuation summary"}
      : null,
    permissions.canViewPurchaseCosts
      ? {label: "Purchase costs", value: `BDT ${financialSummary.purchaseCosts.toLocaleString()}`, detail: "Recorded purchase costs"}
      : null,
    permissions.canViewCOGS && permissions.canViewGrossProfit
      ? {label: "Gross profit", value: `BDT ${(financialSummary.revenue - financialSummary.cogs).toLocaleString()}`, detail: "Revenue less cost of goods sold"}
      : null,
  ].filter((item): item is {label: string; value: string; detail: string} => item !== null);

  return (
    <main className="h-full overflow-y-auto bg-[#E5E5CB]/35 px-4 py-6 dark:bg-[#1A120B] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1440px]">
        <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className={`text-xs font-semibold uppercase tracking-[0.16em] ${mutedClass}`}>{organization.name} · Viewer / Auditor</p>
            <h1 className={`mt-2 text-2xl font-semibold tracking-tight sm:text-3xl ${headingClass}`}>Organization overview</h1>
            <p className={`mt-2 max-w-2xl text-sm ${mutedClass}`}>Monitor inventory, fulfillment, procurement, and recorded activity across your organization.</p>
            <p className={`mt-2 text-xs ${mutedClass}`}>{currentDate} <span aria-hidden="true">·</span> {organization.location}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="dashboard-date-range">Dashboard date range</label>
            <select
              className="min-h-10 rounded-xl border border-[#D5CEA3] bg-[#FAF8F2] px-3 text-sm text-[#1A120B] dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED]"
              id="dashboard-date-range"
              onChange={(event) => setRange(event.target.value)}
              value={range}
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </select>
            <button
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#D5CEA3] bg-[#FAF8F2] px-3 text-sm font-medium text-[#3C2A21] transition hover:bg-[#E5E5CB] dark:border-[#4A382C] dark:bg-[#241A14] dark:text-[#E5E5CB] dark:hover:bg-[#33261E]"
              onClick={() => setLastRefresh(new Date())}
              type="button"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh view
            </button>
            <span className={`w-full text-right text-[11px] ${mutedClass}`}>Demo data · refreshed {refreshTime}</span>
          </div>
        </header>

        <section aria-label="Operational key performance indicators" className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {operationalMetrics.map((metric) => <MetricCard {...metric} key={metric.label} />)}
          {financialMetrics.map((metric) => <MetricCard {...metric} key={metric.label} />)}
        </section>

        <section aria-label="Organizational analytics" className="mt-6 grid gap-4 xl:grid-cols-2">
          {permissions.canViewInventory ? <ChartPanel title="Inventory movement overview" detail="Recorded inbound and outbound stock units by month.">
            <ResponsiveContainer height="100%" width="100%">
              <LineChart data={monthlyActivity} margin={{top: 5, right: 12, left: -16, bottom: 0}}>
                <CartesianGrid stroke="var(--sp-border)" strokeDasharray="3 3" />
                <XAxis dataKey="month" tick={{fill: "var(--sp-text-muted)", fontSize: 11}} />
                <YAxis tick={{fill: "var(--sp-text-muted)", fontSize: 11}} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend />
                <Line dataKey="inbound" name="Inbound" stroke="#6F8B74" strokeWidth={2.5} dot={false} />
                <Line dataKey="outbound" name="Outbound" stroke="#8A735D" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </ChartPanel> : null}
          {permissions.canViewProcurement ? <ChartPanel title="Monthly procurement trends" detail="Purchase order counts from the demonstration period.">
            <ResponsiveContainer height="100%" width="100%">
              <BarChart data={monthlyActivity} margin={{top: 5, right: 12, left: -16, bottom: 0}}>
                <CartesianGrid stroke="var(--sp-border)" strokeDasharray="3 3" />
                <XAxis dataKey="month" tick={{fill: "var(--sp-text-muted)", fontSize: 11}} />
                <YAxis allowDecimals={false} tick={{fill: "var(--sp-text-muted)", fontSize: 11}} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="purchases" name="Purchase orders" fill="#8A735D" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartPanel> : null}
          {permissions.canViewSales ? <ChartPanel title="Monthly sales trends" detail="Sales order counts, excluding cancelled records.">
            <ResponsiveContainer height="100%" width="100%">
              <BarChart data={monthlyActivity} margin={{top: 5, right: 12, left: -16, bottom: 0}}>
                <CartesianGrid stroke="var(--sp-border)" strokeDasharray="3 3" />
                <XAxis dataKey="month" tick={{fill: "var(--sp-text-muted)", fontSize: 11}} />
                <YAxis allowDecimals={false} tick={{fill: "var(--sp-text-muted)", fontSize: 11}} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="sales" name="Sales orders" fill="#6F8B74" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartPanel> : null}
          {permissions.canViewWarehouses ? <ChartPanel title="Warehouse stock distribution" detail="On-hand units by warehouse, including reserved quantities.">
            <ResponsiveContainer height="100%" width="100%">
              <BarChart data={warehouseDistribution} margin={{top: 5, right: 12, left: -16, bottom: 0}}>
                <CartesianGrid stroke="var(--sp-border)" strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{fill: "var(--sp-text-muted)", fontSize: 10}} />
                <YAxis tick={{fill: "var(--sp-text-muted)", fontSize: 11}} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="units" name="Stock units" fill="#3C2A21" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartPanel> : null}
          {permissions.canViewProcurement ? <ChartPanel title="Procurement activity" detail="Recorded purchase, requisition, receipt, and return records.">
            <ResponsiveContainer height="100%" width="100%">
              <PieChart>
                <Pie data={procurementTypes} dataKey="count" nameKey="status" cx="50%" cy="50%" innerRadius={52} outerRadius={88} paddingAngle={3}>
                  {procurementTypes.map((item, index) => <Cell fill={chartColors[index % chartColors.length]} key={item.status} />)}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </ChartPanel> : null}
          {permissions.canViewSales ? <ChartPanel title="Sales order status" detail="Distribution across recorded sales orders.">
            <ResponsiveContainer height="100%" width="100%">
              <PieChart>
                <Pie data={orderStatus} dataKey="count" nameKey="status" cx="50%" cy="50%" innerRadius={52} outerRadius={88} paddingAngle={3}>
                  {orderStatus.map((item, index) => <Cell fill={chartColors[index % chartColors.length]} key={item.status} />)}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </ChartPanel> : null}
          {permissions.canViewInventory ? <ChartPanel title="Stock adjustment activity" detail="Recorded adjustment events by month; the current demo includes one adjustment.">
            <ResponsiveContainer height="100%" width="100%">
              <BarChart data={monthlyActivity.map((item) => ({month: item.month, adjustments: item.month === "Dec" ? pendingAdjustments : 0}))} margin={{top: 5, right: 12, left: -16, bottom: 0}}>
                <CartesianGrid stroke="var(--sp-border)" strokeDasharray="3 3" />
                <XAxis dataKey="month" tick={{fill: "var(--sp-text-muted)", fontSize: 11}} />
                <YAxis allowDecimals={false} tick={{fill: "var(--sp-text-muted)", fontSize: 11}} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="adjustments" name="Adjustments" fill="#B46A55" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartPanel> : null}
        </section>

        <section className="mt-7 grid gap-4 xl:grid-cols-[1.55fr_1fr]">
          <div className={`${surfaceClass} overflow-hidden`}>
            <div className="flex items-center justify-between gap-3 border-b border-[#D5CEA3]/60 px-5 py-4 dark:border-[#4A382C]">
              <div>
                <h2 className={`text-sm font-semibold ${headingClass}`}>Recent organizational activity</h2>
                <p className={`mt-1 text-xs ${mutedClass}`}>Historical activity in the selected date range.</p>
              </div>
              <Link className="inline-flex items-center gap-1 text-xs font-semibold text-[#3C2A21] hover:underline dark:text-[#D5CEA3]" href="/dashboard/viewer-auditor/activity">View all <ArrowUpRight className="h-3.5 w-3.5" /></Link>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-[#6E5D53] dark:text-[#BDB5AA]">
                  <tr>{["Activity", "Module", "Performed by", "Date", "Status"].map((heading) => <th className="whitespace-nowrap px-4 py-3 font-medium" key={heading}>{heading}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-[#D5CEA3]/50 dark:divide-[#4A382C]">
                  {activityRows.map((item) => (
                    <tr className="text-[#3C2A21] dark:text-[#E5E5CB]" key={item.id}>
                      <td className="min-w-48 px-4 py-3"><span className="font-medium">{item.action}</span><span className={`mt-0.5 block text-xs ${mutedClass}`}>{item.reference}</span></td>
                      <td className="px-4 py-3">{item.module}</td>
                      <td className="whitespace-nowrap px-4 py-3">{item.user}</td>
                      <td className="whitespace-nowrap px-4 py-3">{dateLabel(item.date)}</td>
                      <td className="px-4 py-3"><ActivityBadge status={item.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!activityRows.length ? <p className={`p-6 text-sm ${mutedClass}`}>No activity in the selected date range.</p> : null}
            </div>
          </div>

          <section className={`${surfaceClass} p-5`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className={`text-sm font-semibold ${headingClass}`}>Monitoring alerts</h2>
                <p className={`mt-1 text-xs ${mutedClass}`}>Illustrative alerts based on this demo data.</p>
              </div>
              <span className="rounded-full bg-[#E5E5CB] px-2 py-1 text-[10px] font-semibold text-[#3C2A21] dark:bg-[#3C2A21] dark:text-[#E5E5CB]">DEMO</span>
            </div>
            <div className="mt-4 space-y-3">
              {auditAlerts.filter((alert) =>
                (alert.module === "inventory" && permissions.canViewInventory) ||
                (alert.module === "procurement" && permissions.canViewProcurement) ||
                (alert.module === "authentication" && permissions.canViewAuditLogs),
              ).map((alert) => (
                <article className="rounded-xl border border-[#D5CEA3]/60 p-3 dark:border-[#4A382C]" key={alert.title}>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className={`text-sm font-medium ${headingClass}`}>{alert.title}</h3>
                    <ActivityBadge status={alert.severity} />
                  </div>
                  <p className={`mt-1.5 text-xs leading-5 ${mutedClass}`}>{alert.description}</p>
                  <p className={`mt-2 text-[10px] ${mutedClass}`}>{dateLabel(alert.date)} · Example monitoring event</p>
                </article>
              ))}
            </div>
          </section>
        </section>
        <p className={`mb-4 mt-4 text-[11px] ${mutedClass}`}>Charts, alerts, and records are static demonstration data; this page does not fetch or modify live organizational data.</p>
      </div>
    </main>
  );
}

function ActivityBadge({status}: {status: string}) {
  const tone = status === "High" || status === "Critical" || status === "Failed"
    ? "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300"
    : status === "Medium" || status === "Overdue"
      ? "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
      : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300";
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-1 text-[10px] font-semibold ${tone}`}>{status}</span>;
}
