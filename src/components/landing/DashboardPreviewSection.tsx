
"use client";

import { useState } from "react";
import {
  LayoutDashboard,
  Boxes,
  Warehouse,
  ShoppingCart,
  Truck,
  BarChart3,
  Settings,
  Bell,
  Search,
  ChevronDown,
  ArrowUpRight,
  ArrowDownRight,
  MoreHorizontal,
  Package,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  TrendingUp,
  Menu,
  X,
  FileBarChart,
  Activity,
} from "lucide-react";

type DashboardTab = "Overview" | "Inventory" | "Analytics";

const navigation = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Inventory", icon: Boxes },
  { label: "Warehouses", icon: Warehouse },
  { label: "Purchases", icon: Truck },
  { label: "Sales & Orders", icon: ShoppingCart },
  { label: "Analytics", icon: BarChart3 },
];

const inventoryItems = [
  {
    name: "Wireless Keyboard",
    sku: "KB-2041",
    category: "Electronics",
    quantity: 124,
    status: "In Stock",
  },
  {
    name: "Office Chair",
    sku: "CH-1025",
    category: "Furniture",
    quantity: 8,
    status: "Low Stock",
  },
  {
    name: "USB-C Hub",
    sku: "HB-3018",
    category: "Accessories",
    quantity: 76,
    status: "In Stock",
  },
  {
    name: "Monitor Stand",
    sku: "MS-4022",
    category: "Accessories",
    quantity: 0,
    status: "Out of Stock",
  },
];

const activities = [
  {
    title: "Purchase order received",
    detail: "PO-1042 · Main Warehouse",
    time: "10 min ago",
    type: "purchase",
  },
  {
    title: "Stock adjustment recorded",
    detail: "Wireless Keyboard · +24 units",
    time: "35 min ago",
    type: "inventory",
  },
  {
    title: "Customer order processed",
    detail: "ORD-2085 · Sales Department",
    time: "1 hour ago",
    type: "sales",
  },
  {
    title: "Low-stock alert generated",
    detail: "Office Chair · 8 units remaining",
    time: "2 hours ago",
    type: "alert",
  },
];

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    "In Stock":
      "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400",
    "Low Stock":
      "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
    "Out of Stock":
      "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400",
    Received:
      "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400",
    Pending:
      "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
    Processing:
      "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400",
  };

  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-semibold ${
        styles[status] ??
        "bg-[#E5E5CB] text-[#3C2A21] dark:bg-[#3C2A21] dark:text-[#E5E5CB]"
      }`}
    >
      {status}
    </span>
  );
}

function Sidebar() {
  return (
    <aside className="hidden w-[190px] shrink-0 flex-col border-r border-[#E8E3D7] bg-[#FCFBF8] dark:border-white/10 dark:bg-[#1D1713] lg:flex">
      {/* Brand */}
      <div className="flex h-[65px] items-center gap-2.5 border-b border-[#E8E3D7] px-5 dark:border-white/10">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#3C2A21] text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]">
          <Boxes size={18} />
        </div>

        <div>
          <p className="text-[12px] font-bold tracking-tight text-[#1A120B] dark:text-[#F8F5ED]">
            StockPilot
          </p>
          <p className="text-[9px] font-medium tracking-[0.15em] text-[#8A735D] dark:text-[#BDB5AA]">
            360 BUSINESS
          </p>
        </div>
      </div>

      {/* Organization */}
      <div className="mx-3 mt-5 rounded-lg border border-[#E8E3D7] bg-white p-3 dark:border-white/10 dark:bg-[#29221D]">
        <p className="text-[9px] text-[#8A8177] dark:text-[#BDB5AA]">
          WORKSPACE
        </p>
        <div className="mt-1 flex items-center justify-between">
          <span className="text-[11px] font-semibold text-[#3C2A21] dark:text-[#E5E5CB]">
            Acme Business
          </span>
          <ChevronDown size={13} className="text-[#8A735D]" />
        </div>
      </div>

      {/* Navigation */}
      <div className="mt-6 px-3">
        <p className="mb-3 px-2 text-[9px] font-semibold tracking-[0.14em] text-[#A39A7A]">
          MAIN MENU
        </p>

        <nav className="space-y-1">
          {navigation.map((item, index) => {
            const Icon = item.icon;
            const active = index === 0;

            return (
              <div
                key={item.label}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-[11px] font-medium ${
                  active
                    ? "bg-[#E5E5CB] text-[#3C2A21] dark:bg-[#3C2A21] dark:text-[#E5E5CB]"
                    : "text-[#746B62] dark:text-[#BDB5AA]"
                }`}
              >
                <Icon size={15} />
                {item.label}
              </div>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto border-t border-[#E8E3D7] p-3 dark:border-white/10">
        <div className="flex items-center gap-2 rounded-lg px-2 py-2 text-[11px] text-[#746B62] dark:text-[#BDB5AA]">
          <Settings size={15} />
          Settings
        </div>

        <div className="mt-2 flex items-center gap-2 rounded-lg bg-[#F0EDE2] p-2.5 dark:bg-[#29221D]">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#3C2A21] text-[10px] font-bold text-white dark:bg-[#D5CEA3] dark:text-[#1A120B]">
            JD
          </div>
          <div className="min-w-0">
            <p className="truncate text-[10px] font-semibold text-[#3C2A21] dark:text-[#E5E5CB]">
              John Doe
            </p>
            <p className="text-[9px] text-[#8A8177] dark:text-[#BDB5AA]">
              Administrator
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}

function Topbar() {
  return (
    <header className="flex h-[65px] items-center justify-between border-b border-[#E8E3D7] bg-white px-4 dark:border-white/10 dark:bg-[#211B17] sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Menu preview"
          className="text-[#746B62] lg:hidden dark:text-[#BDB5AA]"
        >
          <Menu size={19} />
        </button>

        <div>
          <p className="text-[12px] font-bold text-[#1A120B] dark:text-[#F8F5ED]">
            Dashboard Overview
          </p>
          <p className="hidden text-[9px] text-[#8A8177] dark:text-[#BDB5AA] sm:block">
            Welcome back, John. Here's your business overview.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 sm:gap-4">
        <div className="hidden h-8 w-36 items-center gap-2 rounded-lg border border-[#E8E3D7] px-2.5 md:flex dark:border-white/10">
          <Search size={13} className="text-[#8A8177]" />
          <span className="text-[9px] text-[#A39A7A]">Search anything...</span>
        </div>

        <button
          type="button"
          aria-label="Notifications preview"
          className="relative text-[#746B62] dark:text-[#BDB5AA]"
        >
          <Bell size={17} />
          <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full border border-white bg-[#B7794A] dark:border-[#211B17]" />
        </button>

        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E5E5CB] text-[10px] font-bold text-[#3C2A21] dark:bg-[#3C2A21] dark:text-[#E5E5CB]">
          JD
        </div>
      </div>
    </header>
  );
}

function StatCard({
  title,
  value,
  change,
  positive,
  icon: Icon,
  detail,
}: {
  title: string;
  value: string;
  change: string;
  positive: boolean;
  icon: typeof Package;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-[#E8E3D7] bg-white p-3.5 transition-shadow hover:shadow-md dark:border-white/10 dark:bg-[#29221D] sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-medium text-[#8A8177] dark:text-[#BDB5AA] sm:text-[11px]">
          {title}
        </p>
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#E5E5CB]/70 text-[#3C2A21] dark:bg-[#3C2A21] dark:text-[#D5CEA3]">
          <Icon size={14} />
        </div>
      </div>

      <p className="mt-3 text-xl font-bold tracking-tight text-[#1A120B] dark:text-[#F8F5ED] sm:text-2xl">
        {value}
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span
          className={`flex items-center gap-0.5 text-[9px] font-semibold ${
            positive ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
          }`}
        >
          {positive ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
          {change}
        </span>
        <span className="text-[9px] text-[#A39A7A] dark:text-[#BDB5AA]">
          {detail}
        </span>
      </div>
    </div>
  );
}

function SalesChart() {
  const bars = [35, 48, 40, 60, 49, 73, 58, 80, 67, 90, 72, 96];

  return (
    <div className="rounded-xl border border-[#E8E3D7] bg-white p-4 dark:border-white/10 dark:bg-[#29221D]">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-[12px] font-bold text-[#3C2A21] dark:text-[#E5E5CB]">
            Sales & Purchase Overview
          </h3>
          <p className="mt-1 text-[9px] text-[#8A8177] dark:text-[#BDB5AA]">
            Illustrative monthly activity
          </p>
        </div>

        <button
          type="button"
          className="flex items-center gap-1 rounded-md border border-[#E8E3D7] px-2 py-1 text-[9px] text-[#746B62] dark:border-white/10 dark:text-[#BDB5AA]"
        >
          This year <ChevronDown size={11} />
        </button>
      </div>

      <div className="mt-5 flex items-end gap-2">
        <div className="flex h-[125px] flex-col justify-between pb-1 text-[8px] text-[#A39A7A]">
          <span>100k</span>
          <span>75k</span>
          <span>50k</span>
          <span>25k</span>
          <span>0</span>
        </div>

        <div className="relative flex h-[125px] flex-1 items-end justify-between gap-1 border-b border-l border-[#E8E3D7] px-2 dark:border-white/10">
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="border-t border-dashed border-[#E8E3D7] dark:border-white/10"
              />
            ))}
          </div>

          {bars.map((height, index) => (
            <div
              key={index}
              className="relative z-10 flex h-full flex-1 items-end justify-center gap-[2px]"
            >
              <div
                className="w-1/2 rounded-t-[2px] bg-[#3C2A21] dark:bg-[#D5CEA3]"
                style={{ height: `${height}%` }}
              />
              <div
                className="w-1/2 rounded-t-[2px] bg-[#D5CEA3] dark:bg-[#8A735D]"
                style={{ height: `${Math.max(10, height - 18)}%` }}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="ml-8 mt-2 flex justify-between text-[8px] text-[#A39A7A]">
        {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map(
          (month) => (
            <span key={month}>{month}</span>
          )
        )}
      </div>

      <div className="mt-4 flex items-center gap-4">
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-[#3C2A21] dark:bg-[#D5CEA3]" />
          <span className="text-[9px] text-[#746B62] dark:text-[#BDB5AA]">
            Sales
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-[#D5CEA3] dark:bg-[#8A735D]" />
          <span className="text-[9px] text-[#746B62] dark:text-[#BDB5AA]">
            Purchases
          </span>
        </div>
      </div>
    </div>
  );
}

function InventoryDistribution() {
  const segments = [
    { label: "Electronics", value: "42%", width: "42%" },
    { label: "Furniture", value: "28%", width: "28%" },
    { label: "Accessories", value: "18%", width: "18%" },
    { label: "Other", value: "12%", width: "12%" },
  ];

  return (
    <div className="rounded-xl border border-[#E8E3D7] bg-white p-4 dark:border-white/10 dark:bg-[#29221D]">
      <h3 className="text-[12px] font-bold text-[#3C2A21] dark:text-[#E5E5CB]">
        Inventory Distribution
      </h3>
      <p className="mt-1 text-[9px] text-[#8A8177] dark:text-[#BDB5AA]">
        Stock distribution by category
      </p>

      <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-[#E5E5CB]/50 dark:bg-[#3C2A21]">
        {segments.map((segment, index) => (
          <div
            key={segment.label}
            className={[
              "h-full",
              index === 0
                ? "bg-[#3C2A21] dark:bg-[#D5CEA3]"
                : index === 1
                  ? "bg-[#8A735D] dark:bg-[#8A735D]"
                  : index === 2
                    ? "bg-[#C2B58E] dark:bg-[#A58C69]"
                    : "bg-[#E5E5CB] dark:bg-[#5A4031]",
            ].join(" ")}
            style={{ width: segment.width }}
          />
        ))}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3">
        {segments.map((segment, index) => (
          <div key={segment.label} className="flex items-center gap-2">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                index === 0
                  ? "bg-[#3C2A21] dark:bg-[#D5CEA3]"
                  : index === 1
                    ? "bg-[#8A735D]"
                    : index === 2
                      ? "bg-[#C2B58E]"
                      : "bg-[#D5CEA3]"
              }`}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[9px] text-[#746B62] dark:text-[#BDB5AA]">
                {segment.label}
              </p>
            </div>
            <span className="text-[9px] font-bold text-[#3C2A21] dark:text-[#E5E5CB]">
              {segment.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ActivityPanel() {
  return (
    <div className="rounded-xl border border-[#E8E3D7] bg-white p-4 dark:border-white/10 dark:bg-[#29221D]">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-[12px] font-bold text-[#3C2A21] dark:text-[#E5E5CB]">
            Recent Activity
          </h3>
          <p className="mt-1 text-[9px] text-[#8A8177] dark:text-[#BDB5AA]">
            Latest operational updates
          </p>
        </div>
        <MoreHorizontal size={17} className="text-[#8A8177]" />
      </div>

      <div className="space-y-4">
        {activities.map((activity) => (
          <div key={activity.title} className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                activity.type === "alert"
                  ? "bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400"
                  : "bg-[#E5E5CB]/60 text-[#3C2A21] dark:bg-[#3C2A21] dark:text-[#D5CEA3]"
              }`}
            >
              {activity.type === "purchase" ? (
                <Truck size={13} />
              ) : activity.type === "inventory" ? (
                <Boxes size={13} />
              ) : activity.type === "sales" ? (
                <ShoppingCart size={13} />
              ) : (
                <AlertTriangle size={13} />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold text-[#3C2A21] dark:text-[#E5E5CB]">
                {activity.title}
              </p>
              <p className="mt-1 truncate text-[9px] text-[#8A8177] dark:text-[#BDB5AA]">
                {activity.detail}
              </p>
            </div>

            <span className="shrink-0 text-[8px] text-[#A39A7A]">
              {activity.time}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function InventoryTable() {
  return (
    <div className="rounded-xl border border-[#E8E3D7] bg-white p-4 dark:border-white/10 dark:bg-[#29221D]">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-[12px] font-bold text-[#3C2A21] dark:text-[#E5E5CB]">
            Inventory Overview
          </h3>
          <p className="mt-1 text-[9px] text-[#8A8177] dark:text-[#BDB5AA]">
            Illustrative product stock records
          </p>
        </div>
        <button
          type="button"
          className="rounded-md border border-[#E8E3D7] px-2.5 py-1.5 text-[9px] font-medium text-[#746B62] dark:border-white/10 dark:text-[#BDB5AA]"
        >
          View all
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] text-left">
          <thead>
            <tr className="border-b border-[#E8E3D7] dark:border-white/10">
              {["PRODUCT", "SKU", "CATEGORY", "QUANTITY", "STATUS"].map(
                (heading) => (
                  <th
                    key={heading}
                    className="pb-3 pr-3 text-[8px] font-semibold tracking-wider text-[#A39A7A]"
                  >
                    {heading}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {inventoryItems.map((item) => (
              <tr
                key={item.sku}
                className="border-b border-[#F0EDE2] last:border-0 dark:border-white/5"
              >
                <td className="py-3 pr-3 text-[10px] font-semibold text-[#3C2A21] dark:text-[#E5E5CB]">
                  {item.name}
                </td>
                <td className="py-3 pr-3 text-[9px] text-[#8A8177] dark:text-[#BDB5AA]">
                  {item.sku}
                </td>
                <td className="py-3 pr-3 text-[9px] text-[#746B62] dark:text-[#BDB5AA]">
                  {item.category}
                </td>
                <td className="py-3 pr-3 text-[10px] font-semibold text-[#3C2A21] dark:text-[#E5E5CB]">
                  {item.quantity}
                </td>
                <td className="py-3 pr-3">
                  <StatusBadge status={item.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function OverviewContent() {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          title="Total Products"
          value="1,240"
          change="+8.2%"
          positive
          icon={Package}
          detail="vs last month"
        />
        <StatCard
          title="Total Warehouses"
          value="08"
          change="+1"
          positive
          icon={Warehouse}
          detail="this quarter"
        />
        <StatCard
          title="Purchase Orders"
          value="156"
          change="+12.5%"
          positive
          icon={Truck}
          detail="vs last month"
        />
        <StatCard
          title="Low Stock Items"
          value="24"
          change="Needs attention"
          positive={false}
          icon={AlertTriangle}
          detail="current inventory"
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <SalesChart />
        </div>
        <div className="xl:col-span-2">
          <InventoryDistribution />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <InventoryTable />
        </div>
        <div className="xl:col-span-2">
          <ActivityPanel />
        </div>
      </div>
    </>
  );
}

function InventoryContent() {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard title="Total Products" value="1,240" change="+8.2%" positive icon={Package} detail="vs last month" />
        <StatCard title="In Stock" value="986" change="+5.4%" positive icon={CheckCircle2} detail="available items" />
        <StatCard title="Low Stock" value="24" change="Attention" positive={false} icon={AlertTriangle} detail="below threshold" />
        <StatCard title="Out of Stock" value="12" change="Review" positive={false} icon={Boxes} detail="current products" />
      </div>

      <div className="mt-4">
        <InventoryTable />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-[#E8E3D7] bg-white p-4 dark:border-white/10 dark:bg-[#29221D]">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400" />
            <h3 className="text-[12px] font-bold text-[#3C2A21] dark:text-[#E5E5CB]">
              Stock Alerts
            </h3>
          </div>
          <p className="mt-3 text-2xl font-bold text-[#1A120B] dark:text-[#F8F5ED]">
            24 Items
          </p>
          <p className="mt-1 text-[10px] text-[#8A8177] dark:text-[#BDB5AA]">
            Products currently below their illustrative reorder thresholds.
          </p>
        </div>

        <div className="rounded-xl border border-[#E8E3D7] bg-white p-4 dark:border-white/10 dark:bg-[#29221D]">
          <div className="flex items-center gap-2">
            <Warehouse size={16} className="text-[#8A735D] dark:text-[#D5CEA3]" />
            <h3 className="text-[12px] font-bold text-[#3C2A21] dark:text-[#E5E5CB]">
              Warehouse Distribution
            </h3>
          </div>
          <p className="mt-3 text-2xl font-bold text-[#1A120B] dark:text-[#F8F5ED]">
            08 Locations
          </p>
          <p className="mt-1 text-[10px] text-[#8A8177] dark:text-[#BDB5AA]">
            Illustrative warehouse locations across the organization.
          </p>
        </div>
      </div>
    </>
  );
}

function AnalyticsContent() {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard title="Sales Orders" value="428" change="+12.4%" positive icon={ShoppingCart} detail="vs last period" />
        <StatCard title="Purchases" value="156" change="+8.1%" positive icon={Truck} detail="vs last period" />
        <StatCard title="Inventory Value" value="$84.2K" change="+6.3%" positive icon={Boxes} detail="illustrative value" />
        <StatCard title="Operations" value="92%" change="+4.8%" positive icon={Activity} detail="illustrative indicator" />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <SalesChart />
        </div>
        <div className="xl:col-span-2">
          <InventoryDistribution />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-[#E8E3D7] bg-white p-4 dark:border-white/10 dark:bg-[#29221D]">
          <div className="flex items-center gap-2">
            <TrendingUp size={16} className="text-[#8A735D] dark:text-[#D5CEA3]" />
            <h3 className="text-[12px] font-bold text-[#3C2A21] dark:text-[#E5E5CB]">
              Purchasing Trends
            </h3>
          </div>
          <p className="mt-3 text-2xl font-bold text-[#1A120B] dark:text-[#F8F5ED]">
            Monthly Overview
          </p>
          <p className="mt-1 text-[10px] text-[#8A8177] dark:text-[#BDB5AA]">
            Review purchasing patterns and incoming stock activity.
          </p>
        </div>

        <div className="rounded-xl border border-[#E8E3D7] bg-white p-4 dark:border-white/10 dark:bg-[#29221D]">
          <div className="flex items-center gap-2">
            <FileBarChart size={16} className="text-[#8A735D] dark:text-[#D5CEA3]" />
            <h3 className="text-[12px] font-bold text-[#3C2A21] dark:text-[#E5E5CB]">
              Business Insights
            </h3>
          </div>
          <p className="mt-3 text-2xl font-bold text-[#1A120B] dark:text-[#F8F5ED]">
            Operational Reports
          </p>
          <p className="mt-1 text-[10px] text-[#8A8177] dark:text-[#BDB5AA]">
            Review business indicators and historical operational activity.
          </p>
        </div>
      </div>
    </>
  );
}

export default function DashboardPreviewSection() {
  const [activeTab, setActiveTab] = useState<DashboardTab>("Overview");

  return (
    <section
      id="dashboard-preview"
      aria-labelledby="dashboard-preview-heading"
      className="overflow-hidden bg-[#F7F6F0] px-5 py-20 dark:bg-[#17120F] sm:px-8 sm:py-24 lg:px-12 lg:py-28"
    >
      <div className="mx-auto max-w-7xl">
        {/* Section heading */}
        <div className="mx-auto mb-12 max-w-3xl text-center sm:mb-16">
          <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#D5CEA3] bg-[#E5E5CB]/40 px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#5B4936] dark:border-[#D5CEA3]/30 dark:bg-[#3C2A21] dark:text-[#E5E5CB]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#8A735D]" />
            A Closer Look at StockPilot 360
          </span>

          <h2
            id="dashboard-preview-heading"
            className="text-3xl font-bold leading-tight tracking-tight text-[#1A120B] dark:text-[#F8F5ED] sm:text-4xl lg:text-5xl"
          >
            Your Entire Business.{" "}
            <span className="text-[#8A735D] dark:text-[#D5CEA3]">
              One Clear View.
            </span>
          </h2>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-8 text-[#746B62] dark:text-[#BDB5AA] sm:text-lg">
            Stay informed with a centralized dashboard that helps you
            understand inventory, operations, and business performance.
          </p>
        </div>

        {/* Preview controls */}
        <div className="mb-5 flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-xs font-medium text-[#746B62] dark:text-[#BDB5AA]">
              Application interface preview
            </span>
          </div>

          <div className="flex w-full items-center gap-1 rounded-xl border border-[#D5CEA3]/60 bg-white p-1 dark:border-white/10 dark:bg-[#211B17] sm:w-auto">
            {(["Overview", "Inventory", "Analytics"] as DashboardTab[]).map(
              (tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  aria-pressed={activeTab === tab}
                  className={`flex-1 rounded-lg px-4 py-2 text-xs font-semibold transition-all duration-200 sm:flex-none ${
                    activeTab === tab
                      ? "bg-[#3C2A21] text-white shadow-sm dark:bg-[#D5CEA3] dark:text-[#1A120B]"
                      : "text-[#746B62] hover:bg-[#F0EDE2] dark:text-[#BDB5AA] dark:hover:bg-[#3C2A21]"
                  }`}
                >
                  {tab}
                </button>
              )
            )}
          </div>
        </div>

        {/* Browser application frame */}
        <div className="overflow-hidden rounded-2xl border border-[#D5CEA3]/70 bg-white shadow-[0_25px_80px_-25px_rgba(60,42,33,0.22)] dark:border-white/10 dark:bg-[#211B17]">
          {/* Browser chrome */}
          <div className="flex h-11 items-center justify-between border-b border-[#E8E3D7] bg-[#F8F7F2] px-4 dark:border-white/10 dark:bg-[#1D1713] sm:px-5">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#D58C7B]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#D5B36D]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#8BAA82]" />
            </div>

            <div className="flex max-w-[240px] flex-1 items-center justify-center">
              <div className="flex w-full items-center justify-center gap-2 rounded-md border border-[#E8E3D7] bg-white px-3 py-1 dark:border-white/10 dark:bg-[#29221D]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <span className="truncate text-[9px] text-[#8A8177] dark:text-[#BDB5AA]">
                  app.stockpilot360.com/dashboard
                </span>
              </div>
            </div>

            <div className="w-9" />
          </div>

          {/* Application */}
          <div className="flex min-h-[600px] bg-[#F8F7F2] dark:bg-[#17120F]">
            <Sidebar />

            <div className="min-w-0 flex-1">
              <Topbar />

              <main className="p-3 sm:p-5 lg:p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[#1A120B] dark:text-[#F8F5ED] sm:text-lg">
                      {activeTab === "Overview"
                        ? "Business Overview"
                        : activeTab === "Inventory"
                          ? "Inventory Management"
                          : "Business Analytics"}
                    </h3>
                    <p className="mt-1 text-[9px] text-[#8A8177] dark:text-[#BDB5AA] sm:text-[10px]">
                      {activeTab === "Overview"
                        ? "A snapshot of your business operations."
                        : activeTab === "Inventory"
                          ? "Monitor products, stock levels and availability."
                          : "Understand trends and business performance."}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="rounded-lg border border-[#E8E3D7] bg-white px-2.5 py-2 text-[9px] text-[#746B62] dark:border-white/10 dark:bg-[#29221D] dark:text-[#BDB5AA]">
                      Last 30 days
                    </span>
                    <button
                      type="button"
                      aria-label="More dashboard options"
                      className="rounded-lg border border-[#E8E3D7] bg-white p-2 text-[#746B62] dark:border-white/10 dark:bg-[#29221D] dark:text-[#BDB5AA]"
                    >
                      <MoreHorizontal size={15} />
                    </button>
                  </div>
                </div>

                {/* Selected dashboard view */}
                <div className="animate-in fade-in duration-300">
                  {activeTab === "Overview" && <OverviewContent />}
                  {activeTab === "Inventory" && <InventoryContent />}
                  {activeTab === "Analytics" && <AnalyticsContent />}
                </div>

                {/* Preview notice */}
                <div className="mt-5 flex items-center justify-center gap-2 rounded-lg border border-dashed border-[#D5CEA3] bg-[#E5E5CB]/20 px-3 py-2 dark:border-[#69533F] dark:bg-[#3C2A21]/30">
                  <Activity size={12} className="text-[#8A735D] dark:text-[#D5CEA3]" />
                  <span className="text-[9px] text-[#746B62] dark:text-[#BDB5AA]">
                    Illustrative dashboard preview · Sample data, not live business records
                  </span>
                </div>
              </main>
            </div>
          </div>
        </div>

        {/* Supporting information */}
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            {
              icon: Boxes,
              title: "Inventory Visibility",
              description: "Keep track of products, quantities and stock alerts.",
            },
            {
              icon: BarChart3,
              title: "Business Analytics",
              description: "Understand purchasing, sales and operational trends.",
            },
            {
              icon: Clock3,
              title: "Operational Activity",
              description: "Review recent updates across your business workflows.",
            },
          ].map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.title}
                className="flex items-start gap-3 rounded-xl border border-[#D5CEA3]/40 bg-white/70 p-4 dark:border-white/10 dark:bg-[#211B17]"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E5E5CB]/60 text-[#3C2A21] dark:bg-[#3C2A21] dark:text-[#D5CEA3]">
                  <Icon size={17} />
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-[#3C2A21] dark:text-[#E5E5CB]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs leading-6 text-[#746B62] dark:text-[#BDB5AA]">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
