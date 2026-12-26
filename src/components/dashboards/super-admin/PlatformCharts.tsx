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
import type { MonthlyMetricPoint } from "@/types/super-admin";

const CHART_COLORS = {
  navy: "#1A120B",
  blue: "#3C2A21",
  lightBlue: "#8A735D",
  paleBlue: "#D5CEA3",
  emerald: "#10B981",
  rose: "#F43F5E",
  amber: "#F59E0B",
};

const PIE_COLORS = ["#BDB5AA", "#D5CEA3", "#8A735D", "#3C2A21"];

export function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-gradient-to-b from-white to-[#FAF8F2] p-5 dark:border-[#4A382C] dark:from-[#2B2019] dark:to-[#241A14]">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-[#1A120B] dark:text-[#F8F5ED]">{title}</h3>
        {subtitle ? (
          <p className="mt-0.5 text-xs text-[#6E5D53] dark:text-[#BDB5AA]">{subtitle}</p>
        ) : null}
      </div>
      <div className="h-64 w-full">{children}</div>
    </div>
  );
}

export function OrganizationGrowthChart({
  data,
  dataKey = "organizations",
  label = "Organizations",
}: {
  data: MonthlyMetricPoint[];
  dataKey?: "organizations" | "newOrganizations";
  label?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
        <defs>
          <linearGradient id="orgGrowthFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={CHART_COLORS.blue} stopOpacity={0.28} />
            <stop offset="95%" stopColor={CHART_COLORS.blue} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          contentStyle={{
            borderRadius: "10px",
            borderColor: "#D5CEA3",
            fontSize: "12px",
          }}
        />
        <Area
          type="monotone"
          dataKey={dataKey}
          name={label}
          stroke={CHART_COLORS.navy}
          strokeWidth={2}
          fill="url(#orgGrowthFill)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function UserGrowthChart({
  data,
  dataKey = "users",
  label = "Total Users",
}: {
  data: MonthlyMetricPoint[];
  dataKey?: "users" | "newUsers";
  label?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          contentStyle={{
            borderRadius: "10px",
            borderColor: "#D5CEA3",
            fontSize: "12px",
          }}
        />
        <Line
          type="monotone"
          dataKey={dataKey}
          name={label}
          stroke={CHART_COLORS.blue}
          strokeWidth={2.5}
          dot={{ r: 3, fill: CHART_COLORS.navy }}
          activeDot={{ r: 5 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function SubscriptionDistributionChart({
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
          innerRadius={54}
          outerRadius={82}
          paddingAngle={3}
        >
          {data.map((entry, idx) => (
            <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
          ))}
        </Pie>
        <Tooltip
          contentStyle={{
            borderRadius: "10px",
            borderColor: "#D5CEA3",
            fontSize: "12px",
          }}
        />
        <Legend wrapperStyle={{ fontSize: "12px" }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function OrganizationStatusChart({
  data,
}: {
  data: { name: string; count: number; fill: string }[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          contentStyle={{
            borderRadius: "10px",
            borderColor: "#D5CEA3",
            fontSize: "12px",
          }}
        />
        <Bar dataKey="count" name="Organizations" radius={[8, 8, 0, 0]} maxBarSize={56}>
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.fill} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function PlanDistributionBarChart({
  data,
}: {
  data: { name: string; count: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          contentStyle={{
            borderRadius: "10px",
            borderColor: "#D5CEA3",
            fontSize: "12px",
          }}
        />
        <Bar dataKey="count" name="Organizations" fill={CHART_COLORS.blue} radius={[8, 8, 0, 0]} maxBarSize={56} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function PlatformActivityChart({ data }: { data: MonthlyMetricPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="activityFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={CHART_COLORS.lightBlue} stopOpacity={0.45} />
            <stop offset="95%" stopColor={CHART_COLORS.lightBlue} stopOpacity={0.05} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <Tooltip
          contentStyle={{
            borderRadius: "10px",
            borderColor: "#D5CEA3",
            fontSize: "12px",
          }}
        />
        <Area
          type="monotone"
          dataKey="activityCount"
          name="Platform Events"
          stroke={CHART_COLORS.blue}
          strokeWidth={2}
          fill="url(#activityFill)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function TrialConversionChart({ data }: { data: MonthlyMetricPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          contentStyle={{
            borderRadius: "10px",
            borderColor: "#D5CEA3",
            fontSize: "12px",
          }}
        />
        <Bar
          dataKey="trialConversions"
          name="Trial-to-Paid Conversions"
          fill={CHART_COLORS.navy}
          radius={[6, 6, 0, 0]}
          maxBarSize={32}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
