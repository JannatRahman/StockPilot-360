"use client";

import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartCard } from "@/components/dashboards/super-admin/PlatformCharts";
import { formatCentsCompact } from "@/lib/sales-manager/calculations";

const PALETTE = ["#3C2A21", "#8A735D", "#D5CEA3", "#10B981", "#F59E0B", "#E11D48"];

export function MonthlySalesTrendChart({
  data,
}: {
  data: { month: string; salesCents: number; orders: number }[];
}) {
  return (
    <ChartCard
      title="Monthly Sales Trend"
      subtitle="Mock revenue and order volume across recent months"
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="salesTrendGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3C2A21" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#3C2A21" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#D5CEA3" strokeOpacity={0.5} vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#6E5D53" }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fontSize: 11, fill: "#6E5D53" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => formatCentsCompact(v)}
            />
            <Tooltip
              formatter={(value) => [formatCentsCompact(Number(value ?? 0)), "Sales"]}
              contentStyle={{ borderRadius: 10, borderColor: "#D5CEA3", fontSize: 12 }}
            />
            <Area
              type="monotone"
              dataKey="salesCents"
              name="Sales"
              stroke="#3C2A21"
              strokeWidth={2.5}
              fill="url(#salesTrendGrad)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function OrdersByStatusChart({
  data,
}: {
  data: { status: string; count: number }[];
}) {
  return (
    <ChartCard
      title="Orders by Status"
      subtitle="Current sales order lifecycle breakdown"
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="count"
              nameKey="status"
              cx="50%"
              cy="50%"
              innerRadius={52}
              outerRadius={82}
              paddingAngle={3}
            >
              {data.map((entry, idx) => (
                <Cell key={entry.status} fill={PALETTE[idx % PALETTE.length]} />
              ))}
            </Pie>
            <Tooltip contentStyle={{ borderRadius: 10, borderColor: "#D5CEA3", fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function TopSellingProductsChart({
  data,
}: {
  data: { product: string; revenueCents: number; units: number }[];
}) {
  return (
    <ChartCard
      title="Top-Selling Products"
      subtitle="Revenue generated per SKU across active orders"
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#D5CEA3" strokeOpacity={0.5} horizontal={false} />
            <XAxis
              type="number"
              tick={{ fontSize: 11, fill: "#6E5D53" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => formatCentsCompact(v)}
            />
            <YAxis
              type="category"
              dataKey="product"
              width={126}
              tick={{ fontSize: 11, fill: "#1A120B" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value) => [formatCentsCompact(Number(value ?? 0)), "Sales"]}
              contentStyle={{ borderRadius: 10, borderColor: "#D5CEA3", fontSize: 12 }}
            />
            <Bar dataKey="revenueCents" name="Sales" fill="#3C2A21" radius={[0, 6, 6, 0]} barSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function SalesByWarehouseChart({
  data,
}: {
  data: { warehouse: string; salesCents: number }[];
}) {
  return (
    <ChartCard
      title="Sales by Warehouse"
      subtitle="Order value fulfilled by origin warehouse"
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#D5CEA3" strokeOpacity={0.5} vertical={false} />
            <XAxis dataKey="warehouse" tick={{ fontSize: 11, fill: "#6E5D53" }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fontSize: 11, fill: "#6E5D53" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => formatCentsCompact(v)}
            />
            <Tooltip
              formatter={(value) => [formatCentsCompact(Number(value ?? 0)), "Sales"]}
              contentStyle={{ borderRadius: 10, borderColor: "#D5CEA3", fontSize: 12 }}
            />
            <Bar dataKey="salesCents" name="Sales" fill="#8A735D" radius={[6, 6, 0, 0]} barSize={32} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
