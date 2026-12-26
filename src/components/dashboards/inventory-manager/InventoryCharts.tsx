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

const PIE_COLORS = ["#1A120B", "#3C2A21", "#D5CEA3", "#10B981", "#F59E0B", "#64748B"];

export function InventoryValueChart({
  data,
}: {
  data: { period: string; valueDollars: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="invValFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#3C2A21" stopOpacity={0.3} />
            <stop offset="95%" stopColor="#3C2A21" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="period" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <YAxis
          tick={{ fontSize: 11, fill: "#64748B" }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
        />
        <Tooltip
          contentStyle={{ borderRadius: "10px", borderColor: "#D5CEA3", fontSize: "12px" }}
          formatter={(v) => [`$${Number(v).toLocaleString()}`, "Inventory Value"]}
        />
        <Area
          type="monotone"
          dataKey="valueDollars"
          name="Inventory Value"
          stroke="#1A120B"
          strokeWidth={2}
          fill="url(#invValFill)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function WarehouseDistributionChart({
  data,
}: {
  data: { name: string; units: number; valueDollars: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <Tooltip
          contentStyle={{ borderRadius: "10px", borderColor: "#D5CEA3", fontSize: "12px" }}
        />
        <Bar dataKey="units" name="On-Hand Units" fill="#3C2A21" radius={[8, 8, 0, 0]} maxBarSize={48} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CategoryPieChart({
  data,
}: {
  data: { name: string; value: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="48%"
          innerRadius={52}
          outerRadius={80}
          paddingAngle={3}
        >
          {data.map((entry, idx) => (
            <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
          ))}
        </Pie>
        <Tooltip contentStyle={{ borderRadius: "10px", borderColor: "#D5CEA3", fontSize: "12px" }} />
        <Legend wrapperStyle={{ fontSize: "11px" }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function MovementTrendsChart({
  data,
}: {
  data: { period: string; incomingMovements: number; outgoingMovements: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="period" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip contentStyle={{ borderRadius: "10px", borderColor: "#D5CEA3", fontSize: "12px" }} />
        <Legend wrapperStyle={{ fontSize: "12px" }} />
        <Line type="monotone" dataKey="incomingMovements" name="Incoming" stroke="#10B981" strokeWidth={2} />
        <Line type="monotone" dataKey="outgoingMovements" name="Outgoing" stroke="#3C2A21" strokeWidth={2} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function StockHealthChart({
  data,
}: {
  data: { status: string; count: number; fill: string }[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="status" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip contentStyle={{ borderRadius: "10px", borderColor: "#D5CEA3", fontSize: "12px" }} />
        <Bar dataKey="count" name="Balances" radius={[8, 8, 0, 0]} maxBarSize={48}>
          {data.map((item) => (
            <Cell key={item.status} fill={item.fill} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function VelocityChart({
  data,
}: {
  data: { label: string; count: number; fill: string }[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip contentStyle={{ borderRadius: "10px", borderColor: "#D5CEA3", fontSize: "12px" }} />
        <Bar dataKey="count" name="Products" radius={[8, 8, 0, 0]} maxBarSize={52}>
          {data.map((item) => (
            <Cell key={item.label} fill={item.fill} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
