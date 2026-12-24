
"use client";

import { useState } from "react";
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
} from "lucide-react";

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
  { name: "About", href: "/about" },
  { name: "Contact", href: "/contact" },
];

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [productsOpen, setProductsOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-[#DBE2EF] bg-white/95 backdrop-blur-xl">
      <nav className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-10">
        {/* Logo */}
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#112D4E] text-white">
            <Boxes size={23} strokeWidth={2.2} />
          </div>

          <div className="leading-tight">
            <span className="block text-lg font-bold tracking-tight text-[#112D4E]">
              StockPilot <span className="text-[#3F72AF]">360</span>
            </span>
            <span className="text-[10px] font-medium tracking-[0.16em] text-gray-400">
              INVENTORY INTELLIGENCE
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <div className="hidden items-center gap-8 lg:flex">
          {/* Products Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => setProductsOpen(true)}
            onMouseLeave={() => setProductsOpen(false)}
          >
            <button
              type="button"
              onClick={() => setProductsOpen(!productsOpen)}
              className="flex items-center gap-1.5 text-sm font-medium text-gray-600 transition hover:text-[#112D4E]"
              aria-expanded={productsOpen}
            >
              Products
              <ChevronDown
                size={15}
                className={`transition-transform ${productsOpen ? "rotate-180" : ""}`}
              />
            </button>

            {productsOpen && (
              <div className="absolute left-0 top-full w-[340px] pt-4">
                <div className="rounded-xl border border-[#DBE2EF] bg-white p-3 shadow-xl shadow-[#112D4E]/10">
                  <p className="px-3 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-widest text-gray-400">
                    Explore our platform
                  </p>

                  {productLinks.map((item) => {
                    const Icon = item.icon;

                    return (
                      <Link
                        key={item.name}
                        href={item.href}
                        className="flex gap-3 rounded-lg p-3 transition hover:bg-[#F8FAFD]"
                        onClick={() => setProductsOpen(false)}
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#DBE2EF]/60 text-[#3F72AF]">
                          <Icon size={18} />
                        </div>

                        <div>
                          <p className="text-sm font-semibold text-[#112D4E]">
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-xs text-gray-500">
                            {item.description}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {navLinks.map((link) => (
            <Link
              key={link.name}
              href={link.href}
              className="text-sm font-medium text-gray-600 transition hover:text-[#3F72AF]"
            >
              {link.name}
            </Link>
          ))}
        </div>

        {/* Desktop Actions */}
        <div className="hidden items-center gap-5 lg:flex">
          <Link
            href="/signin"
            className="text-sm font-semibold text-[#112D4E] transition hover:text-[#3F72AF]"
          >
            Sign in
          </Link>

          <Link
            href="/register"
            className="group flex items-center gap-2 rounded-lg bg-[#112D4E] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#3F72AF]"
          >
            Get Started
            <ArrowUpRight
              size={16}
              className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            />
          </Link>
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-[#112D4E] hover:bg-[#F8FAFD] lg:hidden"
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? <X size={23} /> : <Menu size={23} />}
        </button>
      </nav>

      {/* Mobile Navigation */}
      {mobileMenuOpen && (
        <div className="border-t border-[#DBE2EF] bg-white px-5 py-5 shadow-lg lg:hidden">
          <div className="mx-auto max-w-7xl space-y-2">
            <button
              type="button"
              onClick={() => setProductsOpen(!productsOpen)}
              className="flex w-full items-center justify-between rounded-lg px-3 py-3 text-sm font-semibold text-[#112D4E] hover:bg-[#F8FAFD]"
            >
              Products
              <ChevronDown
                size={17}
                className={`transition-transform ${productsOpen ? "rotate-180" : ""}`}
              />
            </button>

            {productsOpen && (
              <div className="space-y-1 border-l-2 border-[#DBE2EF] pl-3">
                {productLinks.map((item) => (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block rounded-lg px-3 py-2.5 text-sm text-gray-600 hover:bg-[#F8FAFD] hover:text-[#3F72AF]"
                  >
                    {item.name}
                  </Link>
                ))}
              </div>
            )}

            {navLinks.map((link) => (
              <Link
                key={link.name}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block rounded-lg px-3 py-3 text-sm font-semibold text-[#112D4E] hover:bg-[#F8FAFD]"
              >
                {link.name}
              </Link>
            ))}

            <div className="flex flex-col gap-3 border-t border-[#DBE2EF] pt-4">
              <Link
                href="/signin"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2.5 text-center text-sm font-semibold text-[#112D4E] hover:bg-[#F8FAFD]"
              >
                Sign in
              </Link>

              <Link
                href="/register"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg bg-[#112D4E] px-4 py-3 text-center text-sm font-semibold text-white hover:bg-[#3F72AF]"
              >
                Get Started
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
