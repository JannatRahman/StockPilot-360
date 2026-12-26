
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  Building2,
  ChartNoAxesCombined,
  CheckCircle2,
  Layers3,
  ShieldCheck,
  Target,
  Warehouse,
  Workflow,
} from "lucide-react";

const platformAreas = [
  {
    icon: Boxes,
    title: "Inventory Management",
    description:
      "Bring product records, stock levels and inventory movements into one organized workspace.",
  },
  {
    icon: Warehouse,
    title: "Warehouse Operations",
    description:
      "Organize warehouse locations, stock transfers and day-to-day inventory operations.",
  },
  {
    icon: Workflow,
    title: "Procurement & Sales",
    description:
      "Connect purchasing, suppliers, sales orders and fulfillment workflows.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Business Intelligence",
    description:
      "Make inventory information easier to understand through reports, analytics and operational insights.",
  },
];

const principles = [
  {
    icon: Target,
    title: "Clarity over complexity",
    description:
      "Make important business information easier to find, understand and act on.",
  },
  {
    icon: ShieldCheck,
    title: "Security by design",
    description:
      "Build around organization-aware access, permissions and responsible data handling.",
  },
  {
    icon: Layers3,
    title: "Connected operations",
    description:
      "Bring different business workflows together instead of managing them in isolation.",
  },
];

export default function AboutPage() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#FAFAF6] text-[#1A120B]">
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-[#1A120B] pb-24 pt-36 text-[#E5E5CB] sm:pb-32 sm:pt-44">
        <div className="absolute -right-32 -top-32 -z-10 h-96 w-96 rounded-full bg-[#8A735D]/20 blur-[100px]" />
        <div className="absolute -bottom-40 left-1/4 -z-10 h-96 w-96 rounded-full bg-[#D5CEA3]/10 blur-[100px]" />

        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="max-w-4xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#D5CEA3]/25 bg-white/[0.05] px-4 py-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#D5CEA3]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D5CEA3]" />
              About StockPilot 360
            </span>

            <h1 className="mt-8 text-4xl font-extrabold leading-[1.1] tracking-[-0.055em] sm:text-6xl lg:text-7xl">
              Bringing every part of your inventory into{" "}
              <span className="text-[#D5CEA3]">focus.</span>
            </h1>

            <p className="mt-7 max-w-2xl text-base leading-8 text-[#E5E5CB]/70 sm:text-lg">
              StockPilot 360 is designed to bring inventory, procurement,
              warehouse operations, sales and business insights together in
              one connected platform.
            </p>

            <div className="mt-10 flex flex-wrap gap-4">
              <Link
                href="/register"
                className="group inline-flex items-center gap-2 rounded-xl bg-[#D5CEA3] px-6 py-3.5 text-sm font-bold text-[#1A120B] transition-all hover:-translate-y-0.5 hover:bg-[#E5E5CB]"
              >
                Get Started
                <ArrowRight
                  size={16}
                  className="transition-transform group-hover:translate-x-1"
                />
              </Link>

              <Link
                href="/features/inventory"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-6 py-3.5 text-sm font-semibold text-[#E5E5CB] transition-colors hover:border-[#D5CEA3]/60 hover:bg-white/[0.06]"
              >
                Explore the Platform
              </Link>
            </div>
          </div>

          {/* Hero visual */}
          <div className="mt-20 grid gap-4 sm:grid-cols-3">
            {[
              {
                label: "Platform approach",
                value: "One workspace",
                description: "Connected business operations",
              },
              {
                label: "Built around",
                value: "Your organization",
                description: "Organization-aware workspaces",
              },
              {
                label: "Designed for",
                value: "Better visibility",
                description: "More informed decisions",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-white/10 bg-white/[0.045] p-6 backdrop-blur-xl"
              >
                <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-[#D5CEA3]/70">
                  {item.label}
                </p>
                <p className="mt-4 text-xl font-bold tracking-tight text-[#E5E5CB]">
                  {item.value}
                </p>
                <p className="mt-2 text-sm text-[#E5E5CB]/55">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Mission */}
      <section className="relative py-24 sm:py-32">
        <div className="mx-auto grid max-w-7xl gap-14 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:px-10">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#8A735D]">
              Our purpose
            </span>

            <h2 className="mt-5 text-3xl font-extrabold leading-tight tracking-[-0.045em] text-[#3C2A21] sm:text-5xl">
              Less operational confusion. More business clarity.
            </h2>

            <div className="mt-7 h-1 w-16 rounded-full bg-[#D5CEA3]" />
          </div>

          <div className="space-y-5 text-[15px] leading-8 text-[#71685E]">
            <p>
              Managing inventory involves more than knowing how many products
              are available. Businesses also need visibility into purchasing,
              warehouse movements, customer orders, fulfillment and costs.
            </p>

            <p>
              When these activities are disconnected, it becomes harder to
              maintain accurate records, coordinate teams and make informed
              decisions.
            </p>

            <p className="font-semibold text-[#3C2A21]">
              StockPilot 360 aims to simplify that complexity by connecting
              essential inventory and business workflows in one place.
            </p>
          </div>
        </div>
      </section>

      {/* Platform areas */}
      <section className="bg-[#E5E5CB]/45 py-24 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#8A735D]">
              The platform
            </span>
            <h2 className="mt-5 text-3xl font-extrabold tracking-[-0.045em] text-[#3C2A21] sm:text-5xl">
              Everything connected. Nothing overlooked.
            </h2>
            <p className="mt-5 text-sm leading-7 text-[#71685E] sm:text-base">
              A unified approach to the operational areas that keep
              product-based businesses moving.
            </p>
          </div>

          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {platformAreas.map((area, index) => {
              const Icon = area.icon;

              return (
                <article
                  key={area.title}
                  className="group rounded-2xl border border-[#D5CEA3]/60 bg-[#FAFAF6] p-7 shadow-[0_8px_30px_rgba(60,42,33,0.035)] transition-all duration-300 hover:-translate-y-1 hover:border-[#8A735D]/40 hover:shadow-[0_18px_40px_rgba(60,42,33,0.09)]"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E5E5CB] text-[#5B4936] transition-colors group-hover:bg-[#D5CEA3]">
                    <Icon size={22} strokeWidth={1.8} />
                  </div>

                  <span className="mt-8 block text-[10px] font-bold tracking-[0.18em] text-[#A39A7A]">
                    0{index + 1}
                  </span>

                  <h3 className="mt-3 text-lg font-bold tracking-tight text-[#3C2A21]">
                    {area.title}
                  </h3>

                  <p className="mt-3 text-sm leading-7 text-[#81776D]">
                    {area.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Principles */}
      <section className="py-24 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#8A735D]">
              What guides us
            </span>
            <h2 className="mt-5 text-3xl font-extrabold tracking-[-0.045em] text-[#3C2A21] sm:text-5xl">
              Built around the way businesses operate.
            </h2>
          </div>

          <div className="mt-14 grid gap-10 md:grid-cols-3">
            {principles.map((principle) => {
              const Icon = principle.icon;

              return (
                <div key={principle.title} className="flex gap-5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#3C2A21] text-[#D5CEA3]">
                    <Icon size={21} />
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-[#3C2A21]">
                      {principle.title}
                    </h3>
                    <p className="mt-3 text-sm leading-7 text-[#81776D]">
                      {principle.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Organization */}
      <section className="bg-[#3C2A21] py-20 text-[#E5E5CB] sm:py-24">
        <div className="mx-auto flex max-w-7xl flex-col gap-10 px-5 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:px-10">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#D5CEA3]">
              <Building2 size={15} />
              One platform, separate workspaces
            </div>

            <h2 className="mt-5 text-3xl font-extrabold tracking-[-0.04em] sm:text-4xl">
              Designed for organizations, not just individual users.
            </h2>

            <p className="mt-5 text-sm leading-7 text-[#E5E5CB]/65 sm:text-base">
              StockPilot 360 is designed around organization-level workspaces,
              with role-based access and permissions intended to keep each
              organization&apos;s operations separate.
            </p>
          </div>

          <Link
            href="/features/operations"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#D5CEA3] px-6 py-3.5 text-sm font-bold text-[#1A120B] transition-all hover:-translate-y-0.5 hover:bg-[#E5E5CB]"
          >
            Discover the Platform
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      {/* CTA */}
      <section className="px-5 py-24 sm:px-8 sm:py-28">
        <div className="mx-auto max-w-5xl overflow-hidden rounded-[28px] bg-[#1A120B] px-7 py-16 text-center text-[#E5E5CB] shadow-[0_25px_70px_rgba(26,18,11,0.16)] sm:px-14 sm:py-20">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D5CEA3]/25 bg-[#D5CEA3]/10 text-[#D5CEA3]">
            <Boxes size={26} />
          </div>

          <h2 className="mx-auto mt-7 max-w-2xl text-3xl font-extrabold tracking-[-0.045em] sm:text-5xl">
            Make inventory management work smarter.
          </h2>

          <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-[#E5E5CB]/65 sm:text-base">
            Explore a more connected way to manage products, operations and
            business information.
          </p>

          <Link
            href="/register"
            className="mt-9 inline-flex items-center gap-2 rounded-xl bg-[#D5CEA3] px-7 py-3.5 text-sm font-bold text-[#1A120B] transition-all hover:-translate-y-0.5 hover:bg-[#E5E5CB]"
          >
            Get Started
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </main>
  );
}
