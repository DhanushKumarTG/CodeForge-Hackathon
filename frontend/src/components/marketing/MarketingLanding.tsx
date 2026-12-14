import { MotionConfig } from "motion/react";

import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { FinalCTA } from "@/components/sections/FinalCTA";
import { ForSellers } from "@/components/sections/ForSellers";
import { Handoff } from "@/components/sections/Handoff";
import { Hero } from "@/components/sections/Hero";
import { HowItWorks } from "@/components/sections/HowItWorks";
import { LiveDemo } from "@/components/sections/LiveDemo";
import { Pricing } from "@/components/sections/Pricing";
import { ZeroSetup } from "@/components/sections/ZeroSetup";

/** Public marketing site (/) — shared with the jury showcase entry view. */
export function MarketingLanding() {
  return (
    <MotionConfig reducedMotion="user">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <Navbar />
      <main id="main">
        <Hero />
        <HowItWorks />
        <LiveDemo />
        <Handoff />
        <ZeroSetup />
        <ForSellers />
        <Pricing />
        <FinalCTA />
      </main>
      <Footer />
    </MotionConfig>
  );
}