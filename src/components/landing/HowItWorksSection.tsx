
"use client";

import {
  Building2,
  Boxes,
  Workflow,
  ChartNoAxesCombined,
  Check,
  ArrowRight,
  type LucideIcon,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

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

const transition = {
  duration: 0.55,
  ease: [0.22, 1, 0.36, 1] as const,
};

function StepCard({
  step,
  index,
}: {
  step: Step;
  index: number;
}) {
  const Icon = step.icon;
  const reducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{
        ...transition,
        delay: reducedMotion ? 0 : index * 0.13,
      }}
      className="group relative flex flex-col"
    >
      {/* Timeline connector */}
      {index !== steps.length - 1 && (
        <>
          {/* Desktop connector */}
          <div className="absolute left-[calc(50%+31px)] right-[calc(-50%+31px)] top-[31px] hidden h-px bg-[#D5CEA3] lg:block dark:bg-[#69533F]" />

          {/* Mobile connector */}
          <div className="absolute bottom-[-30px] left-[29px] top-[76px] w-px bg-[#D5CEA3] lg:hidden dark:bg-[#69533F]" />
        </>
      )}

      {/* Step marker */}
      <div className="relative z-10 mb-6 flex items-center gap-5 lg:mb-7 lg:flex-col lg:gap-0">
        <motion.div
          whileHover={
            reducedMotion
              ? undefined
              : {
                  y: -5,
                  rotateY: 8,
                  rotateX: -5,
                  scale: 1.04,
                }
          }
          transition={{ duration: 0.3 }}
          style={{ transformStyle: "preserve-3d" }}
          className="relative flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-2xl border border-[#D5CEA3] bg-gradient-to-br from-[#F0F0DD] to-[#E5E5CB] text-[#3C2A21] shadow-[0_7px_18px_rgba(60,42,33,0.08)] transition-shadow duration-300 group-hover:shadow-[0_12px_25px_rgba(60,42,33,0.16)] dark:border-[#69533F] dark:from-[#49362A] dark:to-[#3C2A21] dark:text-[#E5E5CB]"
        >
          <Icon size={25} strokeWidth={1.7} />

          <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#FAFAF6] bg-[#3C2A21] text-[8px] font-bold text-white dark:border-[#17120F] dark:bg-[#D5CEA3] dark:text-[#1A120B]">
            {index + 1}
          </span>
        </motion.div>

        <div className="lg:mt-5 lg:text-center">
          <span className="text-[10px] font-bold tracking-[0.2em] text-[#A39A7A] dark:text-[#AFA68E]">
            STEP {step.number}
          </span>
          <div className="mt-1 h-px w-8 bg-[#D5CEA3] lg:mx-auto dark:bg-[#69533F]" />
        </div>
      </div>

      {/* Step content */}
      <motion.div
        whileHover={
          reducedMotion
            ? undefined
            : {
                y: -5,
                transition: { duration: 0.25 },
              }
        }
        className="relative z-10 mb-12 flex flex-1 flex-col overflow-hidden rounded-2xl border border-[#D5CEA3]/50 bg-white p-5 shadow-[0_3px_15px_rgba(60,42,33,0.035)] transition-all duration-300 group-hover:border-[#8A735D]/50 group-hover:shadow-[0_15px_35px_rgba(60,42,33,0.09)] dark:border-white/10 dark:bg-[#211B17] dark:group-hover:border-[#D5CEA3]/40 lg:mb-0 lg:p-6"
      >
        {/* Decorative background detail */}
        <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-[#E5E5CB]/30 blur-2xl transition-all duration-500 group-hover:bg-[#D5CEA3]/30 dark:bg-[#3C2A21]/30" />

        <div className="relative">
          <h3 className="text-base font-semibold leading-snug text-[#1A120B] dark:text-[#F8F5ED] sm:text-[17px]">
            {step.title}
          </h3>

          <p className="mt-3 text-[13px] leading-7 text-[#746B62] dark:text-[#BDB5AA]">
            {step.description}
          </p>
        </div>

        <div className="mt-auto flex items-center gap-2 border-t border-[#D5CEA3]/40 pt-4 dark:border-white/10">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E5E5CB] text-[#3C2A21] dark:bg-[#3C2A21] dark:text-[#D5CEA3]">
            <Check size={12} strokeWidth={2.5} />
          </div>

          <span className="text-[10px] font-medium text-[#8A735D] dark:text-[#D5CEA3]">
            Part of your workflow
          </span>

          <ArrowRight
            size={13}
            className="ml-auto text-[#A39A7A] transition-transform duration-300 group-hover:translate-x-1 dark:text-[#8A735D]"
          />
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function HowItWorksSection() {
  const reducedMotion = useReducedMotion();

  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="relative overflow-hidden bg-[#FAFAF6] px-5 py-20 dark:bg-[#17120F] sm:px-8 sm:py-24 lg:px-12 lg:py-28"
    >
      {/* Ambient background */}
      <div className="pointer-events-none absolute -left-40 top-20 h-80 w-80 rounded-full bg-[#D5CEA3]/15 blur-[110px]" />
      <div className="pointer-events-none absolute -right-40 bottom-10 h-80 w-80 rounded-full bg-[#8A735D]/10 blur-[110px]" />

      <div className="relative mx-auto max-w-7xl">
        {/* Section heading */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={transition}
          className="mx-auto mb-14 max-w-3xl text-center sm:mb-16"
        >
          <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#D5CEA3] bg-[#E5E5CB]/40 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#5B4936] dark:border-[#D5CEA3]/30 dark:bg-[#3C2A21] dark:text-[#E5E5CB]">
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

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-[#746B62] dark:text-[#BDB5AA] sm:text-base sm:leading-8">
            Bring your business operations together in a few simple steps.
          </p>
        </motion.div>

        {/* Steps timeline */}
        <div className="relative grid grid-cols-1 gap-0 lg:grid-cols-4 lg:gap-5">
          {steps.map((step, index) => (
            <StepCard key={step.number} step={step} index={index} />
          ))}
        </div>

        {/* Bottom message */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 25 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ ...transition, delay: 0.15 }}
          className="relative mt-3 overflow-hidden rounded-2xl border border-[#D5CEA3]/50 bg-gradient-to-br from-[#F0F0DF] via-[#E5E5CB]/40 to-[#F7F5E9] px-6 py-8 text-center shadow-[0_8px_30px_rgba(60,42,33,0.035)] dark:border-white/10 dark:from-[#29221D] dark:via-[#211B17] dark:to-[#1D1713] sm:mt-12 sm:px-10 sm:py-10"
        >
          <div className="pointer-events-none absolute -right-12 -top-20 h-48 w-48 rounded-full border border-[#D5CEA3]/30 dark:border-white/5" />
          <div className="pointer-events-none absolute -bottom-24 -left-12 h-48 w-48 rounded-full border border-[#D5CEA3]/30 dark:border-white/5" />

          <div className="relative mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#3C2A21] text-[#E5E5CB] shadow-lg shadow-[#3C2A21]/15 dark:bg-[#D5CEA3] dark:text-[#1A120B]">
            <ChartNoAxesCombined size={22} strokeWidth={1.8} />
          </div>

          <h3 className="relative mt-5 text-lg font-semibold text-[#1A120B] dark:text-[#F8F5ED] sm:text-xl">
            Your business operations, all in one place.
          </h3>

          <p className="relative mx-auto mt-2 max-w-xl text-xs leading-7 text-[#746B62] dark:text-[#BDB5AA] sm:text-sm">
            From setting up your organization to monitoring performance,
            StockPilot 360 helps bring your essential workflows together.
          </p>

          {/* Progress indicator */}
          <div className="relative mx-auto mt-6 flex max-w-[220px] items-center gap-1.5">
            {steps.map((step, index) => (
              <motion.div
                key={step.number}
                initial={reducedMotion ? false : { scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={{ once: true }}
                transition={{
                  duration: 0.4,
                  delay: reducedMotion ? 0 : 0.3 + index * 0.12,
                }}
                className="h-1 flex-1 origin-left rounded-full bg-[#3C2A21] dark:bg-[#D5CEA3]"
              />
            ))}
          </div>
          <p className="relative mt-2 text-[9px] font-medium uppercase tracking-[0.16em] text-[#8A735D] dark:text-[#D5CEA3]">
            Four steps · One connected platform
          </p>
        </motion.div>
      </div>
    </section>
  );
}
