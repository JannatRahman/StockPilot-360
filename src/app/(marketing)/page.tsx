import CoreFeaturesSection from "@/components/landing/CoreFeaturesSection";
import DashboardPreviewSection from "@/components/landing/DashboardPreviewSection";
import HowItWorksSection from "@/components/landing/HowItWorksSection";
import ProblemSolutionSection from "@/components/landing/ProblemSolutionSection";
import Footer from "@/components/marketing/footer";
import Hero from "@/components/marketing/hero";
import Navbar from "@/components/marketing/navbar";

const MarketingHomePage = () => {
  return (
    <div>
      <Navbar />
      <Hero />
      <ProblemSolutionSection/>
      <CoreFeaturesSection/>
      <HowItWorksSection/>
      <DashboardPreviewSection/>
      <Footer />
    </div>
  );
};

export default MarketingHomePage;
