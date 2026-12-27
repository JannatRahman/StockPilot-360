
"use client";

import {
  Boxes,
  Warehouse,
  Truck,
  ShoppingCart,
  ChartNoAxesCombined,
  FileBarChart,
  ArrowUpRight,
  Package,
  ArrowDownUp,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  ClipboardList,
  type LucideIcon,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

type Feature = {
  number: string;
  title: string;
  description: string;
  points: string[];
  icon: LucideIcon;
  style: string;
  visual: ReactNode;
};

const cardTransition = {
  duration: 0.55,
  ease: [0.22, 1, 0.36, 1] as const,
};

function PreviewShell({
  title,
  icon: Icon,
  children,
}: {
  title?: string;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <div className="relative mt-7 overflow-hidden rounded-xl border border-[#D5CEA3]/50 bg-[#FCFBF7] p-3.5 shadow-[0_4px_18px_rgba(60,42,33,0.04)] dark:border-white/[0.09] dark:bg-[#191511] sm:p-4">
      {title && (
        <div className="mb-4 flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-wide text-[#3C2A21] dark:text-[#E5E5CB]">
            {title}
          </span>
          {Icon && (
            <Icon
              size={16}
              strokeWidth={1.7}
              className="text-[#8A735D] dark:text-[#D5CEA3]"
            />
          )}
        </div>
      )}
      {children}
    </div>
  );
}

function InventoryVisual() {
  const metrics = [
    { label: "Products", value: "1,240", change: "+12%" },
    { label: "In Stock", value: "986", change: "79.5%" },
    { label: "Low Stock", value: "24", change: "Attention" },
  ];

  return (
    <PreviewShell title="Stock Overview" icon={Boxes}>
      <div className="grid grid-cols-3 gap-2">
        {metrics.map((item, index) => (
          <motion.div
            key={item.label}
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ ...cardTransition, delay: index * 0.08 }}
            className="rounded-lg border border-[#E9E5D7] bg-white p-2.5 dark:border-white/[0.06] dark:bg-[#24201B] sm:p-3"
          >
            <p className="text-[9px] text-[#8A8177] dark:text-[#BDB5AA] sm:text-[10px]">
              {item.label}
            </p>
            <p className="mt-1 text-base font-bold tracking-tight text-[#1A1A18] dark:text-[#F8F5ED] sm:text-lg">
              {item.value}
            </p>
            <p className="mt-1 text-[9px] text-[#8A735D] dark:text-[#D5CEA3]">
              {item.change}
            </p>
          </motion.div>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-2.5 rounded-lg bg-[#F3F0E5] p-3 dark:bg-[#2B241D]">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#E5E5CB] dark:bg-[#45382A]">
          <AlertTriangle
            size={14}
            className="text-[#8A6540] dark:text-[#D5CEA3]"
          />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold text-[#3C2A21] dark:text-[#E5E5CB]">
            Stock alert
          </p>
          <p className="text-[10px] text-[#81766B] dark:text-[#BDB5AA]">
            24 products need attention.
          </p>
        </div>
        <ArrowUpRight
          size={14}
          className="ml-auto shrink-0 text-[#8A735D] dark:text-[#D5CEA3]"
        />
      </div>
    </PreviewShell>
  );
}

function WarehouseVisual() {
  const warehouses = [
    { name: "Main Warehouse", progress: 85, stock: "8,450 items" },
    { name: "North Branch", progress: 64, stock: "4,280 items" },
    { name: "South Branch", progress: 72, stock: "5,120 items" },
  ];

  return (
    <PreviewShell title="Warehouse Locations" icon={Warehouse}>
      <div className="space-y-4">
        {warehouses.map((warehouse, index) => (
          <div key={warehouse.name}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#4B4036] dark:text-[#E5E5CB]">
                  {warehouse.name}
                </p>
                <p className="mt-0.5 text-[9px] text-[#A0968B] dark:text-[#AFA69B]">
                  {warehouse.stock}
                </p>
              </div>
              <span className="text-[11px] font-semibold text-[#3C2A21] dark:text-[#D5CEA3]">
                {warehouse.progress}%
              </span>
            </div>

            <div className="h-1.5 overflow-hidden rounded-full bg-[#EAE6D8] dark:bg-[#3C3026]">
              <motion.div
                initial={{ scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={{ once: true }}
                transition={{
                  duration: 0.9,
                  delay: index * 0.15,
                  ease: "easeOut",
                }}
                style={{
                  width: `${warehouse.progress}%`,
                  transformOrigin: "left",
                }}
                className="h-full rounded-full bg-[#8A735D] dark:bg-[#D5CEA3]"
              />
            </div>
          </div>
        ))}
      </div>
    </PreviewShell>
  );
}

function ProcurementVisual() {
  const orders = [
    { id: "PO-1042", status: "Received", color: "received" },
    { id: "PO-1043", status: "Pending", color: "pending" },
    { id: "PO-1044", status: "Processing", color: "processing" },
  ];

  return (
    <PreviewShell title="Purchase Orders" icon={ClipboardList}>
      <div className="space-y-2">
        {orders.map((order, index) => (
          <motion.div
            key={order.id}
            initial={{ opacity: 0, x: -8 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ ...cardTransition, delay: index * 0.1 }}
            className="flex items-center justify-between gap-3 rounded-lg border border-[#ECE8DC] bg-white px-3 py-3 dark:border-white/[0.06] dark:bg-[#24201B]"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#F1EEE3] dark:bg-[#3C3026]">
                <Package
                  size={14}
                  className="text-[#8A735D] dark:text-[#D5CEA3]"
                />
              </div>
              <span className="text-[11px] font-medium text-[#4B4036] dark:text-[#E0D9CE]">
                {order.id}
              </span>
            </div>

            <span
              className={`rounded-full px-2.5 py-1 text-[9px] font-medium ${
                order.color === "received"
                  ? "bg-[#E9EFE3] text-[#55734A] dark:bg-[#293729] dark:text-[#B6D0A9]"
                  : order.color === "pending"
                    ? "bg-[#F5EEDC] text-[#94713C] dark:bg-[#3A3021] dark:text-[#D9BD83]"
                    : "bg-[#EAE9E2] text-[#706C5E] dark:bg-[#343129] dark:text-[#D0C9AD]"
              }`}
            >
              {order.status}
            </span>
          </motion.div>
        ))}
      </div>
    </PreviewShell>
  );
}

function SalesVisual() {
  const steps = [
    { label: "Placed", icon: CheckCircle2 },
    { label: "Packed", icon: Package },
    { label: "Shipped", icon: Truck },
  ];

  return (
    <PreviewShell title="Order Fulfillment" icon={ShoppingCart}>
      <div className="flex items-center justify-between gap-1">
        {steps.map((step, index) => {
          const Icon = step.icon;

          return (
            <div
              key={step.label}
              className="relative flex flex-1 flex-col items-center"
            >
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                whileInView={{ scale: 1, opacity: 1 }}
                viewport={{ once: true }}
                transition={{ ...cardTransition, delay: index * 0.15 }}
                className={`relative z-10 flex h-9 w-9 items-center justify-center rounded-xl sm:h-10 sm:w-10 ${
                  index === 2
                    ? "bg-[#3C2A21] text-white shadow-md dark:bg-[#D5CEA3] dark:text-[#1A1A18]"
                    : "bg-[#EAE6D8] text-[#5B4936] dark:bg-[#3C3026] dark:text-[#D5CEA3]"
                }`}
              >
                <Icon size={16} strokeWidth={1.8} />
              </motion.div>
              <span className="mt-2 text-[10px] font-medium text-[#746B62] dark:text-[#BDB5AA]">
                {step.label}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between rounded-lg bg-[#F3F0E5] px-3 py-2.5 dark:bg-[#2B241D]">
        <span className="text-[10px] text-[#746B62] dark:text-[#BDB5AA]">
          Current order
        </span>
        <span className="text-[10px] font-semibold text-[#3C2A21] dark:text-[#E5E5CB]">
          #ORD-2084
        </span>
      </div>
    </PreviewShell>
  );
}

function AnalyticsVisual() {
  const bars = [35, 55, 43, 72, 58, 88, 68, 96, 76, 100, 82, 92];

  return (
    <PreviewShell title="Business Performance" icon={TrendingUp}>
      <div className="mb-3 flex items-end justify-between">
        <div>
          <p className="text-[9px] text-[#92877B] dark:text-[#BDB5AA]">
            Monthly activity
          </p>
          <p className="mt-1 text-xl font-bold tracking-tight text-[#1A1A18] dark:text-[#F8F5ED]">
            84.6%
          </p>
        </div>
        <span className="mb-1 rounded-full bg-[#E9EFE3] px-2 py-1 text-[9px] font-medium text-[#55734A] dark:bg-[#293729] dark:text-[#B6D0A9]">
          +12.8%
        </span>
      </div>

      <div className="flex h-24 items-end gap-1.5 sm:gap-2">
        {bars.map((height, index) => (
          <motion.div
            key={index}
            initial={{ scaleY: 0 }}
            whileInView={{ scaleY: 1 }}
            viewport={{ once: true }}
            transition={{
              duration: 0.7,
              delay: index * 0.035,
              ease: "easeOut",
            }}
            style={{
              height: `${height}%`,
              transformOrigin: "bottom",
            }}
            className={`flex-1 rounded-t-sm ${
              index === 9
                ? "bg-[#3C2A21] dark:bg-[#D5CEA3]"
                : "bg-[#D5CEA3] dark:bg-[#756047]"
            }`}
          />
        ))}
      </div>

      <div className="mt-3 flex justify-between text-[9px] text-[#A0968B] dark:text-[#BDB5AA]">
        <span>Jan</span>
        <span>Mar</span>
        <span>May</span>
        <span>Jul</span>
        <span>Sep</span>
        <span>Dec</span>
      </div>
    </PreviewShell>
  );
}

function ReportsVisual() {
  const reports = [
    { name: "Inventory Report", icon: Boxes },
    { name: "Purchase Report", icon: ClipboardList },
    { name: "Stock Movement", icon: ArrowDownUp },
  ];

  return (
    <PreviewShell title="Available Reports" icon={FileBarChart}>
      <div className="space-y-2">
        {reports.map((report, index) => {
          const Icon = report.icon;

          return (
            <motion.div
              key={report.name}
              initial={{ opacity: 0, x: -8 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ ...cardTransition, delay: index * 0.1 }}
              className="group/report flex items-center gap-3 rounded-lg border border-[#ECE8DC] bg-white p-2.5 transition-colors hover:border-[#D5CEA3] dark:border-white/[0.06] dark:bg-[#24201B] dark:hover:border-[#8A735D]"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F1EEE3] text-[#5B4936] dark:bg-[#3C3026] dark:text-[#D5CEA3]">
                <Icon size={15} strokeWidth={1.8} />
              </div>
              <span className="flex-1 text-[10px] font-medium text-[#4B4036] dark:text-[#E0D9CE] sm:text-[11px]">
                {report.name}
              </span>
              <ArrowUpRight
                size={14}
                className="text-[#A0968B] transition-transform group-hover/report:-translate-y-0.5 group-hover/report:translate-x-0.5 group-hover/report:text-[#8A735D] dark:text-[#D5CEA3]"
              />
            </motion.div>
          );
        })}
      </div>
    </PreviewShell>
  );
}

const features: Feature[] = [
  {
    number: "01",
    title: "Inventory Management",
    description:
      "Maintain control over your products, stock levels, and inventory movements from one organized workspace.",
    points: [
      "Products, categories & SKUs",
      "Stock movements & adjustments",
      "Low-stock identification",
    ],
    icon: Boxes,
    style: "lg:col-span-2",
    visual: <InventoryVisual />,
  },
  {
    number: "02",
    title: "Warehouse Management",
    description:
      "Oversee multiple warehouse locations and keep stock movement organized across your operations.",
    points: [
      "Multiple warehouse management",
      "Stock transfers & receiving",
      "Picking, dispatch & stock counts",
    ],
    icon: Warehouse,
    style: "lg:col-span-1",
    visual: <WarehouseVisual />,
  },
  {
    number: "03",
    title: "Purchase & Supplier Management",
    description:
      "Keep supplier information, purchasing activities, and incoming deliveries organized.",
    points: [
      "Supplier information",
      "Requisitions & purchase orders",
      "Delivery & supplier monitoring",
    ],
    icon: Truck,
    style: "lg:col-span-1",
    visual: <ProcurementVisual />,
  },
  {
    number: "04",
    title: "Sales & Order Management",
    description:
      "Organize customer orders and follow the fulfillment process with better operational visibility.",
    points: [
      "Customer order management",
      "Order status tracking",
      "Product availability monitoring",
    ],
    icon: ShoppingCart,
    style: "lg:col-span-2",
    visual: <SalesVisual />,
  },
  {
    number: "05",
    title: "Business Analytics",
    description:
      "Understand business performance through purchasing trends, sales activity, and inventory indicators.",
    points: [
      "Business performance monitoring",
      "Purchasing & sales trends",
      "Inventory valuation",
    ],
    icon: ChartNoAxesCombined,
    style: "lg:col-span-2",
    visual: <AnalyticsVisual />,
  },
  {
    number: "06",
    title: "Reports & Insights",
    description:
      "Access organized reports to review inventory activity, procurement, and historical operations.",
    points: [
      "Inventory & procurement reports",
      "Historical stock movements",
      "Operational business insights",
    ],
    icon: FileBarChart,
    style: "lg:col-span-1",
    visual: <ReportsVisual />,
  },
];

function FeatureCard({ feature }: { feature: Feature }) {
  const Icon = feature.icon;
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.article
      initial={
        shouldReduceMotion
          ? false
          : { opacity: 0, y: 24, rotateX: 3 }
      }
      whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={cardTransition}
      whileHover={
        shouldReduceMotion
          ? undefined
          : {
              y: -5,
              rotateX: 1,
              rotateY: -1,
              transition: { duration: 0.25 },
            }
      }
      style={{ transformStyle: "preserve-3d" }}
      className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border border-[#D5CEA3]/50 bg-white p-5 shadow-[0_3px_16px_rgba(60,42,33,0.035)] transition-[border-color,box-shadow] duration-300 hover:border-[#A99573]/70 hover:shadow-[0_14px_35px_rgba(60,42,33,0.09)] dark:border-white/[0.08] dark:bg-[#211B17] dark:hover:border-[#D5CEA3]/30 dark:hover:shadow-[0_14px_35px_rgba(0,0,0,0.22)] sm:p-6 ${feature.style}`}
    >
      {/* Subtle background accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#E5E5CB]/20 blur-3xl transition-opacity duration-500 group-hover:opacity-100 dark:bg-[#D5CEA3]/[0.04]"
      />

      <div className="relative flex items-start justify-between">
        <motion.div
          whileHover={shouldReduceMotion ? undefined : { rotate: -5, scale: 1.06 }}
          transition={{ duration: 0.25 }}
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E5E5CB]/65 text-[#3C2A21] transition-colors duration-300 group-hover:bg-[#D5CEA3] dark:bg-[#3C2A21] dark:text-[#E5E5CB] dark:group-hover:bg-[#D5CEA3] dark:group-hover:text-[#1A1A18] sm:h-11 sm:w-11"
        >
          <Icon size={20} strokeWidth={1.7} />
        </motion.div>

        <span className="pt-1 text-[10px] font-semibold tracking-[0.16em] text-[#A39A7A] dark:text-[#AFA68E]">
          {feature.number}
        </span>
      </div>

      <div className="relative">
        <h3 className="mt-5 text-lg font-semibold leading-snug tracking-tight text-[#1A1A18] dark:text-[#F8F5ED] sm:text-xl">
          {feature.title}
        </h3>

        <p className="mt-2.5 max-w-xl text-[13px] leading-6 text-[#746B62] dark:text-[#BDB5AA]">
          {feature.description}
        </p>

        <ul className="mt-4 space-y-2.5">
          {feature.points.map((point) => (
            <li key={point} className="flex items-start gap-2.5">
              <CheckCircle2
                size={14}
                className="mt-1 shrink-0 text-[#8A735D] dark:text-[#D5CEA3]"
                strokeWidth={2}
              />
              <span className="text-[12px] leading-5 text-[#5B4936] dark:text-[#D5CEC4]">
                {point}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="relative mt-auto" style={{ transform: "translateZ(12px)" }}>
        {feature.visual}
      </div>
    </motion.article>
  );
}

export default function CoreFeaturesSection() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section
      id="core-features"
      aria-labelledby="core-features-heading"
      className="relative overflow-hidden bg-[#F7F6F0] px-4 py-16 dark:bg-[#17120F] sm:px-6 sm:py-20 lg:px-8 lg:py-24"
    >
      {/* Soft decorative background elements */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-32 h-64 w-64 rounded-full bg-[#E5E5CB]/25 blur-[100px] dark:bg-[#3C2A21]/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-20 right-0 h-72 w-72 rounded-full bg-[#D5CEA3]/15 blur-[110px] dark:bg-[#3C2A21]/15"
      />

      <div className="relative mx-auto max-w-6xl">
        {/* Section heading */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={cardTransition}
          className="mx-auto mb-11 max-w-2xl text-center sm:mb-14"
        >
          <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#D5CEA3]/70 bg-[#E5E5CB]/40 px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#5B4936] dark:border-[#D5CEA3]/20 dark:bg-[#3C2A21] dark:text-[#E5E5CB] sm:text-[11px]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#8A735D]" />
            One Connected Platform
          </span>

          <h2
            id="core-features-heading"
            className="text-3xl font-bold leading-tight tracking-tight text-[#1A1A18] dark:text-[#F8F5ED] sm:text-4xl lg:text-[42px]"
          >
            Everything You Need to{" "}
            <span className="text-[#8A735D] dark:text-[#D5CEA3]">
              Manage Your Business.
            </span>
          </h2>

          <p className="mx-auto mt-4 max-w-xl text-[13px] leading-7 text-[#746B62] dark:text-[#BDB5AA] sm:text-sm">
            From inventory tracking to business intelligence, StockPilot 360
            brings essential business operations together in one platform.
          </p>
        </motion.div>

        {/* Feature grid */}
        <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-5">
          {features.map((feature) => (
            <FeatureCard key={feature.number} feature={feature} />
          ))}
        </div>

        {/* Closing statement */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ ...cardTransition, delay: 0.1 }}
          className="mt-10 flex flex-col items-center gap-3 text-center sm:mt-12"
        >
          <p className="text-xs font-medium leading-6 text-[#746B62] dark:text-[#BDB5AA] sm:text-sm">
            Connected operations. Organized workflows. Clearer business
            visibility.
          </p>
          <div className="h-px w-12 bg-[#D5CEA3] dark:bg-[#8A735D]" />
        </motion.div>
      </div>
    </section>
  );
}
