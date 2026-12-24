
import Link from "next/link";

import {
  Boxes,
  ArrowUpRight,
  Mail,
  MapPin,
} from "lucide-react";
import { LogoGithub, LogoLinkedin } from "@gravity-ui/icons";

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
  { name: "LinkedIn", href: "https://linkedin.com", icon: LogoLinkedin},
  { name: "GitHub", href: "https://github.com", icon: LogoGithub },
  
];

export default function Footer() {
  return (
    <footer className="bg-[#112D4E] text-white">
      {/* Main Footer */}
      <div className="mx-auto max-w-7xl px-5 pb-12 pt-16 sm:px-8 lg:px-10 lg:pt-20">
        <div className="grid gap-12 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr] lg:gap-10">

          {/* Brand */}
          <div className="max-w-sm">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#112D4E]">
                <Boxes size={24} strokeWidth={2.2} />
              </div>

              <span className="text-xl font-bold tracking-tight">
                StockPilot <span className="text-[#8DB7EB]">360</span>
              </span>
            </Link>

            <p className="mt-6 text-sm leading-7 text-blue-100/70">
              Simplify inventory management, optimize warehouse operations,
              and make smarter business decisions with one connected platform.
            </p>

            {/* Contact */}
            <div className="mt-6 space-y-3">
              <a
                href="mailto:hello@stockpilot360.com"
                className="flex items-center gap-3 text-sm text-blue-100/70 transition hover:text-white"
              >
                <Mail size={16} />
                hello@stockpilot360.com
              </a>

              <div className="flex items-center gap-3 text-sm text-blue-100/70">
                <MapPin size={16} />
                Built for modern businesses
              </div>
            </div>

            {/* Socials */}
            <div className="mt-7 flex items-center gap-3">
              {socialLinks.map((social) => {
                const Icon = social.icon;

                return (
                  <a
                    key={social.name}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={social.name}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-blue-100/70 transition hover:border-[#8DB7EB] hover:bg-white/10 hover:text-white"
                  >
                   <Icon width={18} height={18} />
                  </a>
                );
              })}
            </div>
          </div>

          {/* Footer Link Groups */}
          {Object.entries(footerLinks).map(([heading, links]) => (
            <div key={heading}>
              <h3 className="mb-6 text-sm font-semibold tracking-wide text-white">
                {heading}
              </h3>

              <ul className="space-y-4">
                {links.map((link) => (
                  <li key={link.name}>
                    <Link
                      href={link.href}
                      className="group inline-flex items-center gap-1 text-sm text-blue-100/65 transition hover:text-white"
                    >
                      {link.name}
                      <ArrowUpRight
                        size={12}
                        className="opacity-0 transition group-hover:opacity-100"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* CTA Banner */}
        <div className="mt-16 flex flex-col items-start justify-between gap-6 rounded-2xl border border-white/10 bg-white/[0.06] p-7 sm:p-9 md:flex-row md:items-center">
          <div>
            <h3 className="text-xl font-bold text-white sm:text-2xl">
              Ready to take control of your inventory?
            </h3>
            <p className="mt-2 text-sm leading-6 text-blue-100/65">
              Bring your operations together with StockPilot 360.
            </p>
          </div>

          <Link
            href="/signup"
            className="group inline-flex shrink-0 items-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-semibold text-[#112D4E] transition hover:bg-[#DBE2EF]"
          >
            Get Started
            <ArrowUpRight
              size={16}
              className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            />
          </Link>
        </div>

        {/* Bottom Bar */}
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-7 text-center sm:flex-row sm:text-left">
          <p className="text-xs text-blue-100/50">
            © {new Date().getFullYear()} StockPilot 360. All rights reserved.
          </p>

          <p className="text-xs text-blue-100/50">
            Smarter inventory. Stronger businesses.
          </p>
        </div>
      </div>
    </footer>
  );
}
