
"use client";

import {
  ArrowRight,
  Boxes,
  ClipboardList,
  TrendingDown,
  ChartNoAxesCombined,
  CheckCircle2,
  type LucideIcon,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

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

const cardVariants = {
  hidden: {
    opacity: 0,
    y: 35,
    rotateX: 5,
  },
  visible: (index: number) => ({
    opacity: 1,
    y: 0,
    rotateX: 0,
    transition: {
      duration: 0.65,
      delay: index * 0.12,
      ease: [0.22, 1, 0.36, 1] as const,
    },
  }),
};

function ProblemCard({
  problem,
  index,
}: {
  problem: Problem;
  index: number;
}) {
  const Icon = problem.icon;
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.article
      custom={index}
      variants={cardVariants}
      initial={shouldReduceMotion ? false : "hidden"}
      whileInView="visible"
      viewport={{ once: true, amount: 0.2 }}
      whileHover={
        shouldReduceMotion
          ? undefined
          : {
              y: -7,
              rotateX: 1.5,
              rotateY: index % 2 === 0 ? 1.5 : -1.5,
              transition: {
                duration: 0.3,
                ease: "easeOut",
              },
            }
      }
      style={{ transformStyle: "preserve-3d" }}
      className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-[#D5CEA3]/50 bg-white p-6 shadow-[0_4px_20px_rgba(60,42,33,0.035)] transition-colors duration-300 hover:border-[#8A735D]/40 hover:shadow-[0_18px_40px_rgba(60,42,33,0.09)] dark:border-white/[0.09] dark:bg-[#211B17] dark:hover:border-[#D5CEA3]/30 sm:p-7"
    >
      {/* Subtle hover highlight */}
      <div className="pointer-events-none absolute -right-20 -top-20 h-44 w-44 rounded-full bg-[#E5E5CB]/50 opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-100 dark:bg-[#D5CEA3]/[0.07]" />

      {/* Card heading */}
      <div className="relative mb-7 flex items-center justify-between">
        <motion.div
          whileHover={shouldReduceMotion ? undefined : { rotate: -7, scale: 1.08 }}
          transition={{ type: "spring", stiffness: 300, damping: 15 }}
          className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#D5CEA3]/40 bg-[#E5E5CB]/50 text-[#3C2A21] transition-colors duration-300 group-hover:bg-[#D5CEA3] dark:border-[#D5CEA3]/15 dark:bg-[#3C2A21] dark:text-[#E5E5CB] dark:group-hover:bg-[#594333]"
        >
          <Icon size={22} strokeWidth={1.8} />
        </motion.div>

        <span className="font-mono text-sm font-semibold tracking-widest text-[#A39A7A] dark:text-[#AFA68E]">
          {problem.number}
        </span>
      </div>

      {/* Problem */}
      <div className="relative mb-6">
        <span className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.19em] text-[#8A735D] dark:text-[#C4A98B]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#A39A7A]" />
          The Problem
        </span>

        <h3 className="text-lg font-semibold leading-snug tracking-tight text-[#1A120B] dark:text-[#F8F5ED] sm:text-xl">
          {problem.title}
        </h3>

        <p className="mt-3 text-sm leading-7 text-[#746B62] dark:text-[#BDB5AA]">
          {problem.description}
        </p>
      </div>

      {/* Divider */}
      <div className="relative mb-5 border-t border-dashed border-[#D5CEA3]/70 dark:border-white/10" />

      {/* Solution */}
      <div className="relative mt-auto rounded-xl border border-[#D5CEA3]/25 bg-[#F7F6F0] p-4 transition-colors duration-300 group-hover:border-[#D5CEA3]/60 dark:border-white/[0.04] dark:bg-[#2C251F] dark:group-hover:border-[#D5CEA3]/20 sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <CheckCircle2
            size={17}
            className="shrink-0 text-[#71633D] dark:text-[#D5CEA3]"
          />

          <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#71633D] dark:text-[#D5CEA3]">
            The StockPilot Solution
          </span>
        </div>

        <p className="text-sm leading-7 text-[#4B4036] dark:text-[#E0D9CE]">
          {problem.solution}
        </p>
      </div>

      {/* Bottom accent */}
      <div className="absolute bottom-0 left-6 right-6 h-px origin-left scale-x-0 bg-gradient-to-r from-[#8A735D] to-transparent transition-transform duration-500 group-hover:scale-x-100 dark:from-[#D5CEA3]" />
    </motion.article>
  );
}

export default function ProblemSolutionSection() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section
      id="problem-solution"
      aria-labelledby="problem-solution-heading"
      className="relative isolate overflow-hidden bg-[#FAFAF6] px-5 py-20 dark:bg-[#17120F] sm:px-8 sm:py-24 lg:px-12 lg:py-28"
    >
      {/* Background decoration */}
      <div className="pointer-events-none absolute -left-40 top-20 -z-10 h-80 w-80 rounded-full bg-[#E5E5CB]/35 blur-[100px] dark:bg-[#D5CEA3]/[0.035]" />
      <div className="pointer-events-none absolute -right-40 bottom-10 -z-10 h-80 w-80 rounded-full bg-[#D5CEA3]/20 blur-[100px] dark:bg-[#8A735D]/[0.04]" />

      <div className="mx-auto max-w-7xl">
        {/* Section introduction */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 25 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto mb-14 max-w-3xl text-center sm:mb-16"
        >
          <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#D5CEA3] bg-[#E5E5CB]/40 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#5B4936] dark:border-[#D5CEA3]/25 dark:bg-[#3C2A21] dark:text-[#E5E5CB] sm:text-xs">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#8A735D] opacity-40" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#8A735D] dark:bg-[#D5CEA3]" />
            </span>
            A Better Way to Manage Inventory
          </span>

          <h2
            id="problem-solution-heading"
            className="text-3xl font-bold leading-[1.2] tracking-tight text-[#1A120B] dark:text-[#F8F5ED] sm:text-4xl lg:text-[2.8rem]"
          >
            Inventory Management{" "}
            <span className="text-[#8A735D] dark:text-[#D5CEA3]">
              Shouldn&apos;t Be
            </span>{" "}
            This Complicated.
          </h2>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-[#746B62] dark:text-[#BDB5AA] sm:mt-6 sm:text-base sm:leading-8">
            Managing inventory across products, warehouses, and suppliers can
            quickly become overwhelming. StockPilot 360 brings everything
            together in one centralized platform.
          </p>
        </motion.div>

        {/* Problem and solution cards */}
        <div
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:gap-6"
          style={{ perspective: "1200px" }}
        >
          {problems.map((problem, index) => (
            <ProblemCard
              key={problem.number}
              problem={problem}
              index={index}
            />
          ))}
        </div>

        {/* Bottom message */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 25 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.7, delay: 0.15 }}
          className="relative mt-12 overflow-hidden rounded-2xl border border-[#D5CEA3]/50 bg-[#E5E5CB]/30 px-6 py-7 dark:border-white/10 dark:bg-[#211B17] sm:px-9 sm:py-8"
        >
          {/* Decorative circle */}
          <div className="pointer-events-none absolute -right-12 -top-24 h-52 w-52 rounded-full border border-[#8A735D]/10 dark:border-[#D5CEA3]/10" />
          <div className="pointer-events-none absolute -right-4 -top-16 h-36 w-36 rounded-full border border-[#8A735D]/10 dark:border-[#D5CEA3]/10" />

          <div className="relative flex flex-col items-center justify-between gap-6 text-center sm:flex-row sm:text-left">
            <div>
              <h3 className="text-lg font-semibold tracking-tight text-[#1A120B] dark:text-[#F8F5ED] sm:text-xl">
                Bring your inventory operations together.
              </h3>

              <p className="mt-2 text-sm leading-6 text-[#746B62] dark:text-[#BDB5AA]">
                One platform. Connected operations. Better visibility.
              </p>
            </div>

            <motion.a
              href="#"
              whileHover={shouldReduceMotion ? undefined : { scale: 1.035, y: -2 }}
              whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
              className="group inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#3C2A21] px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors duration-300 hover:bg-[#5A4031] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A735D] focus-visible:ring-offset-2 dark:bg-[#D5CEA3] dark:text-[#1A120B] dark:hover:bg-[#E5E5CB]"
            >
              Explore StockPilot
              <ArrowRight
                size={17}
                className="transition-transform duration-300 group-hover:translate-x-1"
              />
            </motion.a>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
