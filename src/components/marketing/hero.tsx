
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  TrendingUp,
  Package,
  Warehouse,
  ShoppingCart,
  BarChart3,
  CircleCheck,
} from "lucide-react";

const stats = [
  { label: "Total Products", value: "12,480", change: "+12.8%", icon: Boxes },
  { label: "Stock Value", value: "$284,650", change: "+8.2%", icon: TrendingUp },
  { label: "Active Orders", value: "1,284", change: "+5.4%", icon: ShoppingCart },
];

const activities = [
  { name: "Wireless Headphones", category: "Electronics", stock: 245, status: "In Stock" },
  { name: "Office Chair", category: "Furniture", stock: 12, status: "Low Stock" },
  { name: "Smart Watch", category: "Accessories", stock: 186, status: "In Stock" },
];

export default function Hero() {
  return (
    <section className="relative overflow-hidden bg-[#F8FAFD]">
      {/* Background decoration */}
      <div className="pointer-events-none absolute -right-40 -top-40 h-[550px] w-[550px] rounded-full bg-[#DBE2EF]/50 blur-3xl" />
      <div className="pointer-events-none absolute -left-40 bottom-0 h-[400px] w-[400px] rounded-full bg-[#3F72AF]/10 blur-3xl" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:gap-12 lg:px-10 lg:py-28">

        {/* Left Content */}
        <div className="max-w-xl">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#DBE2EF] bg-white px-4 py-2 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-xs font-semibold tracking-wide text-[#112D4E]">
              SMARTER INVENTORY. BETTER BUSINESS.
            </span>
            <ArrowUpRight size={14} className="text-[#3F72AF]" />
          </div>

          <h1 className="text-5xl font-bold leading-[1.12] tracking-tight text-[#112D4E] sm:text-6xl lg:text-[64px]">
            Take Control of
            <span className="mt-2 block text-[#3F72AF]">
              Every Inventory
            </span>
            Decision.
          </h1>

          <p className="mt-7 max-w-lg text-base leading-8 text-gray-600 sm:text-lg">
            Manage products, track stock across warehouses, streamline
            purchasing, and turn real-time inventory data into smarter
            business decisions — all in one powerful platform.
          </p>

          {/* CTA Buttons */}
          <div className="mt-9 flex flex-col gap-4 sm:flex-row">
            <Link
              href="/signup"
              className="group inline-flex items-center justify-center gap-3 rounded-xl bg-[#112D4E] px-7 py-4 text-sm font-semibold text-white shadow-lg shadow-[#112D4E]/15 transition hover:-translate-y-1 hover:bg-[#3F72AF]"
            >
              Get Started for Free
              <ArrowRight
                size={17}
                className="transition-transform group-hover:translate-x-1"
              />
            </Link>

            <Link
              href="/features"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#DBE2EF] bg-white px-7 py-4 text-sm font-semibold text-[#112D4E] transition hover:border-[#3F72AF] hover:bg-[#F8FAFD]"
            >
              Explore Features
              <ArrowUpRight size={16} />
            </Link>
          </div>

          {/* Trust Points */}
          <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3">
            {["Real-time tracking", "Multi-warehouse control", "Business insights"].map(
              (item) => (
                <div key={item} className="flex items-center gap-2">
                  <CircleCheck size={16} className="text-[#3F72AF]" />
                  <span className="text-xs font-medium text-gray-500">
                    {item}
                  </span>
                </div>
              )
            )}
          </div>
        </div>

        {/* Right Dashboard Preview */}
        <div className="relative mx-auto w-full max-w-[570px] lg:ml-auto">
          {/* Floating Badge */}
          <div className="absolute -right-3 -top-6 z-20 hidden items-center gap-2 rounded-xl border border-[#DBE2EF] bg-white px-4 py-3 shadow-xl sm:flex">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <TrendingUp size={19} />
            </div>
            <div>
              <p className="text-[10px] text-gray-400">Business Growth</p>
              <p className="text-sm font-bold text-[#112D4E]">+18.6%</p>
            </div>
          </div>

          {/* Dashboard Card */}
          <div className="overflow-hidden rounded-2xl border border-[#DBE2EF] bg-white shadow-2xl shadow-[#112D4E]/10">
            {/* Dashboard Header */}
            <div className="flex items-center justify-between border-b border-[#DBE2EF] px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#112D4E] text-white">
                  <Boxes size={19} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#112D4E]">
                    Business Overview
                  </h3>
                  <p className="text-[10px] text-gray-400">
                    Inventory Dashboard
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-[10px] font-semibold text-emerald-600">
                Live Overview
              </span>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-3 p-5">
              {stats.map((stat) => {
                const Icon = stat.icon;

                return (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-[#DBE2EF] bg-[#F8FAFD] p-3 sm:p-4"
                  >
                    <Icon size={17} className="mb-3 text-[#3F72AF]" />
                    <p className="text-[10px] text-gray-500">{stat.label}</p>
                    <p className="mt-1 text-base font-bold text-[#112D4E] sm:text-lg">
                      {stat.value}
                    </p>
                    <p className="mt-1 text-[10px] font-semibold text-emerald-600">
                      {stat.change}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Inventory Overview */}
            <div className="px-5 pb-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#112D4E]">
                  Recent Inventory
                </h3>
                <span className="text-xs font-medium text-[#3F72AF]">
                  View all
                </span>
              </div>

              <div className="overflow-hidden rounded-xl border border-[#DBE2EF]">
                <div className="grid grid-cols-[1.5fr_0.7fr_0.8fr] bg-[#F8FAFD] px-3 py-3 text-[10px] font-semibold text-gray-500 sm:px-4">
                  <span>PRODUCT</span>
                  <span>STOCK</span>
                  <span>STATUS</span>
                </div>

                {activities.map((item) => (
                  <div
                    key={item.name}
                    className="grid grid-cols-[1.5fr_0.7fr_0.8fr] items-center border-t border-[#DBE2EF] px-3 py-3 sm:px-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#112D4E]">
                        {item.name}
                      </p>
                      <p className="mt-0.5 text-[10px] text-gray-400">
                        {item.category}
                      </p>
                    </div>

                    <span className="text-xs font-semibold text-[#112D4E]">
                      {item.stock}
                    </span>

                    <span
                      className={`w-fit rounded-full px-2 py-1 text-[9px] font-semibold ${
                        item.status === "In Stock"
                          ? "bg-emerald-50 text-emerald-600"
                          : "bg-amber-50 text-amber-600"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Dashboard Footer */}
            <div className="flex items-center justify-between border-t border-[#DBE2EF] bg-[#F8FAFD] px-5 py-3">
              <div className="flex items-center gap-2 text-[10px] text-gray-500">
                <Warehouse size={14} />
                Multi-warehouse management
              </div>
              <BarChart3 size={17} className="text-[#3F72AF]" />
            </div>
          </div>

          {/* Floating Bottom Card */}
          <div className="absolute -bottom-7 -left-4 hidden items-center gap-3 rounded-xl border border-[#DBE2EF] bg-white p-4 shadow-xl sm:flex">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-[#3F72AF]">
              <Package size={20} />
            </div>
            <div>
              <p className="text-xs font-bold text-[#112D4E]">
                Inventory at a glance
              </p>
              <p className="mt-1 text-[10px] text-gray-400">
                Everything in one place.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Border */}
      <div className="h-px bg-gradient-to-r from-transparent via-[#DBE2EF] to-transparent" />
    </section>
  );
}
