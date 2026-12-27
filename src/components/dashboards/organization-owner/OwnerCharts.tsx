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
            <stop offset="5%" stopColor="#3C2A21" stopOpacity={0.3} />
            <stop offset="95%" stopColor="#3C2A21" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <YAxis
          tick={{ fontSize: 11, fill: "#64748B" }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
        />
        <Tooltip
          contentStyle={{ borderRadius: "10px", borderColor: "#D5CEA3", fontSize: "12px" }}
          formatter={(value) => [`$${Number(value).toLocaleString()}`, "Sales"]}
        />
        <Area
          type="monotone"
          dataKey="sales"
          name="Sales"
          stroke="#1A120B"
          strokeWidth={2}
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
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <YAxis
          tick={{ fontSize: 11, fill: "#64748B" }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
        />
        <Tooltip
          contentStyle={{ borderRadius: "10px", borderColor: "#D5CEA3", fontSize: "12px" }}
          formatter={(value) => [`$${Number(value).toLocaleString()}`, "Purchases"]}
        />
        <Line
          type="monotone"
          dataKey="purchases"
          name="Purchases"
          stroke="#3C2A21"
          strokeWidth={2.5}
          dot={{ r: 3, fill: "#1A120B" }}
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
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis
          dataKey="name"
          tick={{ fontSize: 10, fill: "#64748B" }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "#64748B" }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
        />
        <Tooltip
          contentStyle={{ borderRadius: "10px", borderColor: "#D5CEA3", fontSize: "12px" }}
          formatter={(value) => [`$${Number(value).toLocaleString()}`, "Stock Value"]}
        />
        <Bar
          dataKey="stockValue"
          name="Stock Value"
          fill="#3C2A21"
          radius={[8, 8, 0, 0]}
          maxBarSize={48}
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
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <YAxis
          tick={{ fontSize: 11, fill: "#64748B" }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
        />
        <Tooltip
          contentStyle={{ borderRadius: "10px", borderColor: "#D5CEA3", fontSize: "12px" }}
          formatter={(value) => `$${Number(value).toLocaleString()}`}
        />
        <Legend wrapperStyle={{ fontSize: "12px" }} />
        <Bar dataKey="sales" name="Sales" fill="#1A120B" radius={[4, 4, 0, 0]} />
        <Bar dataKey="cogs" name="COGS" fill="#D5CEA3" radius={[4, 4, 0, 0]} />
        <Bar dataKey="grossProfit" name="Gross Profit" fill="#3C2A21" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
