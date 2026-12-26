
"use client";

import Link from "next/link";
import {
  Boxes,
  ArrowUpRight,
  Mail,
  MapPin,
  MoveUpRight,
} from "lucide-react";
import { LogoGithub, LogoLinkedin } from "@gravity-ui/icons";
import { motion, useReducedMotion } from "motion/react";

const footerLinks = {
  Product: [
    { name: "Features", href: "/features" },
    { name: "Inventory Management", href: "/features/inventory" },
    { name: "Warehouse Management", href: "/features/warehouses" },
    { name: "Analytics & Reports", href: "/features/analytics" },
    { name: "Pricing", href: "/pricing" },
  ],
  Company: [
    { name: "About Us", href: "/about" },
    { name: "Contact", href: "/contact" },
    { name: "Careers", href: "/careers" },
  ],
  Resources: [
    { name: "Documentation", href: "/docs" },
    { name: "Help Center", href: "/help" },
    { name: "FAQ", href: "/faq" },
  ],
  Legal: [
    { name: "Privacy Policy", href: "/privacy-policy" },
    { name: "Terms of Service", href: "/terms" },
    { name: "Cookie Policy", href: "/cookie-policy" },
  ],
};

const socialLinks = [
  {
    name: "LinkedIn",
    href: "https://linkedin.com",
    icon: LogoLinkedin,
  },
  {
    name: "GitHub",
    href: "https://github.com",
    icon: LogoGithub,
  },
];

const reveal = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.6,
      ease: [0.22, 1, 0.36, 1] as const,
    },
  },
};

export default function Footer() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <footer className="relative isolate overflow-hidden bg-[#1A1A18] text-[#F8F5ED]">
      {/* Background decoration */}
      <div className="pointer-events-none absolute -left-40 top-0 -z-10 h-96 w-96 rounded-full bg-[#8A735D]/10 blur-[120px]" />
      <div className="pointer-events-none absolute -right-40 bottom-0 -z-10 h-96 w-96 rounded-full bg-[#D5CEA3]/[0.06] blur-[120px]" />

      <div className="mx-auto max-w-7xl px-5 pb-8 pt-16 sm:px-8 sm:pt-20 lg:px-12">
        {/* Main Footer */}
        <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr] lg:gap-10">
          {/* Brand */}
          <motion.div
            variants={reveal}
            initial={shouldReduceMotion ? false : "hidden"}
            whileInView="visible"
            viewport={{ once: true }}
            className="max-w-sm sm:col-span-2 lg:col-span-1"
          >
            <Link
              href="/"
              className="group inline-flex items-center gap-3"
              aria-label="StockPilot 360 home"
            >
              <motion.div
                whileHover={
                  shouldReduceMotion
                    ? undefined
                    : { rotate: -8, scale: 1.06 }
                }
                transition={{ type: "spring", stiffness: 300, damping: 15 }}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#D5CEA3] text-[#3C2A21] shadow-sm"
              >
                <Boxes size={23} strokeWidth={2} />
              </motion.div>

              <span className="text-xl font-bold tracking-tight text-[#F8F5ED]">
                StockPilot{" "}
                <span className="text-[#D5CEA3]">360</span>
              </span>
            </Link>

            <p className="mt-6 max-w-sm text-sm leading-7 text-[#BDB5AA]">
              Simplify inventory management, optimize warehouse operations,
              and make smarter business decisions with one connected platform.
            </p>

            {/* Contact */}
            <div className="mt-7 space-y-4">
              <a
                href="mailto:hello@stockpilot360.com"
                className="group flex w-fit items-center gap-3 text-sm text-[#BDB5AA] transition-colors duration-300 hover:text-[#E5E5CB]"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] transition-colors group-hover:border-[#D5CEA3]/30 group-hover:bg-[#D5CEA3]/10">
                  <Mail size={15} />
                </span>
                hello@stockpilot360.com
              </a>

              <div className="flex items-center gap-3 text-sm text-[#BDB5AA]">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04]">
                  <MapPin size={15} />
                </span>
                Built for modern businesses
              </div>
            </div>

            {/* Socials */}
            <div className="mt-7 flex items-center gap-3">
              {socialLinks.map((social) => {
                const Icon = social.icon;

                return (
                  <motion.a
                    key={social.name}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={social.name}
                    whileHover={
                      shouldReduceMotion
                        ? undefined
                        : { y: -4, scale: 1.05 }
                    }
                    whileTap={
                      shouldReduceMotion ? undefined : { scale: 0.95 }
                    }
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.035] text-[#BDB5AA] transition-all duration-300 hover:border-[#D5CEA3]/40 hover:bg-[#D5CEA3]/10 hover:text-[#E5E5CB]"
                  >
                    <Icon width={18} height={18} />
                  </motion.a>
                );
              })}
            </div>
          </motion.div>

          {/* Footer Link Groups */}
          {Object.entries(footerLinks).map(([heading, links], index) => (
            <motion.div
              key={heading}
              variants={reveal}
              initial={shouldReduceMotion ? false : "hidden"}
              whileInView="visible"
              viewport={{ once: true }}
              transition={{ delay: index * 0.08 }}
            >
              <h3 className="mb-6 flex items-center gap-2 text-sm font-semibold tracking-wide text-[#F8F5ED]">
                <span className="h-4 w-0.5 rounded-full bg-[#A39A7A]" />
                {heading}
              </h3>

              <ul className="space-y-4">
                {links.map((link) => (
                  <li key={link.name}>
                    <Link
                      href={link.href}
                      className="group inline-flex items-center gap-1.5 text-sm text-[#AFA79C] transition-colors duration-300 hover:text-[#E5E5CB]"
                    >
                      <span className="transition-transform duration-300 group-hover:translate-x-1">
                        {link.name}
                      </span>

                      <ArrowUpRight
                        size={12}
                        className="opacity-0 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>

        {/* CTA Banner */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 25 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.7 }}
          className="relative mt-16 overflow-hidden rounded-2xl border border-[#D5CEA3]/20 bg-[#2C251F] px-6 py-8 sm:px-9 sm:py-9"
        >
          {/* Decorative elements */}
          <div className="pointer-events-none absolute -right-12 -top-28 h-64 w-64 rounded-full border border-[#D5CEA3]/10" />
          <div className="pointer-events-none absolute -right-4 -top-20 h-48 w-48 rounded-full border border-[#D5CEA3]/10" />
          <div className="pointer-events-none absolute -right-20 bottom-[-100px] h-64 w-64 rounded-full bg-[#D5CEA3]/[0.06] blur-3xl" />

          <div className="relative flex flex-col items-start justify-between gap-7 md:flex-row md:items-center">
            <div className="max-w-xl">
              <span className="mb-3 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#D5CEA3]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#D5CEA3]" />
                Get started with StockPilot
              </span>

              <h3 className="text-xl font-bold leading-snug tracking-tight text-[#F8F5ED] sm:text-2xl">
                Ready to take control of your inventory?
              </h3>

              <p className="mt-2 text-sm leading-6 text-[#BDB5AA]">
                Bring your operations together with StockPilot 360.
              </p>
            </div>

            <motion.div
              whileHover={
                shouldReduceMotion ? undefined : { scale: 1.035, y: -2 }
              }
              whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
            >
              <Link
                href="/signup"
                className="group inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#D5CEA3] px-6 py-3.5 text-sm font-semibold text-[#1A1A18] shadow-sm transition-colors duration-300 hover:bg-[#E5E5CB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5CEA3] focus-visible:ring-offset-2 focus-visible:ring-offset-[#2C251F]"
              >
                Get Started
                <MoveUpRight
                  size={16}
                  className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                />
              </Link>
            </motion.div>
          </div>
        </motion.div>

        {/* Bottom Bar */}
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-7 text-center sm:flex-row sm:text-left">
          <p className="text-xs text-[#AFA79C]">
            © {new Date().getFullYear()} StockPilot 360. All rights reserved.
          </p>

          <p className="text-xs tracking-wide text-[#AFA79C]">
            Smarter inventory. Stronger businesses.
          </p>
        </div>
      </div>
    </footer>
  );
}
