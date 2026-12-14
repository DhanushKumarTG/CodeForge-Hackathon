import { createFileRoute } from "@tanstack/react-router";

import { MarketingLanding } from "@/components/marketing/MarketingLanding";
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
  return <MarketingLanding />;
}
