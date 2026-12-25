
import {
  ArrowRight,
  Boxes,
  ClipboardList,
  TrendingDown,
  ChartNoAxesCombined,
  CheckCircle2,
  type LucideIcon,
} from "lucide-react";

type Problem = {
  number: string;
  title: string;
  description: string;
  solution: string;
  icon: LucideIcon;
};

const problems: Problem[] = [
  {
    number: "01",
    title: "Stock Mismanagement",
    description:
      "Businesses struggle to maintain accurate stock records across multiple locations.",
    solution:
      "Centralized inventory tracking helps teams monitor stock levels and movements.",
    icon: Boxes,
  },
  {
    number: "02",
    title: "Manual Tracking",
    description:
      "Spreadsheets and disconnected systems make inventory operations slow and error-prone.",
    solution:
      "Manage inventory operations through one organized platform.",
    icon: ClipboardList,
  },
  {
    number: "03",
    title: "Overstocking & Stock Shortages",
    description:
      "Poor visibility leads to excess inventory or unexpected stockouts.",
    solution:
      "Monitor stock levels and identify products that need attention.",
    icon: TrendingDown,
  },
  {
    number: "04",
    title: "Lack of Business Visibility",
    description:
      "Business owners struggle to understand inventory performance and operational activity.",
    solution:
      "Use analytics and reports to make more informed decisions.",
    icon: ChartNoAxesCombined,
  },
];

function ProblemCard({ problem }: { problem: Problem }) {
  const Icon = problem.icon;

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-[#D5CEA3]/50 bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#3C2A21]/30 hover:shadow-lg dark:border-white/10 dark:bg-[#211B17] dark:hover:border-[#D5CEA3]/40 sm:p-7">
      {/* Card heading */}
      <div className="mb-6 flex items-start justify-between gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#E5E5CB]/60 text-[#3C2A21] transition-colors duration-300 group-hover:bg-[#D5CEA3] dark:bg-[#3C2A21] dark:text-[#E5E5CB]">
          <Icon size={23} strokeWidth={1.8} />
        </div>

        <span className="text-sm font-semibold tracking-widest text-[#A39A7A] dark:text-[#AFA68E]">
          {problem.number}
        </span>
      </div>

      {/* Problem */}
      <div className="mb-6">
        <span className="mb-2 block text-xs font-semibold uppercase tracking-[0.16em] text-[#8A735D] dark:text-[#C4A98B]">
          The Problem
        </span>

        <h3 className="text-xl font-semibold tracking-tight text-[#1A120B] dark:text-[#F8F5ED]">
          {problem.title}
        </h3>

        <p className="mt-3 text-sm leading-7 text-[#746B62] dark:text-[#BDB5AA]">
          {problem.description}
        </p>
      </div>

      {/* Divider */}
      <div className="mb-5 border-t border-dashed border-[#D5CEA3]/70 dark:border-white/10" />

      {/* Solution */}
      <div className="mt-auto rounded-xl bg-[#F7F6F0] p-4 dark:bg-[#2C251F]">
        <div className="mb-2 flex items-center gap-2">
          <CheckCircle2
            size={17}
            className="shrink-0 text-[#71633D] dark:text-[#D5CEA3]"
          />

          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#71633D] dark:text-[#D5CEA3]">
            The StockPilot Solution
          </span>
        </div>

        <p className="text-sm leading-7 text-[#4B4036] dark:text-[#E0D9CE]">
          {problem.solution}
        </p>
      </div>
    </article>
  );
}

export default function ProblemSolutionSection() {
  return (
    <section
      id="problem-solution"
      aria-labelledby="problem-solution-heading"
      className="relative overflow-hidden bg-[#FAFAF6] px-5 py-20 dark:bg-[#17120F] sm:px-8 sm:py-24 lg:px-12 lg:py-28"
    >
      <div className="mx-auto max-w-7xl">
        {/* Section introduction */}
        <div className="mx-auto mb-14 max-w-3xl text-center sm:mb-16">
          <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#D5CEA3] bg-[#E5E5CB]/40 px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#5B4936] dark:border-[#D5CEA3]/30 dark:bg-[#3C2A21] dark:text-[#E5E5CB]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#8A735D]" />
            A Better Way to Manage Inventory
          </span>

          <h2
            id="problem-solution-heading"
            className="text-3xl font-bold leading-tight tracking-tight text-[#1A120B] dark:text-[#F8F5ED] sm:text-4xl lg:text-5xl"
          >
            Inventory Management{" "}
            <span className="text-[#8A735D] dark:text-[#D5CEA3]">
              Shouldn't Be
            </span>{" "}
            This Complicated.
          </h2>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-8 text-[#746B62] dark:text-[#BDB5AA] sm:text-lg">
            Managing inventory across products, warehouses, and suppliers can
            quickly become overwhelming. StockPilot 360 brings everything
            together in one centralized platform.
          </p>
        </div>

        {/* Problem and solution cards */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:gap-6">
          {problems.map((problem) => (
            <ProblemCard key={problem.number} problem={problem} />
          ))}
        </div>

        {/* Bottom message */}
        <div className="mt-12 flex flex-col items-center justify-between gap-5 rounded-2xl border border-[#D5CEA3]/50 bg-[#E5E5CB]/30 px-6 py-7 text-center dark:border-white/10 dark:bg-[#211B17] sm:flex-row sm:px-9 sm:text-left">
          <div>
            <h3 className="text-lg font-semibold text-[#1A120B] dark:text-[#F8F5ED] sm:text-xl">
              Bring your inventory operations together.
            </h3>

            <p className="mt-2 text-sm leading-6 text-[#746B62] dark:text-[#BDB5AA]">
              One platform. Connected operations. Better visibility.
            </p>
          </div>

          <a
            href="#"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#3C2A21] px-6 py-3 text-sm font-semibold text-white transition-all duration-300 hover:bg-[#5A4031] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A735D] focus-visible:ring-offset-2 dark:bg-[#D5CEA3] dark:text-[#1A120B] dark:hover:bg-[#E5E5CB]"
          >
            Explore StockPilot
            <ArrowRight size={17} />
          </a>
        </div>
      </div>
    </section>
  );
}
