"use client";

import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  MonthlyPerformancePoint,
  WarehouseStockSummary,
} from "@/types/owner";

const TOOLTIP_STYLE = {
  backgroundColor: "var(--sp-surface-elevated)",
  borderRadius: "12px",
  borderColor: "var(--sp-border)",
  color: "var(--foreground)",
  fontSize: "12px",
};

export function SalesPerformanceChart({
  data,
}: {
  data: MonthlyPerformancePoint[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="ownerSalesFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#10B981" stopOpacity={0.32} />
            <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--sp-border)" vertical={false} />
        <XAxis
          dataKey="month"
          tick={{ fontSize: 11, fill: "var(--sp-text-muted)" }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "var(--sp-text-muted)" }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
        />
        <Tooltip
          contentStyle={TOOLTIP_STYLE}
          formatter={(value) => [`$${Number(value).toLocaleString()}`, "Sales"]}
        />
        <Area
          type="monotone"
          dataKey="sales"
          name="Sales"
          stroke="#14533C"
          strokeWidth={2.5}
          fill="url(#ownerSalesFill)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function PurchasePerformanceChart({
  data,
}: {
  data: MonthlyPerformancePoint[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--sp-border)" vertical={false} />
        <XAxis
          dataKey="month"
          tick={{ fontSize: 11, fill: "var(--sp-text-muted)" }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "var(--sp-text-muted)" }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
        />
        <Tooltip
          contentStyle={TOOLTIP_STYLE}
          formatter={(value) => [`$${Number(value).toLocaleString()}`, "Purchases"]}
        />
        <Line
          type="monotone"
          dataKey="purchases"
          name="Purchases"
          stroke="#E87A4A"
          strokeWidth={2.5}
          dot={{ r: 3.5, fill: "#E87A4A" }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function WarehouseStockChart({
  data,
}: {
  data: WarehouseStockSummary[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--sp-border)" vertical={false} />
        <XAxis
          dataKey="name"
          tick={{ fontSize: 10, fill: "var(--sp-text-muted)" }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "var(--sp-text-muted)" }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
        />
        <Tooltip
          contentStyle={TOOLTIP_STYLE}
          formatter={(value) => [`$${Number(value).toLocaleString()}`, "Stock Value"]}
        />
        <Bar
          dataKey="stockValue"
          name="Stock Value"
          fill="#14533C"
          radius={[999, 999, 6, 6]}
          maxBarSize={36}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function FinancialComparisonChart({
  data,
}: {
  data: MonthlyPerformancePoint[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--sp-border)" vertical={false} />
        <XAxis
          dataKey="month"
          tick={{ fontSize: 11, fill: "var(--sp-text-muted)" }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "var(--sp-text-muted)" }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
        />
        <Tooltip
          contentStyle={TOOLTIP_STYLE}
          formatter={(value) => `$${Number(value).toLocaleString()}`}
        />
        <Legend wrapperStyle={{ fontSize: "12px" }} />
        <Bar dataKey="sales" name="Sales" fill="#14533C" radius={[6, 6, 0, 0]} />
        <Bar dataKey="cogs" name="COGS" fill="#A7F3D0" radius={[6, 6, 0, 0]} />
        <Bar dataKey="grossProfit" name="Gross Profit" fill="#E87A4A" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
