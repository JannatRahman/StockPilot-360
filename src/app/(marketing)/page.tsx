import CoreFeaturesSection from "@/components/landing/CoreFeaturesSection";
import DashboardPreviewSection from "@/components/landing/DashboardPreviewSection";
import HowItWorksSection from "@/components/landing/HowItWorksSection";
import ProblemSolutionSection from "@/components/landing/ProblemSolutionSection";
import Footer from "@/components/marketing/footer";
import Hero from "@/components/marketing/hero";
import Navbar from "@/components/marketing/navbar";
import Link from "next/link";
import { ArrowUpRight, Mail } from "lucide-react";

const MarketingHomePage = () => {
  return (
    <div>
      <Navbar />
      <Hero />
      <ProblemSolutionSection/>
      <CoreFeaturesSection/>
      <HowItWorksSection/>
      <DashboardPreviewSection/>

{/* ABOUT SECTION */}
<section
  id="about"
  className="scroll-mt-24 bg-[#FAFAF6] px-5 py-24 sm:px-8 sm:py-32"
>
  <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-2 lg:items-center">
    <div>
      <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#8A735D]">
        About StockPilot 360
      </span>

      <h2 className="mt-5 text-3xl font-extrabold leading-tight tracking-[-0.045em] text-[#3C2A21] sm:text-5xl">
        Bringing every part of your inventory into focus.
      </h2>

      <div className="mt-6 h-1 w-16 rounded-full bg-[#D5CEA3]" />

      <p className="mt-7 text-base leading-8 text-[#81776D]">
        StockPilot 360 is a unified inventory and business management
        platform designed to connect products, warehouses, procurement,
        sales, fulfillment and business intelligence in one workspace.
      </p>

      <p className="mt-4 text-base leading-8 text-[#81776D]">
        Our goal is to simplify complex inventory operations, improve
        visibility and help businesses make more informed decisions.
      </p>

      <Link
        href="/register"
        className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#3C2A21] px-6 py-3.5 text-sm font-semibold text-white transition-all hover:-translate-y-0.5 hover:bg-[#5A4031]"
      >
        Get Started
        <ArrowUpRight size={16} />
      </Link>
    </div>

    <div className="grid grid-cols-2 gap-4">
      {[
        { value: "360°", label: "Business visibility" },
        { value: "One", label: "Connected platform" },
        { value: "Multi", label: "Organization support" },
        { value: "Smart", label: "Inventory insights" },
      ].map((item) => (
        <div
          key={item.label}
          className="rounded-2xl border border-[#D5CEA3]/60 bg-[#E5E5CB]/40 p-6 sm:p-8"
        >
          <h3 className="text-3xl font-extrabold tracking-tight text-[#3C2A21]">
            {item.value}
          </h3>
          <p className="mt-3 text-sm font-medium text-[#81776D]">
            {item.label}
          </p>
        </div>
      ))}
    </div>
  </div>
</section>


{/* CONTACT SECTION */}
<section
  id="contact"
  className="scroll-mt-24 relative overflow-hidden bg-[#F7F6F0] px-5 py-24 sm:px-8 sm:py-28"
>
  {/* Subtle background decoration */}
  <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-[#D5CEA3]/25 blur-[100px]" />
  <div className="pointer-events-none absolute -bottom-32 -left-32 h-80 w-80 rounded-full bg-[#E5E5CB]/60 blur-[100px]" />

  <div className="relative mx-auto grid max-w-7xl gap-14 lg:grid-cols-2 lg:items-center">

    {/* Left content */}
    <div>
      <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#8A735D]">
        <span className="h-px w-7 bg-[#8A735D]" />
        Get in touch
      </span>

      <h2 className="mt-5 max-w-xl text-3xl font-extrabold leading-tight tracking-[-0.045em] text-[#3C2A21] sm:text-5xl">
        Let&apos;s make your business operations simpler.
      </h2>

      <p className="mt-6 max-w-lg text-base leading-8 text-[#746B62]">
        Have questions about StockPilot 360? Want to learn more about
        the platform or share your feedback? We&apos;re always happy to hear
        from you.
      </p>

      <div className="mt-9 flex items-center gap-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E5E5CB] text-[#3C2A21]">
          <Mail size={21} />
        </div>

        <div>
          <p className="text-xs font-medium text-[#A39A7A]">
            Email inquiries
          </p>
          <p className="mt-1 text-sm font-semibold text-[#3C2A21]">
            Get in touch with our team
          </p>
        </div>
      </div>
    </div>

    {/* Contact card */}
    <div className="relative rounded-[24px] border border-[#D5CEA3]/60 bg-[#FAFAF6] p-7 shadow-[0_20px_60px_rgba(60,42,33,0.07)] sm:p-10">

      <div className="absolute right-7 top-7 h-20 w-20 rounded-full bg-[#E5E5CB]/60 blur-2xl" />

      <div className="relative">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#3C2A21] text-[#E5E5CB] shadow-lg shadow-[#3C2A21]/10">
          <Mail size={24} strokeWidth={1.7} />
        </div>

        <h3 className="mt-7 text-2xl font-bold tracking-tight text-[#3C2A21]">
          We&apos;d love to hear from you.
        </h3>

        <p className="mt-3 max-w-sm text-sm leading-7 text-[#81776D]">
          Whether you have a question, a suggestion or simply want to
          explore what StockPilot 360 can do for your business, drop us
          a message.
        </p>

        <a
          href="mailto:your-email@example.com"
          className="group mt-8 inline-flex items-center gap-2 rounded-xl bg-[#3C2A21] px-6 py-3.5 text-sm font-semibold text-[#FAFAF6] shadow-md shadow-[#3C2A21]/10 transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#5A4031] hover:shadow-lg"
        >
          Contact Us
          <ArrowUpRight
            size={16}
            className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          />
        </a>
      </div>
    </div>
  </div>
</section>


      <Footer />
    </div>
  );
};

export default MarketingHomePage;
