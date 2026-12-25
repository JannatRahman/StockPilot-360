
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

type Feature = {
  number: string;
  title: string;
  description: string;
  points: string[];
  icon: LucideIcon;
  style: string;
  visual: React.ReactNode;
};

function InventoryVisual() {
  return (
    <div className="mt-7 rounded-xl border border-[#D5CEA3]/50 bg-white/80 p-4 dark:border-white/10 dark:bg-[#17120F]/70">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-semibold text-[#3C2A21] dark:text-[#E5E5CB]">
          Stock Overview
        </span>
        <span className="rounded-full bg-[#E5E5CB]/60 px-2.5 py-1 text-[10px] font-medium text-[#5B4936] dark:bg-[#3C2A21] dark:text-[#E5E5CB]">
          Overview
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "Products", value: "1,240" },
          { label: "In Stock", value: "986" },
          { label: "Low Stock", value: "24" },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-lg bg-[#F7F6F0] p-3 dark:bg-[#2C251F]"
          >
            <p className="text-[10px] text-[#8A8177] dark:text-[#BDB5AA]">
              {item.label}
            </p>
            <p className="mt-1 text-lg font-bold text-[#1A120B] dark:text-[#F8F5ED]">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#F7F6F0] p-3 dark:bg-[#2C251F]">
        <AlertTriangle size={15} className="text-[#9B7742]" />
        <span className="text-xs text-[#5B4936] dark:text-[#D5CEA3]">
          Low-stock items need attention
        </span>
      </div>
    </div>
  );
}

function WarehouseVisual() {
  const warehouses = [
    { name: "Main Warehouse", progress: "85%" },
    { name: "North Branch", progress: "64%" },
    { name: "South Branch", progress: "72%" },
  ];

  return (
    <div className="mt-7 rounded-xl border border-[#D5CEA3]/50 bg-white/80 p-4 dark:border-white/10 dark:bg-[#17120F]/70">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-semibold text-[#3C2A21] dark:text-[#E5E5CB]">
          Warehouse Locations
        </span>
        <Warehouse size={16} className="text-[#8A735D] dark:text-[#D5CEA3]" />
      </div>

      <div className="space-y-4">
        {warehouses.map((warehouse) => (
          <div key={warehouse.name}>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs text-[#5B4936] dark:text-[#D5CEC4]">
                {warehouse.name}
              </span>
              <span className="text-xs font-semibold text-[#3C2A21] dark:text-[#E5E5CB]">
                {warehouse.progress}
              </span>
            </div>

            <div className="h-2 overflow-hidden rounded-full bg-[#E5E5CB]/60 dark:bg-[#3C2A21]">
              <div
                className="h-full rounded-full bg-[#8A735D] dark:bg-[#D5CEA3]"
                style={{ width: warehouse.progress }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProcurementVisual() {
  return (
    <div className="mt-7 rounded-xl border border-[#D5CEA3]/50 bg-white/80 p-4 dark:border-white/10 dark:bg-[#17120F]/70">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-semibold text-[#3C2A21] dark:text-[#E5E5CB]">
          Purchase Orders
        </span>
        <ClipboardList size={16} className="text-[#8A735D] dark:text-[#D5CEA3]" />
      </div>

      <div className="space-y-2">
        {[
          { id: "PO-1042", status: "Received" },
          { id: "PO-1043", status: "Pending" },
          { id: "PO-1044", status: "Processing" },
        ].map((order) => (
          <div
            key={order.id}
            className="flex items-center justify-between rounded-lg bg-[#F7F6F0] px-3 py-3 dark:bg-[#2C251F]"
          >
            <span className="text-xs font-medium text-[#5B4936] dark:text-[#E0D9CE]">
              {order.id}
            </span>
            <span className="rounded-full bg-[#E5E5CB]/70 px-2 py-1 text-[10px] font-medium text-[#5B4936] dark:bg-[#3C2A21] dark:text-[#D5CEA3]">
              {order.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SalesVisual() {
  return (
    <div className="mt-7 rounded-xl border border-[#D5CEA3]/50 bg-white/80 p-4 dark:border-white/10 dark:bg-[#17120F]/70">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-semibold text-[#3C2A21] dark:text-[#E5E5CB]">
          Order Fulfillment
        </span>
        <ShoppingCart size={16} className="text-[#8A735D] dark:text-[#D5CEA3]" />
      </div>

      <div className="flex items-center justify-between gap-2">
        {[
          { label: "Placed", icon: CheckCircle2 },
          { label: "Packed", icon: Package },
          { label: "Shipped", icon: Truck },
        ].map((step, index) => {
          const Icon = step.icon;

          return (
            <div key={step.label} className="flex flex-1 flex-col items-center">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                  index === 2
                    ? "bg-[#3C2A21] text-white dark:bg-[#D5CEA3] dark:text-[#1A120B]"
                    : "bg-[#E5E5CB]/70 text-[#5B4936] dark:bg-[#3C2A21] dark:text-[#D5CEA3]"
                }`}
              >
                <Icon size={17} />
              </div>
              <span className="mt-2 text-[10px] text-[#746B62] dark:text-[#BDB5AA]">
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AnalyticsVisual() {
  const bars = [35, 55, 43, 72, 58, 88, 68, 96, 76, 100, 82, 92];

  return (
    <div className="mt-7 rounded-xl border border-[#D5CEA3]/50 bg-white/80 p-4 dark:border-white/10 dark:bg-[#17120F]/70">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-semibold text-[#3C2A21] dark:text-[#E5E5CB]">
          Business Performance
        </span>
        <TrendingUp size={17} className="text-[#8A735D] dark:text-[#D5CEA3]" />
      </div>

      <div className="flex h-28 items-end gap-2">
        {bars.map((height, index) => (
          <div
            key={index}
            className="flex-1 rounded-t-sm bg-[#D5CEA3] transition-all duration-300 hover:bg-[#8A735D] dark:bg-[#8A735D] dark:hover:bg-[#D5CEA3]"
            style={{ height: `${height}%` }}
          />
        ))}
      </div>

      <div className="mt-3 flex justify-between text-[10px] text-[#8A8177] dark:text-[#BDB5AA]">
        <span>Historical activity</span>
        <span>Illustrative chart</span>
      </div>
    </div>
  );
}

function ReportsVisual() {
  return (
    <div className="mt-7 rounded-xl border border-[#D5CEA3]/50 bg-white/80 p-4 dark:border-white/10 dark:bg-[#17120F]/70">
      <div className="space-y-3">
        {[
          { name: "Inventory Report", icon: Boxes },
          { name: "Purchase Report", icon: ClipboardList },
          { name: "Stock Movement", icon: ArrowDownUp },
        ].map((report) => {
          const Icon = report.icon;

          return (
            <div
              key={report.name}
              className="flex items-center gap-3 rounded-lg bg-[#F7F6F0] p-3 dark:bg-[#2C251F]"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E5E5CB]/70 text-[#5B4936] dark:bg-[#3C2A21] dark:text-[#D5CEA3]">
                <Icon size={17} />
              </div>

              <span className="flex-1 text-xs font-medium text-[#4B4036] dark:text-[#E0D9CE]">
                {report.name}
              </span>

              <ArrowUpRight size={15} className="text-[#8A735D] dark:text-[#D5CEA3]" />
            </div>
          );
        })}
      </div>
    </div>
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

  return (
    <article
      className={`group flex h-full flex-col overflow-hidden rounded-2xl border border-[#D5CEA3]/50 bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#8A735D]/50 hover:shadow-xl dark:border-white/10 dark:bg-[#211B17] dark:hover:border-[#D5CEA3]/40 sm:p-7 ${feature.style}`}
    >
      <div className="flex items-start justify-between">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E5E5CB]/60 text-[#3C2A21] transition-colors duration-300 group-hover:bg-[#D5CEA3] dark:bg-[#3C2A21] dark:text-[#E5E5CB] dark:group-hover:bg-[#D5CEA3] dark:group-hover:text-[#1A120B]">
          <Icon size={23} strokeWidth={1.8} />
        </div>

        <span className="text-xs font-semibold tracking-[0.15em] text-[#A39A7A] dark:text-[#AFA68E]">
          {feature.number}
        </span>
      </div>

      <h3 className="mt-6 text-xl font-semibold tracking-tight text-[#1A120B] dark:text-[#F8F5ED] sm:text-2xl">
        {feature.title}
      </h3>

      <p className="mt-3 max-w-xl text-sm leading-7 text-[#746B62] dark:text-[#BDB5AA]">
        {feature.description}
      </p>

      <ul className="mt-5 space-y-3">
        {feature.points.map((point) => (
          <li key={point} className="flex items-start gap-2.5">
            <CheckCircle2
              size={16}
              className="mt-0.5 shrink-0 text-[#8A735D] dark:text-[#D5CEA3]"
            />
            <span className="text-sm leading-6 text-[#5B4936] dark:text-[#D5CEC4]">
              {point}
            </span>
          </li>
        ))}
      </ul>

      {feature.visual}
    </article>
  );
}

export default function CoreFeaturesSection() {
  return (
    <section
      id="core-features"
      aria-labelledby="core-features-heading"
      className="bg-[#F7F6F0] px-5 py-20 dark:bg-[#17120F] sm:px-8 sm:py-24 lg:px-12 lg:py-28"
    >
      <div className="mx-auto max-w-7xl">
        {/* Section heading */}
        <div className="mx-auto mb-14 max-w-3xl text-center sm:mb-16">
          <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#D5CEA3] bg-[#E5E5CB]/40 px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#5B4936] dark:border-[#D5CEA3]/30 dark:bg-[#3C2A21] dark:text-[#E5E5CB]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#8A735D]" />
            One Connected Platform
          </span>

          <h2
            id="core-features-heading"
            className="text-3xl font-bold leading-tight tracking-tight text-[#1A120B] dark:text-[#F8F5ED] sm:text-4xl lg:text-5xl"
          >
            Everything You Need to{" "}
            <span className="text-[#8A735D] dark:text-[#D5CEA3]">
              Manage Your Business.
            </span>
          </h2>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-8 text-[#746B62] dark:text-[#BDB5AA] sm:text-lg">
            From inventory tracking to business intelligence, StockPilot 360
            brings essential business operations together in one platform.
          </p>
        </div>

        {/* Bento grid */}
        <div className="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {features.map((feature) => (
            <FeatureCard key={feature.number} feature={feature} />
          ))}
        </div>

        {/* Closing statement */}
        <div className="mt-12 flex flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm font-medium text-[#746B62] dark:text-[#BDB5AA]">
            Connected operations. Organized workflows. Clearer business
            visibility.
          </p>
          <div className="h-px w-16 bg-[#D5CEA3] dark:bg-[#8A735D]" />
        </div>
      </div>
    </section>
  );
}
