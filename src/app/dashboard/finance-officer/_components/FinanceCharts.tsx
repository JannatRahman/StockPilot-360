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
import { formatTakaCompact } from "../_lib/currency";

const PALETTE = ["#3C2A21", "#8A735D", "#D5CEA3", "#10B981", "#F59E0B", "#E11D48"];

export function RevenueCogsProfitChart({
  data,
}: {
  data: { period: string; revenueMinor: number; cogsMinor: number; profitMinor: number }[];
}) {
  return (
    <ChartCard
      title="Revenue vs COGS vs Gross Profit"
      subtitle="Calculated directly from mock sales orders and costing layers"
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#D5CEA3" strokeOpacity={0.5} vertical={false} />
            <XAxis dataKey="period" tick={{ fontSize: 12, fill: "#6E5D53" }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fontSize: 11, fill: "#6E5D53" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => formatTakaCompact(v)}
            />
            <Tooltip
              formatter={(value) => formatTakaCompact(Number(value ?? 0))}
              contentStyle={{ borderRadius: 10, borderColor: "#D5CEA3", fontSize: 12 }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="revenueMinor" name="Revenue" fill="#3C2A21" radius={[4, 4, 0, 0]} />
            <Bar dataKey="cogsMinor" name="COGS" fill="#D5CEA3" radius={[4, 4, 0, 0]} />
            <Bar dataKey="profitMinor" name="Gross Profit" fill="#10B981" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function SingleSeriesAreaChart({
  title,
  subtitle,
  data,
  dataKey,
  label,
  color = "#3C2A21",
}: {
  title: string;
  subtitle: string;
  data: { period: string; [key: string]: string | number }[];
  dataKey: string;
  label: string;
  color?: string;
}) {
  return (
    <ChartCard title={title} subtitle={subtitle}>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#D5CEA3" strokeOpacity={0.5} vertical={false} />
            <XAxis dataKey="period" tick={{ fontSize: 12, fill: "#6E5D53" }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fontSize: 11, fill: "#6E5D53" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => formatTakaCompact(v)}
            />
            <Tooltip
              formatter={(value) => [formatTakaCompact(Number(value ?? 0)), label]}
              contentStyle={{ borderRadius: 10, borderColor: "#D5CEA3", fontSize: 12 }}
            />
            <Area
              type="monotone"
              dataKey={dataKey}
              name={label}
              stroke={color}
              strokeWidth={2.5}
              fill={color}
              fillOpacity={0.14}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function CategoryPieChart({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle: string;
  data: { name: string; valueMinor: number }[];
}) {
  return (
    <ChartCard title={title} subtitle={subtitle}>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="valueMinor"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={52}
              outerRadius={82}
              paddingAngle={3}
            >
              {data.map((entry, idx) => (
                <Cell key={entry.name} fill={PALETTE[idx % PALETTE.length]} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value) => formatTakaCompact(Number(value ?? 0))}
              contentStyle={{ borderRadius: 10, borderColor: "#D5CEA3", fontSize: 12 }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function HorizontalBarMetricChart({
  title,
  subtitle,
  data,
  dataKey,
  label,
  color = "#3C2A21",
}: {
  title: string;
  subtitle: string;
  data: { name: string; [key: string]: string | number }[];
  dataKey: string;
  label: string;
  color?: string;
}) {
  return (
    <ChartCard title={title} subtitle={subtitle}>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#D5CEA3" strokeOpacity={0.5} horizontal={false} />
            <XAxis
              type="number"
              tick={{ fontSize: 11, fill: "#6E5D53" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => formatTakaCompact(v)}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={130}
              tick={{ fontSize: 11, fill: "#1A120B" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value) => [formatTakaCompact(Number(value ?? 0)), label]}
              contentStyle={{ borderRadius: 10, borderColor: "#D5CEA3", fontSize: 12 }}
            />
            <Bar dataKey={dataKey} name={label} fill={color} radius={[0, 6, 6, 0]} barSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function MarginLineChart({
  title,
  subtitle,
  data,
}: {
  title: string;
  subtitle: string;
  data: { period: string; marginPercent: number }[];
}) {
  return (
    <ChartCard title={title} subtitle={subtitle}>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#D5CEA3" strokeOpacity={0.5} vertical={false} />
            <XAxis dataKey="period" tick={{ fontSize: 12, fill: "#6E5D53" }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fontSize: 11, fill: "#6E5D53" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => `${v}%`}
            />
            <Tooltip
              formatter={(value) => [`${Number(value ?? 0)}%`, "Gross Margin"]}
              contentStyle={{ borderRadius: 10, borderColor: "#D5CEA3", fontSize: 12 }}
            />
            <Line
              type="monotone"
              dataKey="marginPercent"
              name="Gross Margin %"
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
