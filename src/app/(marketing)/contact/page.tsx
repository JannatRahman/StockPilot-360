
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Building2,
  CircleHelp,
  Mail,
  MessageCircle,
  ShieldCheck,
  ShoppingCart,
} from "lucide-react";

const CONTACT_EMAIL = "your-email@example.com";

const inquiryTypes = [
  {
    icon: Building2,
    title: "Organization & onboarding",
    description:
      "Questions about organizations, workspaces and getting started.",
  },
  {
    icon: Boxes,
    title: "Products & inventory",
    description:
      "Questions about inventory workflows, products and warehouse operations.",
  },
  {
    icon: ShieldCheck,
    title: "Account & security",
    description:
      "Questions about account access, permissions and security.",
  },
  {
    icon: CircleHelp,
    title: "General inquiries",
    description:
      "Something else? Get in touch with the StockPilot 360 team.",
  },
];

export default function ContactPage() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#FAFAF6] text-[#1A120B]">
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-[#1A120B] pb-24 pt-36 text-[#E5E5CB] sm:pb-28 sm:pt-44">
        <div className="absolute -right-32 -top-32 -z-10 h-96 w-96 rounded-full bg-[#8A735D]/20 blur-[100px]" />
        <div className="absolute -bottom-40 left-1/4 -z-10 h-96 w-96 rounded-full bg-[#D5CEA3]/10 blur-[100px]" />

        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#D5CEA3]/25 bg-white/[0.05] px-4 py-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#D5CEA3]">
              <MessageCircle size={13} />
              Contact StockPilot 360
            </span>

            <h1 className="mt-8 text-4xl font-extrabold leading-[1.1] tracking-[-0.055em] sm:text-6xl lg:text-7xl">
              Let&apos;s start a{" "}
              <span className="text-[#D5CEA3]">conversation.</span>
            </h1>

            <p className="mt-7 max-w-2xl text-base leading-8 text-[#E5E5CB]/70 sm:text-lg">
              Have a question about StockPilot 360? Whether it&apos;s about the
              platform, inventory workflows or your organization, we&apos;re
              happy to hear from you.
            </p>
          </div>

          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.045] p-6 backdrop-blur-xl">
              <Mail size={21} className="text-[#D5CEA3]" />
              <p className="mt-5 text-sm font-bold text-[#E5E5CB]">
                Email inquiries
              </p>
              <p className="mt-2 text-sm leading-6 text-[#E5E5CB]/55">
                Reach out directly with your questions.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.045] p-6 backdrop-blur-xl">
              <Building2 size={21} className="text-[#D5CEA3]" />
              <p className="mt-5 text-sm font-bold text-[#E5E5CB]">
                Organization questions
              </p>
              <p className="mt-2 text-sm leading-6 text-[#E5E5CB]/55">
                Learn about organization workspaces and access.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.045] p-6 backdrop-blur-xl sm:col-span-2 lg:col-span-1">
              <CircleHelp size={21} className="text-[#D5CEA3]" />
              <p className="mt-5 text-sm font-bold text-[#E5E5CB]">
                General support
              </p>
              <p className="mt-2 text-sm leading-6 text-[#E5E5CB]/55">
                Tell us what you need help understanding.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Contact information */}
      <section className="py-24 sm:py-28">
        <div className="mx-auto grid max-w-7xl gap-14 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20 lg:px-10">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#8A735D]">
              Get in touch
            </span>

            <h2 className="mt-5 text-3xl font-extrabold leading-tight tracking-[-0.045em] text-[#3C2A21] sm:text-5xl">
              We&apos;re here to help you find the right direction.
            </h2>

            <p className="mt-6 text-sm leading-8 text-[#81776D] sm:text-base">
              Send us an email with a little information about your question or
              inquiry. Include relevant details so the team can better
              understand what you need.
            </p>

            <div className="mt-9 rounded-2xl border border-[#D5CEA3]/60 bg-[#E5E5CB]/35 p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#3C2A21] text-[#D5CEA3]">
                <Mail size={20} />
              </div>

              <p className="mt-5 text-xs font-bold uppercase tracking-[0.16em] text-[#8A735D]">
                Email us
              </p>

              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="mt-2 inline-flex items-center gap-2 break-all text-lg font-bold text-[#3C2A21] transition-colors hover:text-[#8A735D]"
              >
                {CONTACT_EMAIL}
                <ArrowUpRight size={17} />
              </a>

              <p className="mt-3 text-xs leading-6 text-[#81776D]">
                Replace this placeholder with your official StockPilot 360
                contact email.
              </p>

              <a
                href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("StockPilot 360 Inquiry")}`}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#3C2A21] px-5 py-3.5 text-sm font-semibold text-white transition-all hover:-translate-y-0.5 hover:bg-[#5A4031]"
              >
                Send an Email
                <ArrowRight size={16} />
              </a>
            </div>
          </div>

          {/* Inquiry categories */}
          <div>
            <h3 className="text-xl font-bold tracking-tight text-[#3C2A21]">
              What would you like to talk about?
            </h3>

            <p className="mt-3 text-sm leading-7 text-[#81776D]">
              Choose the topic closest to your inquiry when writing to us.
            </p>

            <div className="mt-8 space-y-4">
              {inquiryTypes.map((item, index) => {
                const Icon = item.icon;

                return (
                  <a
                    key={item.title}
                    href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(item.title)}`}
                    className="group flex gap-5 rounded-2xl border border-[#D5CEA3]/50 bg-white p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#8A735D]/40 hover:shadow-[0_15px_35px_rgba(60,42,33,0.07)] sm:p-6"
                  >
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#E5E5CB] text-[#5B4936] transition-colors group-hover:bg-[#D5CEA3]">
                      <Icon size={21} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <h4 className="text-sm font-bold text-[#3C2A21] sm:text-base">
                          {item.title}
                        </h4>

                        <ArrowUpRight
                          size={16}
                          className="shrink-0 text-[#A39A7A] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                        />
                      </div>

                      <p className="mt-2 text-sm leading-6 text-[#81776D]">
                        {item.description}
                      </p>
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Helpful links */}
      <section className="bg-[#E5E5CB]/45 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#8A735D]">
              Explore more
            </span>

            <h2 className="mt-5 text-3xl font-extrabold tracking-[-0.045em] text-[#3C2A21] sm:text-4xl">
              Find your way around StockPilot 360.
            </h2>

            <p className="mt-4 text-sm leading-7 text-[#81776D]">
              Explore the platform or learn more about what it is designed to
              help businesses manage.
            </p>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {[
              {
                icon: Boxes,
                title: "Inventory",
                description: "Explore product and stock management.",
                href: "/features/inventory",
              },
              {
                icon: ShoppingCart,
                title: "Operations",
                description: "Discover purchasing and sales workflows.",
                href: "/features/operations",
              },
              {
                icon: Building2,
                title: "About us",
                description: "Learn more about StockPilot 360.",
                href: "/about",
              },
            ].map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  key={item.title}
                  href={item.href}
                  className="group rounded-2xl border border-[#D5CEA3]/60 bg-[#FAFAF6] p-7 transition-all hover:-translate-y-1 hover:shadow-[0_15px_35px_rgba(60,42,33,0.07)]"
                >
                  <Icon size={23} className="text-[#8A735D]" />

                  <h3 className="mt-6 font-bold text-[#3C2A21]">
                    {item.title}
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-[#81776D]">
                    {item.description}
                  </p>

                  <span className="mt-5 inline-flex items-center gap-2 text-xs font-bold text-[#8A735D]">
                    Explore
                    <ArrowRight
                      size={14}
                      className="transition-transform group-hover:translate-x-1"
                    />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="px-5 py-24 sm:px-8 sm:py-28">
        <div className="mx-auto max-w-5xl rounded-[28px] bg-[#3C2A21] px-7 py-16 text-center text-[#E5E5CB] sm:px-14 sm:py-20">
          <h2 className="text-3xl font-extrabold tracking-[-0.045em] sm:text-5xl">
            Have something in mind?
          </h2>

          <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-[#E5E5CB]/65 sm:text-base">
            We&apos;d love to hear your questions, ideas and feedback about
            StockPilot 360.
          </p>

          <a
            href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("StockPilot 360 Inquiry")}`}
            className="mt-9 inline-flex items-center gap-2 rounded-xl bg-[#D5CEA3] px-7 py-3.5 text-sm font-bold text-[#1A120B] transition-all hover:-translate-y-0.5 hover:bg-[#E5E5CB]"
          >
            Contact Us
            <ArrowRight size={16} />
          </a>
        </div>
      </section>
    </main>
  );
}
