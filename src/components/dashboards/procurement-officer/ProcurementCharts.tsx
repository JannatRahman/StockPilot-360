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
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartCard } from "@/components/dashboards/super-admin/PlatformCharts";
import { formatCentsCompact } from "@/lib/procurement-officer/calculations";

const PALETTE = ["#1A120B", "#3C2A21", "#D5CEA3", "#10B981", "#F59E0B", "#EF4444"];

export function MonthlySpendTrendChart({
  data,
}: {
  data: { month: string; spendCents: number; poCount: number }[];
}) {
  return (
    <ChartCard
      title="Monthly Purchase Spend"
      subtitle="Total committed PO spend across recent months"
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="poSpendGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3C2A21" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#3C2A21" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fontSize: 11, fill: "#64748B" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => formatCentsCompact(v)}
            />
            <Tooltip
              formatter={(value) => [formatCentsCompact(Number(value ?? 0)), "Spend"]}
              contentStyle={{ borderRadius: 10, borderColor: "#D5CEA3", fontSize: 12 }}
            />
            <Area
              type="monotone"
              dataKey="spendCents"
              name="Spend"
              stroke="#3C2A21"
              strokeWidth={2.5}
              fill="url(#poSpendGrad)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function PoStatusDistributionChart({
  data,
}: {
  data: { status: string; count: number }[];
}) {
  return (
    <ChartCard
      title="Purchase Orders by Status"
      subtitle="Current distribution across procurement lifecycle"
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

export function SupplierSpendBarChart({
  data,
}: {
  data: { supplier: string; spendCents: number }[];
}) {
  return (
    <ChartCard
      title="Top Suppliers by Spend"
      subtitle="Committed PO volume per active supplier"
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
            <XAxis
              type="number"
              tick={{ fontSize: 11, fill: "#64748B" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => formatCentsCompact(v)}
            />
            <YAxis
              type="category"
              dataKey="supplier"
              width={118}
              tick={{ fontSize: 11, fill: "#1A120B" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value) => [formatCentsCompact(Number(value ?? 0)), "Spend"]}
              contentStyle={{ borderRadius: 10, borderColor: "#D5CEA3", fontSize: 12 }}
            />
            <Bar dataKey="spendCents" name="Spend" fill="#1A120B" radius={[0, 6, 6, 0]} barSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function OnTimeDeliveryChart({
  data,
}: {
  data: { month: string; onTimeRate: number }[];
}) {
  return (
    <ChartCard
      title="Supplier On-Time Delivery Trend"
      subtitle="Monthly percentage of deliveries received on or before expected date"
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false} />
            <YAxis
              domain={[70, 100]}
              tick={{ fontSize: 11, fill: "#64748B" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => `${v}%`}
            />
            <Tooltip
              formatter={(value) => [`${Number(value ?? 0)}%`, "On-Time Rate"]}
              contentStyle={{ borderRadius: 10, borderColor: "#D5CEA3", fontSize: 12 }}
            />
            <Line
              type="monotone"
              dataKey="onTimeRate"
              name="On-Time %"
              stroke="#10B981"
              strokeWidth={2.5}
              dot={{ r: 4, fill: "#10B981" }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function WarehouseProcurementBarChart({
  data,
}: {
  data: { warehouse: string; spendCents: number; poCount: number }[];
}) {
  return (
    <ChartCard
      title="Procurement by Warehouse"
      subtitle="PO value allocated by destination hub"
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis dataKey="warehouse" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fontSize: 11, fill: "#64748B" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => formatCentsCompact(v)}
            />
            <Tooltip
              formatter={(value) => [formatCentsCompact(Number(value ?? 0)), "Spend"]}
              contentStyle={{ borderRadius: 10, borderColor: "#D5CEA3", fontSize: 12 }}
            />
            <Bar dataKey="spendCents" name="Spend" fill="#3C2A21" radius={[6, 6, 0, 0]} barSize={32} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function ReturnsTrendBarChart({
  data,
}: {
  data: { month: string; returnsCents: number }[];
}) {
  return (
    <ChartCard
      title="Purchase Returns Value"
      subtitle="Monthly value of supplier returns & credit claims"
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fontSize: 11, fill: "#64748B" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => formatCentsCompact(v)}
            />
            <Tooltip
              formatter={(value) => [formatCentsCompact(Number(value ?? 0)), "Returns"]}
              contentStyle={{ borderRadius: 10, borderColor: "#D5CEA3", fontSize: 12 }}
            />
            <Bar dataKey="returnsCents" name="Returns" fill="#F59E0B" radius={[6, 6, 0, 0]} barSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
