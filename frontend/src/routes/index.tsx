import { createFileRoute } from "@tanstack/react-router";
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
import { EARLY_ACCESS } from "@/lib/pricing";
import { BRAND, SLOGAN } from "@/lib/site";

const TITLE = `${BRAND} — ${SLOGAN}`;
const DESCRIPTION =
  "MetaMate is an AI demo agent. It joins a video call, logs in to your real product and walks prospects through it at any hour, then brings in the right teammate when a question needs a person.";

const structuredData = [
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: BRAND,
    slogan: SLOGAN,
  },
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: BRAND,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description: DESCRIPTION,
    offers: {
      "@type": "Offer",
      name: EARLY_ACCESS.name,
      price: String(EARLY_ACCESS.price),
      priceCurrency: EARLY_ACCESS.currency,
    },
  },
];

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    scripts: structuredData.map((d) => ({
      type: "application/ld+json",
      children: JSON.stringify(d),
    })),
  }),
  component: Index,
});

function Index() {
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
