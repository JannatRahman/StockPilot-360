
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Menu,
  X,
  ChevronDown,
  Boxes,
  BarChart3,
  Warehouse,
  ShoppingCart,
  ArrowUpRight,
  LogOut,
  Sparkles,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useSession, signOut } from "@/lib/auth-client";

const productLinks = [
  {
    name: "Inventory Management",
    description: "Track products and stock in real time.",
    href: "/features/inventory",
    icon: Boxes,
  },
  {
    name: "Warehouse Management",
    description: "Manage warehouses and stock transfers.",
    href: "/features/warehouses",
    icon: Warehouse,
  },
  {
    name: "Sales & Procurement",
    description: "Manage orders, suppliers and purchasing.",
    href: "/features/operations",
    icon: ShoppingCart,
  },
  {
    name: "Analytics & Reports",
    description: "Turn inventory data into insights.",
    href: "/features/analytics",
    icon: BarChart3,
  },
];

const navLinks = [
  { name: "Pricing", href: "/pricing" },
  { name: "About", href: "/#about" },
  { name: "Contact", href: "/#contact" },
];

const dropdownVariants = {
  hidden: {
    opacity: 0,
    y: 10,
    scale: 0.98,
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.2,
      ease: "easeOut" as const,
    },
  },
  exit: {
    opacity: 0,
    y: 6,
    scale: 0.98,
    transition: {
      duration: 0.15,
    },
  },
};

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [productsOpen, setProductsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const { data: session, isPending } = useSession();
  const user = session?.user;

  const shouldReduceMotion = useReducedMotion();
  const firstName = user?.name?.split(" ")[0] || "there";

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 24);
    };

    handleScroll();

    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
    setProductsOpen(false);
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      closeMobileMenu();
    } catch (error) {
      console.error("Sign out failed:", error);
    }
  };

  const menuAnimation = shouldReduceMotion
    ? {}
    : {
        initial: "hidden" as const,
        animate: "visible" as const,
        exit: "exit" as const,
        variants: dropdownVariants,
      };

  const navTextClass = scrolled
    ? "text-[#3C2A21] hover:text-[#8A735D] dark:text-[#E5E5CB] dark:hover:text-white"
    : "text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.45)] hover:text-[#E5E5CB]";

  const logoTextClass = scrolled
    ? "text-[#1A1A18] dark:text-[#F8F5ED]"
    : "text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.35)]";

  const secondaryTextClass = scrolled
    ? "text-[#5B4936] dark:text-[#D5CEA3]"
    : "text-white/90 [text-shadow:0_1px_8px_rgba(0,0,0,0.45)]";

  const linkHoverClass = scrolled
    ? "hover:text-[#8A735D] dark:hover:text-[#E5E5CB]"
    : "hover:text-[#E5E5CB]";

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 w-full transition-all duration-500 ${
        scrolled
          ? "border-b border-[#D5CEA3]/30 bg-[#FAFAF6]/85 shadow-[0_8px_35px_rgba(26,26,24,0.08)] backdrop-blur-2xl dark:border-white/[0.08] dark:bg-[#1A1A18]/85"
          : "border-b border-white/10 bg-[#FAFAF6]/10 backdrop-blur-md dark:border-white/10 dark:bg-[#1A1A18]/25"
      }`}
    >
      <nav
        className={`mx-auto flex max-w-7xl items-center justify-between px-5 transition-all duration-500 sm:px-8 lg:px-10 ${
          scrolled ? "h-[68px] lg:h-[74px]" : "h-[76px] lg:h-[88px]"
        }`}
      >
        {/* Premium Logo */}
        <Link
          href="/"
          onClick={closeMobileMenu}
          className="group relative flex shrink-0 items-center gap-3"
          aria-label="StockPilot 360 home"
        >
          <motion.div
            whileHover={
              shouldReduceMotion
                ? undefined
                : { rotate: -6, scale: 1.06, y: -1 }
            }
            transition={{ type: "spring", stiffness: 300, damping: 16 }}
            className="relative flex h-11 w-11 items-center justify-center rounded-[15px] border border-white/60 bg-[#E5E5CB] text-[#3C2A21] shadow-[0_4px_16px_rgba(0,0,0,0.15),inset_0_1px_0_rgba(255,255,255,0.6)] transition-all duration-300 group-hover:shadow-[0_8px_22px_rgba(0,0,0,0.2)]"
          >
            <Boxes size={23} strokeWidth={1.8} />

            <span className="absolute -right-1 -top-1 flex h-[15px] w-[15px] items-center justify-center rounded-full border-2 border-[#FAFAF6] bg-[#8A735D]">
              <Sparkles size={8} className="text-white" />
            </span>
          </motion.div>

          <div className="flex flex-col leading-none">
            <span
              className={`text-[19px] font-extrabold tracking-[-0.065em] transition-colors duration-300 group-hover:text-[#D5CEA3] dark:group-hover:text-[#E5E5CB] sm:text-[21px] ${logoTextClass}`}
            >
              StockPilot
              <span
                className={`ml-1 font-semibold tracking-[-0.045em] ${
                  scrolled
                    ? "text-[#8A735D] dark:text-[#D5CEA3]"
                    : "text-[#E5E5CB]"
                }`}
              >
                360
              </span>
            </span>

            <span
              className={`mt-[7px] text-[8px] font-bold tracking-[0.24em] ${
                scrolled
                  ? "text-[#8A8176] dark:text-[#AFA79C]"
                  : "text-white/80"
              }`}
            >
              INVENTORY INTELLIGENCE
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <div className="hidden items-center gap-9 lg:flex">
          {/* Products Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => setProductsOpen(true)}
            onMouseLeave={() => setProductsOpen(false)}
          >
            <button
              type="button"
              onClick={() => setProductsOpen((prev) => !prev)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setProductsOpen(false);
              }}
              className={`flex items-center gap-1.5 text-[13px] font-semibold transition-colors duration-300 ${navTextClass}`}
              aria-expanded={productsOpen}
              aria-haspopup="true"
            >
              Products

              <ChevronDown
                size={14}
                className={`transition-transform duration-300 ${
                  productsOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            <AnimatePresence>
              {productsOpen && (
                <motion.div
                  {...menuAnimation}
                  className="absolute left-0 top-full w-[365px] pt-5"
                >
                  <div className="overflow-hidden rounded-2xl border border-[#D5CEA3]/45 bg-[#FAFAF6]/95 p-3 shadow-[0_24px_65px_rgba(60,42,33,0.14)] backdrop-blur-2xl dark:border-white/10 dark:bg-[#211B17]/95">
                    <div className="px-3 pb-3 pt-2">
                      <span className="text-[10px] font-bold uppercase tracking-[0.17em] text-[#8A735D] dark:text-[#D5CEA3]">
                        Explore our platform
                      </span>

                      <p className="mt-1 text-xs text-[#8A8176] dark:text-[#AFA79C]">
                        Everything your operations need.
                      </p>
                    </div>

                    <div className="space-y-1">
                      {productLinks.map((item, index) => {
                        const Icon = item.icon;

                        return (
                          <motion.div
                            key={item.name}
                            initial={
                              shouldReduceMotion
                                ? false
                                : { opacity: 0, x: -8 }
                            }
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: index * 0.045 }}
                          >
                            <Link
                              href={item.href}
                              onClick={() => setProductsOpen(false)}
                              className="group flex gap-3 rounded-xl p-3 transition-colors duration-200 hover:bg-[#E5E5CB]/40 dark:hover:bg-white/[0.05]"
                            >
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D5CEA3]/40 bg-[#E5E5CB]/50 text-[#5B4936] transition-all duration-300 group-hover:border-[#D5CEA3] group-hover:bg-[#D5CEA3] dark:border-[#D5CEA3]/10 dark:bg-[#3C2A21] dark:text-[#E5E5CB] dark:group-hover:bg-[#594333]">
                                <Icon size={19} strokeWidth={1.8} />
                              </div>

                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#3C2A21] transition-colors group-hover:text-[#8A735D] dark:text-[#F8F5ED] dark:group-hover:text-[#D5CEA3]">
                                  {item.name}
                                </p>

                                <p className="mt-1 text-xs leading-5 text-[#81776D] dark:text-[#BDB5AA]">
                                  {item.description}
                                </p>
                              </div>

                              <ArrowUpRight
                                size={15}
                                className="ml-auto mt-1 shrink-0 text-[#A39A7A] opacity-0 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100"
                              />
                            </Link>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Other Navigation Links */}
          {navLinks.map((link) => (
            <Link
              key={link.name}
              href={link.href}
              className={`text-[13px] font-semibold transition-colors duration-300 ${navTextClass}`}
            >
              {link.name}
            </Link>
          ))}
        </div>

        {/* Desktop Authentication Actions */}
        <div className="hidden items-center gap-5 lg:flex">
          {isPending ? (
            <div className="h-9 w-28 animate-pulse rounded-lg bg-[#D5CEA3]/30 dark:bg-white/10" />
          ) : user ? (
            <>
              <span
                className={`text-[13px] font-medium ${secondaryTextClass}`}
              >
                Hi, {firstName}
              </span>

              <button
                type="button"
                onClick={handleSignOut}
                className={`group inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-[13px] font-semibold shadow-sm transition-all duration-300 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A735D] focus-visible:ring-offset-2 ${
                  scrolled
                    ? "bg-[#3C2A21] text-white hover:bg-[#5A4031] hover:shadow-lg hover:shadow-[#3C2A21]/15 dark:bg-[#D5CEA3] dark:text-[#1A1A18] dark:hover:bg-[#E5E5CB]"
                    : "bg-[#E5E5CB] text-[#3C2A21] hover:bg-white hover:shadow-lg hover:shadow-black/15"
                }`}
              >
                Sign out

                <LogOut
                  size={14}
                  className="transition-transform duration-300 group-hover:translate-x-0.5"
                />
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className={`text-[13px] font-semibold transition-colors duration-300 ${secondaryTextClass} ${linkHoverClass}`}
              >
                Sign in
              </Link>

              <Link
                href="/register"
                className={`group inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-[13px] font-semibold shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A735D] focus-visible:ring-offset-2 ${
                  scrolled
                    ? "bg-[#3C2A21] text-white hover:bg-[#5A4031] hover:shadow-[#3C2A21]/15 dark:bg-[#D5CEA3] dark:text-[#1A1A18] dark:hover:bg-[#E5E5CB]"
                    : "bg-[#E5E5CB] text-[#3C2A21] hover:bg-white hover:shadow-black/15"
                }`}
              >
                Get Started

                <ArrowUpRight
                  size={15}
                  className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                />
              </Link>
            </>
          )}
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors duration-300 lg:hidden ${
            scrolled
              ? "border-[#D5CEA3]/50 text-[#3C2A21] hover:bg-[#E5E5CB]/50 dark:border-white/10 dark:text-[#E5E5CB] dark:hover:bg-white/[0.06]"
              : "border-white/30 bg-white/10 text-white hover:bg-white/20"
          }`}
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-navigation"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={mobileMenuOpen ? "close" : "open"}
              initial={
                shouldReduceMotion ? false : { opacity: 0, rotate: -45 }
              }
              animate={{ opacity: 1, rotate: 0 }}
              exit={{ opacity: 0, rotate: 45 }}
              transition={{ duration: 0.15 }}
            >
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </motion.span>
          </AnimatePresence>
        </button>
      </nav>

      {/* Mobile Navigation */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            id="mobile-navigation"
            initial={shouldReduceMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="overflow-hidden border-t border-[#D5CEA3]/40 bg-[#FAFAF6]/95 shadow-lg backdrop-blur-2xl dark:border-white/10 dark:bg-[#1A1A18]/95 lg:hidden"
          >
            <div className="mx-auto max-w-7xl space-y-1 px-5 py-5 sm:px-8">
              {/* Mobile Products Dropdown */}
              <button
                type="button"
                onClick={() => setProductsOpen((prev) => !prev)}
                className="flex w-full items-center justify-between rounded-xl px-3 py-3 text-sm font-semibold text-[#3C2A21] transition-colors hover:bg-[#E5E5CB]/40 dark:text-[#F8F5ED] dark:hover:bg-white/[0.05]"
                aria-expanded={productsOpen}
              >
                Products

                <ChevronDown
                  size={17}
                  className={`text-[#8A735D] transition-transform duration-300 dark:text-[#D5CEA3] ${
                    productsOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <AnimatePresence>
                {productsOpen && (
                  <motion.div
                    initial={
                      shouldReduceMotion ? false : { opacity: 0, height: 0 }
                    }
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="ml-3 space-y-1 border-l-2 border-[#D5CEA3] py-1 pl-3 dark:border-[#594333]">
                      {productLinks.map((item) => (
                        <Link
                          key={item.name}
                          href={item.href}
                          onClick={closeMobileMenu}
                          className="block rounded-lg px-3 py-2.5 text-sm text-[#746B62] transition-colors hover:bg-[#E5E5CB]/40 hover:text-[#3C2A21] dark:text-[#BDB5AA] dark:hover:bg-white/[0.05] dark:hover:text-[#E5E5CB]"
                        >
                          {item.name}
                        </Link>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Other Navigation Links */}
              {navLinks.map((link) => (
                <Link
                  key={link.name}
                  href={link.href}
                  onClick={closeMobileMenu}
                  className="block rounded-xl px-3 py-3 text-sm font-semibold text-[#3C2A21] transition-colors hover:bg-[#E5E5CB]/40 dark:text-[#F8F5ED] dark:hover:bg-white/[0.05]"
                >
                  {link.name}
                </Link>
              ))}

              {/* Mobile Authentication Actions */}
              <div className="flex flex-col gap-3 border-t border-[#D5CEA3]/40 pt-5 dark:border-white/10">
                {isPending ? (
                  <div className="h-10 animate-pulse rounded-lg bg-[#D5CEA3]/30 dark:bg-white/10" />
                ) : user ? (
                  <>
                    <p className="px-3 py-2 text-sm font-medium text-[#5B4936] dark:text-[#D5CEA3]">
                      Welcome, {firstName}!
                    </p>

                    <Link
                      href="/dashboard"
                      onClick={closeMobileMenu}
                      className="flex items-center justify-center gap-2 rounded-xl bg-[#3C2A21] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#5A4031] dark:bg-[#D5CEA3] dark:text-[#1A1A18] dark:hover:bg-[#E5E5CB]"
                    >
                      Go to Dashboard
                      <ArrowUpRight size={16} />
                    </Link>

                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex items-center justify-center gap-2 rounded-xl border border-[#D5CEA3]/50 px-4 py-3 text-sm font-semibold text-[#5B4936] transition-colors hover:bg-[#E5E5CB]/40 dark:border-white/10 dark:text-[#E5E5CB] dark:hover:bg-white/[0.05]"
                    >
                      <LogOut size={16} />
                      Sign out
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href="/login"
                      onClick={closeMobileMenu}
                      className="rounded-xl px-3 py-3 text-center text-sm font-semibold text-[#3C2A21] transition-colors hover:bg-[#E5E5CB]/40 dark:text-[#E5E5CB] dark:hover:bg-white/[0.05]"
                    >
                      Sign in
                    </Link>

                    <Link
                      href="/register"
                      onClick={closeMobileMenu}
                      className="flex items-center justify-center gap-2 rounded-xl bg-[#3C2A21] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#5A4031] dark:bg-[#D5CEA3] dark:text-[#1A1A18] dark:hover:bg-[#E5E5CB]"
                    >
                      Get Started
                      <ArrowUpRight size={16} />
                    </Link>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
