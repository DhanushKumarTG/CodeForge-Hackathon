export const BRAND = "MetaMate";
export const SLOGAN = "Your demo's best teammate.";

// The app lives in this same site. Socials and legal pages are still placeholders.
export const APP_URL = `/demo?workspace=${(import.meta.env["VITE_DEFAULT_WORKSPACE"] as string | undefined) ?? ""}`;
export const SIGNUP_URL = "/signup";
export const SIGNIN_URL = "/login";
export const CONTACT_EMAIL = "hello@example.com";

export const NAV_LINKS = [
  { label: "How it works", href: "#how-it-works" },
  { label: "Live demo", href: "#demo" },
  { label: "Handoff", href: "#handoff" },
  { label: "For sellers", href: "#sellers" },
  { label: "Pricing", href: "#pricing" },
] as const;

export const SOCIAL_LINKS = [
  { label: "X / Twitter", href: "#" },
  { label: "Instagram", href: "#" },
] as const;

export const LEGAL_LINKS = [
  { label: "Terms", href: "#" },
  { label: "Privacy", href: "#" },
  { label: "Cookies", href: "#" },
  { label: "Acceptable use", href: "#" },
] as const;
