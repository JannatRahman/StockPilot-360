"use client";

import Link from "next/link";
import { motion } from "motion/react";
import Navbar from "@/components/marketing/navbar";
import Footer from "@/components/marketing/footer";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";

type FeatureStat = {
  label: string;
  value: string;
  change: string;
};

type Capability = {
  icon: LucideIcon;
  title: string;
  description: string;
};

type WorkflowStep = {
  number: string;
  title: string;
  description: string;
};

type FeaturePageLayoutProps = {
  eyebrow: string;
  title: string;
  description: string;
  icon: LucideIcon;
  stats: FeatureStat[];
  previewTitle: string;
  previewSubtitle: string;
  previewRows: { name: string; detail: string; status: string }[];
  capabilities: Capability[];
  workflow: WorkflowStep[];
  benefits: string[];
};

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0 },
};

export default function FeaturePageLayout({
  eyebrow,
  title,
  description,
  icon: FeatureIcon,
  stats,
  previewTitle,
  previewSubtitle,
  previewRows,
  capabilities,
  workflow,
  benefits,
}: FeaturePageLayoutProps) {
  return (
      <>
    <Navbar />
    <main className="overflow-hidden bg-[#FAFAF6] text-[#1A120B] dark:bg-[#1A1A18] dark:text-[#F8F5ED]">
      {/* Hero */}
      <section className="relative px-5 pb-20 pt-36 sm:px-8 sm:pb-24 sm:pt-40 lg:px-10 lg:pb-28">
        <div className="pointer-events-none absolute inset-0 -z-0 overflow-hidden">
          <div className="absolute -right-32 top-10 h-96 w-96 rounded-full bg-[#D5CEA3]/25 blur-3xl dark:bg-[#594333]/20" />
          <div className="absolute -left-32 bottom-0 h-72 w-72 rounded-full bg-[#E5E5CB]/60 blur-3xl dark:bg-[#3C2A21]/30" />
        </div>

        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
          <motion.div
            initial="hidden"
            animate="visible"
            variants={fadeUp}
            transition={{ duration: 0.65 }}
          >
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#D5CEA3]/70 bg-[#E5E5CB]/45 px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] text-[#725A43] dark:border-[#594333] dark:bg-[#3C2A21]/60 dark:text-[#D5CEA3]">
              <FeatureIcon size={15} />
              {eyebrow}
            </div>

            <h1 className="max-w-2xl text-4xl font-extrabold leading-[1.12] tracking-[-0.055em] sm:text-5xl lg:text-[62px]">
              {title}
            </h1>

            <p className="mt-7 max-w-xl text-base leading-8 text-[#746B62] sm:text-lg dark:text-[#BDB5AA]">
              {description}
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Link
                href="/register"
                className="group inline-flex items-center gap-2 rounded-xl bg-[#3C2A21] px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-[#3C2A21]/10 transition-all hover:-translate-y-1 hover:bg-[#594333] dark:bg-[#D5CEA3] dark:text-[#1A1A18] dark:hover:bg-[#E5E5CB]"
              >
                Get Started
                <ArrowUpRight
                  size={17}
                  className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                />
              </Link>

              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 rounded-xl border border-[#D5CEA3]/80 px-6 py-3.5 text-sm font-semibold text-[#5B4936] transition-colors hover:bg-[#E5E5CB]/50 dark:border-white/15 dark:text-[#E5E5CB] dark:hover:bg-white/[0.05]"
              >
                Explore Pricing
                <ArrowRight size={16} />
              </Link>
            </div>

            <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-xs font-medium text-[#81776D] dark:text-[#AFA79C]">
              <span className="flex items-center gap-2">
                <CheckCircle2 size={15} className="text-[#8A735D]" />
                Connected business operations
              </span>
              <span className="flex items-center gap-2">
                <CheckCircle2 size={15} className="text-[#8A735D]" />
                Clear operational visibility
              </span>
            </div>
          </motion.div>

          {/* Dashboard preview */}
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.75, delay: 0.15 }}
            className="relative"
          >
            <div className="absolute -inset-4 rounded-[32px] bg-[#D5CEA3]/25 blur-2xl dark:bg-[#594333]/20" />

            <div className="relative overflow-hidden rounded-[24px] border border-[#D5CEA3]/60 bg-white shadow-[0_28px_80px_rgba(60,42,33,0.12)] dark:border-white/10 dark:bg-[#24211D]">
              <div className="flex items-center justify-between border-b border-[#EAE6DC] px-5 py-4 dark:border-white/10">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E5E5CB] text-[#3C2A21] dark:bg-[#3C2A21] dark:text-[#E5E5CB]">
                    <FeatureIcon size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#3C2A21] dark:text-[#F8F5ED]">
                      {previewTitle}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[#92887D]">
                      {previewSubtitle}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-[#E8F0E7] px-2.5 py-1 text-[9px] font-bold text-[#52704E] dark:bg-[#30402E] dark:text-[#C3D9BD]">
                  SAMPLE DATA
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
                {stats.map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-[#EEEAE1] bg-[#FAFAF6] p-3 dark:border-white/[0.07] dark:bg-[#1D1B18]"
                  >
                    <p className="text-[10px] font-medium text-[#92887D]">
                      {stat.label}
                    </p>
                    <p className="mt-2 text-xl font-extrabold tracking-tight text-[#3C2A21] dark:text-[#F8F5ED]">
                      {stat.value}
                    </p>
                    <p className="mt-1 text-[9px] font-semibold text-[#75866A]">
                      {stat.change}
                    </p>
                  </div>
                ))}
              </div>

              <div className="px-5 pb-5">
                <div className="overflow-hidden rounded-xl border border-[#EEEAE1] dark:border-white/[0.08]">
                  <div className="flex items-center justify-between bg-[#F6F4ED] px-4 py-3 dark:bg-[#302A24]">
                    <p className="text-xs font-bold text-[#3C2A21] dark:text-[#F8F5ED]">
                      Recent activity
                    </p>
                    <span className="text-[10px] text-[#92887D]">
                      View all
                    </span>
                  </div>

                  {previewRows.map((item, index) => (
                    <div
                      key={`${item.name}-${index}`}
                      className="flex items-center justify-between gap-3 border-t border-[#EEEAE1] px-4 py-3 first:border-t-0 dark:border-white/[0.07]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#514437] dark:text-[#E5E0D7]">
                          {item.name}
                        </p>
                        <p className="mt-1 truncate text-[10px] text-[#92887D]">
                          {item.detail}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#E5E5CB]/60 px-2.5 py-1 text-[9px] font-semibold text-[#66583E] dark:bg-[#594333]/60 dark:text-[#E5E5CB]">
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>

                <p className="mt-3 text-center text-[10px] text-[#A39A8F]">
                  Illustrative interface · Not live business records
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Capabilities */}
      <section className="border-y border-[#E7E1D5] bg-white/65 px-5 py-20 sm:px-8 lg:px-10 dark:border-white/[0.07] dark:bg-[#211E1A]">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#8A735D] dark:text-[#D5CEA3]">
              What you can do
            </p>
            <h2 className="mt-4 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              Everything you need to work smarter.
            </h2>
            <p className="mt-4 leading-7 text-[#81776D] dark:text-[#BDB5AA]">
              Practical tools designed to simplify daily work, improve
              visibility and keep your business operations connected.
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {capabilities.map((item, index) => {
              const Icon = item.icon;

              return (
                <motion.div
                  key={item.title}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.2 }}
                  variants={fadeUp}
                  transition={{ duration: 0.45, delay: index * 0.07 }}
                  className="rounded-2xl border border-[#E8E2D7] bg-[#FAFAF6] p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[#D5CEA3] hover:shadow-xl hover:shadow-[#3C2A21]/[0.05] dark:border-white/[0.08] dark:bg-[#1A1A18] dark:hover:border-[#594333]"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E5E5CB] text-[#5B4936] dark:bg-[#3C2A21] dark:text-[#E5E5CB]">
                    <Icon size={21} strokeWidth={1.8} />
                  </div>
                  <h3 className="mt-5 text-base font-bold">{item.title}</h3>
                  <p className="mt-2 text-sm leading-7 text-[#81776D] dark:text-[#BDB5AA]">
                    {item.description}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Workflow */}
      <section className="px-5 py-20 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#8A735D] dark:text-[#D5CEA3]">
              How it works
            </p>
            <h2 className="mt-4 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              A clearer workflow, from start to finish.
            </h2>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {workflow.map((step, index) => (
              <motion.div
                key={step.number}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.2 }}
                variants={fadeUp}
                transition={{ duration: 0.45, delay: index * 0.1 }}
                className="relative rounded-2xl border border-[#E8E2D7] bg-white p-7 dark:border-white/[0.08] dark:bg-[#211E1A]"
              >
                <span className="text-sm font-extrabold tracking-widest text-[#A3926B]">
                  {step.number}
                </span>
                <h3 className="mt-5 text-lg font-bold">{step.title}</h3>
                <p className="mt-3 text-sm leading-7 text-[#81776D] dark:text-[#BDB5AA]">
                  {step.description}
                </p>
                {index !== workflow.length - 1 && (
                  <ChevronRight
                    size={20}
                    className="absolute -right-3 top-1/2 z-10 hidden -translate-y-1/2 text-[#A3926B] md:block"
                  />
                )}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits and CTA */}
      <section className="px-5 pb-20 sm:px-8 lg:px-10">
        <div className="mx-auto grid max-w-7xl gap-12 rounded-[28px] bg-[#E5E5CB]/55 p-7 sm:p-10 lg:grid-cols-2 lg:items-center lg:p-14 dark:bg-[#302A24]">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#8A735D] dark:text-[#D5CEA3]">
              Built for better decisions
            </p>
            <h2 className="mt-4 text-3xl font-extrabold leading-tight tracking-[-0.045em] sm:text-4xl">
              Bring more clarity to your everyday operations.
            </h2>
            <p className="mt-5 max-w-lg text-sm leading-7 text-[#746B62] dark:text-[#BDB5AA]">
              Spend less time managing disconnected information and more time
              focusing on the work that moves your business forward.
            </p>
            <Link
              href="/register"
              className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#3C2A21] px-6 py-3.5 text-sm font-semibold text-white transition-all hover:-translate-y-1 hover:bg-[#594333] dark:bg-[#D5CEA3] dark:text-[#1A1A18] dark:hover:bg-[#E5E5CB]"
            >
              Get Started
              <ArrowUpRight size={17} />
            </Link>
          </div>

          <div className="space-y-4">
            {benefits.map((benefit) => (
              <div
                key={benefit}
                className="flex items-start gap-3 rounded-xl border border-[#D5CEA3]/50 bg-white/70 p-4 dark:border-white/10 dark:bg-white/[0.04]"
              >
                <CheckCircle2
                  size={19}
                  className="mt-0.5 shrink-0 text-[#8A735D] dark:text-[#D5CEA3]"
                />
                <p className="text-sm font-medium leading-6 text-[#514437] dark:text-[#E5E0D7]">
                  {benefit}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
    </>
  );
}