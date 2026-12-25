
import {
  Building2,
  Boxes,
  Workflow,
  ChartNoAxesCombined,
  Check,
  ArrowDown,
  type LucideIcon,
} from "lucide-react";

type Step = {
  number: string;
  title: string;
  description: string;
  icon: LucideIcon;
};

const steps: Step[] = [
  {
    number: "01",
    title: "Create Your Organization",
    description:
      "Set up your business workspace and configure your organization details.",
    icon: Building2,
  },
  {
    number: "02",
    title: "Add Products & Warehouses",
    description:
      "Organize your product catalog and register the warehouses where you manage inventory.",
    icon: Boxes,
  },
  {
    number: "03",
    title: "Manage Your Operations",
    description:
      "Coordinate purchasing, suppliers, inventory movements, and sales operations through one platform.",
    icon: Workflow,
  },
  {
    number: "04",
    title: "Monitor & Optimize",
    description:
      "Review analytics, reports, stock levels, and business performance to make informed decisions.",
    icon: ChartNoAxesCombined,
  },
];

function StepCard({
  step,
  isLast,
}: {
  step: Step;
  isLast: boolean;
}) {
  const Icon = step.icon;

  return (
    <div className="group relative flex flex-1 flex-col">
      {/* Timeline connector */}
      {!isLast && (
        <>
          {/* Desktop connector */}
          <div className="absolute left-[calc(50%+30px)] right-[calc(-50%+30px)] top-[30px] hidden h-px bg-[#D5CEA3] dark:bg-[#69533F] lg:block" />

          {/* Mobile connector */}
          <div className="absolute bottom-[-30px] left-[29px] top-[75px] w-px bg-[#D5CEA3] dark:bg-[#69533F] lg:hidden" />
        </>
      )}

      {/* Step icon */}
      <div className="relative z-10 mb-7 flex items-center gap-5 lg:flex-col lg:gap-0">
        <div className="relative flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-2xl border border-[#D5CEA3] bg-[#E5E5CB] text-[#3C2A21] shadow-sm transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-md dark:border-[#69533F] dark:bg-[#3C2A21] dark:text-[#E5E5CB]">
          <Icon size={25} strokeWidth={1.8} />
        </div>

        <span className="text-sm font-bold tracking-[0.2em] text-[#A39A7A] dark:text-[#AFA68E] lg:mt-5">
          STEP {step.number}
        </span>
      </div>

      {/* Step content */}
      <div className="relative z-10 mb-12 rounded-2xl border border-[#D5CEA3]/50 bg-white p-6 shadow-sm transition-all duration-300 group-hover:-translate-y-1 group-hover:border-[#8A735D]/50 group-hover:shadow-lg dark:border-white/10 dark:bg-[#211B17] dark:group-hover:border-[#D5CEA3]/40 lg:mb-0 lg:h-full">
        <h3 className="text-lg font-semibold leading-snug text-[#1A120B] dark:text-[#F8F5ED]">
          {step.title}
        </h3>

        <p className="mt-3 text-sm leading-7 text-[#746B62] dark:text-[#BDB5AA]">
          {step.description}
        </p>

        {/* Bottom indicator */}
        <div className="mt-6 flex items-center gap-2 border-t border-[#D5CEA3]/40 pt-4 dark:border-white/10">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E5E5CB] text-[#3C2A21] dark:bg-[#3C2A21] dark:text-[#D5CEA3]">
            <Check size={13} strokeWidth={2.5} />
          </div>

          <span className="text-xs font-medium text-[#8A735D] dark:text-[#D5CEA3]">
            Part of your workflow
          </span>
        </div>
      </div>
    </div>
  );
}

export default function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="overflow-hidden bg-[#FAFAF6] px-5 py-20 dark:bg-[#17120F] sm:px-8 sm:py-24 lg:px-12 lg:py-28"
    >
      <div className="mx-auto max-w-7xl">
        {/* Section heading */}
        <div className="mx-auto mb-16 max-w-3xl text-center">
          <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#D5CEA3] bg-[#E5E5CB]/40 px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#5B4936] dark:border-[#D5CEA3]/30 dark:bg-[#3C2A21] dark:text-[#E5E5CB]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#8A735D]" />
            Simple Steps, Connected Operations
          </span>

          <h2
            id="how-it-works-heading"
            className="text-3xl font-bold leading-tight tracking-tight text-[#1A120B] dark:text-[#F8F5ED] sm:text-4xl lg:text-5xl"
          >
            Get Started with{" "}
            <span className="text-[#8A735D] dark:text-[#D5CEA3]">
              StockPilot 360.
            </span>
          </h2>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-8 text-[#746B62] dark:text-[#BDB5AA] sm:text-lg">
            Bring your business operations together in a few simple steps.
          </p>
        </div>

        {/* Steps timeline */}
        <div className="relative grid grid-cols-1 gap-0 lg:grid-cols-4 lg:gap-5">
          {steps.map((step, index) => (
            <StepCard
              key={step.number}
              step={step}
              isLast={index === steps.length - 1}
            />
          ))}
        </div>

        {/* Bottom message */}
        <div className="mt-3 rounded-2xl border border-[#D5CEA3]/50 bg-[#E5E5CB]/30 px-6 py-7 text-center dark:border-white/10 dark:bg-[#211B17] sm:mt-12 sm:px-10">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#3C2A21] text-[#E5E5CB] dark:bg-[#D5CEA3] dark:text-[#1A120B]">
            <ChartNoAxesCombined size={21} />
          </div>

          <h3 className="mt-4 text-lg font-semibold text-[#1A120B] dark:text-[#F8F5ED] sm:text-xl">
            Your business operations, all in one place.
          </h3>

          <p className="mx-auto mt-2 max-w-xl text-sm leading-7 text-[#746B62] dark:text-[#BDB5AA]">
            From setting up your organization to monitoring performance,
            StockPilot 360 helps bring your essential workflows together.
          </p>
        </div>
      </div>
    </section>
  );
}
