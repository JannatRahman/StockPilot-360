import Link from "next/link";
import Navbar from "@/components/marketing/navbar";
import Footer from "@/components/marketing/footer";
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Warehouse,
  ShoppingCart,
  BarChart3,
  CheckCircle2,
} from "lucide-react";

const features = [
  {
    number: "01",
    title: "Inventory Management",
    description:
      "Organize your product catalog, monitor stock levels and understand inventory movements with greater clarity.",
    icon: Boxes,
    href: "/features/inventory",
    highlights: ["Product catalog", "Stock tracking", "Low-stock alerts"],
  },
  {
    number: "02",
    title: "Warehouse Management",
    description:
      "Manage multiple storage locations, coordinate stock transfers and maintain visibility across warehouses.",
    icon: Warehouse,
    href: "/features/warehouses",
    highlights: ["Multiple warehouses", "Stock transfers", "Receiving & dispatch"],
  },
  {
    number: "03",
    title: "Sales & Procurement",
    description:
      "Connect supplier management, purchasing, customer orders and fulfillment in one organized workflow.",
    icon: ShoppingCart,
    href: "/features/operations",
    highlights: ["Supplier management", "Purchase orders", "Sales orders"],
  },
  {
    number: "04",
    title: "Analytics & Reports",
    description:
      "Explore business performance, review inventory insights and use organized reports to support decisions.",
    icon: BarChart3,
    href: "/features/analytics",
    highlights: ["Business insights", "Inventory reports", "Performance tracking"],
  },
];

export default function FeaturesPage() {
  return (
    <>
      <Navbar />

      <main className="overflow-hidden bg-[#FAFAF6] text-[#1A120B] dark:bg-[#1A1A18] dark:text-[#F8F5ED]">
        {/* Hero */}
        <section className="relative px-5 pb-20 pt-40 sm:px-8 sm:pb-24 lg:px-10">
          <div className="pointer-events-none absolute right-0 top-10 -z-0 h-96 w-96 rounded-full bg-[#D5CEA3]/25 blur-3xl dark:bg-[#594333]/20" />

          <div className="relative z-10 mx-auto max-w-4xl text-center">
            <span className="inline-flex items-center rounded-full border border-[#D5CEA3]/70 bg-[#E5E5CB]/45 px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] text-[#725A43] dark:border-[#594333] dark:bg-[#3C2A21]/60 dark:text-[#D5CEA3]">
              Explore StockPilot 360
            </span>

            <h1 className="mt-7 text-4xl font-extrabold leading-[1.12] tracking-[-0.055em] sm:text-5xl lg:text-6xl">
              One platform.
              <span className="block text-[#8A735D] dark:text-[#D5CEA3]">
                Connected operations.
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base leading-8 text-[#81776D] sm:text-lg dark:text-[#BDB5AA]">
              From managing products and warehouses to handling orders and
              understanding business performance, StockPilot 360 brings
              essential operations together.
            </p>

            <Link
              href="/register"
              className="mt-9 inline-flex items-center gap-2 rounded-xl bg-[#3C2A21] px-6 py-3.5 text-sm font-semibold text-white transition-all hover:-translate-y-1 hover:bg-[#594333] dark:bg-[#D5CEA3] dark:text-[#1A1A18] dark:hover:bg-[#E5E5CB]"
            >
              Get Started
              <ArrowUpRight size={17} />
            </Link>
          </div>
        </section>

        {/* Feature cards */}
        <section className="px-5 pb-24 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-7xl">
            <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#8A735D] dark:text-[#D5CEA3]">
                  Platform capabilities
                </p>
                <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
                  Explore what you can do.
                </h2>
              </div>

              <p className="max-w-md text-sm leading-7 text-[#81776D] dark:text-[#BDB5AA]">
                Explore each area to learn how it supports your day-to-day
                business operations.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {features.map((feature) => {
                const Icon = feature.icon;

                return (
                  <article
                    key={feature.number}
                    className="group rounded-[22px] border border-[#E8E2D7] bg-white p-7 transition-all duration-300 hover:-translate-y-1 hover:border-[#D5CEA3] hover:shadow-[0_20px_55px_rgba(60,42,33,0.07)] sm:p-9 dark:border-white/[0.08] dark:bg-[#211E1A] dark:hover:border-[#594333]"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E5E5CB] text-[#5B4936] dark:bg-[#3C2A21] dark:text-[#E5E5CB]">
                        <Icon size={23} strokeWidth={1.8} />
                      </div>

                      <span className="text-sm font-bold tracking-widest text-[#A3926B]">
                        {feature.number}
                      </span>
                    </div>

                    <h3 className="mt-7 text-xl font-bold tracking-tight">
                      {feature.title}
                    </h3>

                    <p className="mt-3 max-w-lg text-sm leading-7 text-[#81776D] dark:text-[#BDB5AA]">
                      {feature.description}
                    </p>

                    <div className="mt-6 flex flex-wrap gap-2">
                      {feature.highlights.map((highlight) => (
                        <span
                          key={highlight}
                          className="rounded-full border border-[#E8E2D7] bg-[#FAFAF6] px-3 py-1.5 text-[11px] font-medium text-[#746B62] dark:border-white/10 dark:bg-[#1A1A18] dark:text-[#C7BFB4]"
                        >
                          {highlight}
                        </span>
                      ))}
                    </div>

                    <Link
                      href={feature.href}
                      className="mt-8 inline-flex items-center gap-2 text-sm font-bold text-[#6F563F] transition-colors group-hover:text-[#A17D52] dark:text-[#D5CEA3] dark:group-hover:text-white"
                    >
                      Explore feature
                      <ArrowRight
                        size={16}
                        className="transition-transform group-hover:translate-x-1"
                      />
                    </Link>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="px-5 pb-24 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-7xl rounded-[26px] bg-[#3C2A21] px-7 py-14 text-center text-white sm:px-12 sm:py-16 dark:bg-[#302A24]">
            <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#D5CEA3]">
              Get started with StockPilot 360
            </p>

            <h2 className="mx-auto mt-5 max-w-2xl text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              Bring your business operations into better focus.
            </h2>

            <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-white/70">
              Explore a more organized way to manage inventory, warehouses,
              purchasing and sales.
            </p>

            <Link
              href="/register"
              className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#E5E5CB] px-6 py-3.5 text-sm font-bold text-[#3C2A21] transition-all hover:-translate-y-1 hover:bg-white"
            >
              Create Your Account
              <ArrowUpRight size={17} />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}