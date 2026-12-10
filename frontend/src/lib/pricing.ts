import { CONTACT_EMAIL } from "./site";

// MetaMate is free while in early access. No paid plan or usage limit has been set yet.
export const EARLY_ACCESS = {
  name: "Early access",
  price: 0,
  currency: "USD",
  href: `mailto:${CONTACT_EMAIL}?subject=MetaMate%20early%20access`,
  features: [
    "Live demos on a video call, at any hour",
    "Logs in to your real product with a demo account",
    "Learns your product from a URL",
    "Checks your team's calendars and books the right person",
    "A teammate joins with a brief, after the prospect says yes",
    "A report after every call, plus the blocker board",
  ],
} as const;
