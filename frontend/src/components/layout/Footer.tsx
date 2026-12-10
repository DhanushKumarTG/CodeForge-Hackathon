import {
  APP_URL,
  SIGNUP_URL,
  BRAND,
  CONTACT_EMAIL,
  LEGAL_LINKS,
  NAV_LINKS,
  SLOGAN,
  SOCIAL_LINKS,
} from "@/lib/site";

import { Logo } from "./Navbar";

function Column({
  title,
  links,
}: {
  title: string;
  links: readonly { label: string; href: string }[];
}) {
  return (
    <div>
      <h3 className="mb-4 font-mono text-xs tracking-widest text-muted-foreground uppercase">
        {title}
      </h3>
      <ul className="space-y-2.5">
        {links.map((l) => (
          <li key={l.label}>
            <a
              href={l.href}
              {...(l.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}
              className="text-sm text-foreground/85 transition-colors duration-300 hover:text-primary"
            >
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Footer() {
  return (
    <footer id="contact" className="border-t border-border bg-surface">
      <div className="mx-auto max-w-[1400px] px-5 py-16 md:px-8 md:py-20">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div>
            <Logo />
            <p className="mt-5 max-w-sm leading-relaxed text-muted-foreground">
              {SLOGAN} {BRAND} gives prospects a live demo of your real product, and brings in your
              team when it counts.
            </p>
            <p className="mt-8 font-mono text-xs tracking-widest text-muted-foreground uppercase">
              Contact
            </p>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="mt-2 inline-block text-2xl font-medium tracking-tight transition-colors duration-300 hover:text-primary md:text-3xl"
            >
              {CONTACT_EMAIL}
            </a>
          </div>
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            <Column
              title="Product"
              links={[
                ...NAV_LINKS,
                { label: "See a live demo", href: APP_URL },
                { label: "Create a workspace", href: SIGNUP_URL },
              ]}
            />
            <Column title="Social" links={SOCIAL_LINKS} />
            <Column title="Legal" links={LEGAL_LINKS} />
          </div>
        </div>
        <div className="mt-16 flex flex-col gap-2 border-t border-border pt-6 text-sm text-muted-foreground sm:flex-row sm:justify-between">
          <p>
            © {new Date().getFullYear()} {BRAND}
          </p>
          <p>{SLOGAN}</p>
        </div>
      </div>
    </footer>
  );
}
