import { Check } from "lucide-react";

import { Reveal } from "@/components/motion/Reveal";
import { SectionHeading } from "@/components/motion/SectionHeading";
import { Cta } from "@/components/ui/cta";
import { EARLY_ACCESS } from "@/lib/pricing";

export function Pricing() {
  return (
    <section id="pricing" className="border-t border-border py-24 md:py-36">
      <div className="mx-auto grid max-w-[1400px] gap-12 px-5 md:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:items-end">
        <SectionHeading index="06" label="Pricing" lines={["Free while", "it's early."]}>
          Everything MetaMate does is free during early access. Request access and we'll be in
          touch.
        </SectionHeading>

        <Reveal delay={0.15}>
          <article
            data-testid="plan-early-access"
            className="relative flex flex-col rounded-3xl border border-primary bg-elevated p-7 md:p-8"
          >
            <span
              aria-hidden
              className="pointer-events-none absolute -top-px right-8 left-8 h-px bg-linear-to-r from-transparent via-primary to-transparent"
            />
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-xs tracking-widest text-muted-foreground uppercase">
                {EARLY_ACCESS.name}
              </h3>
              <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">
                Limited time
              </span>
            </div>
            <p className="mt-8 flex items-baseline gap-2">
              <span className="text-6xl font-medium tracking-[-0.04em] tabular-nums">
                ${EARLY_ACCESS.price}
              </span>
              <span className="text-muted-foreground">during early access</span>
            </p>
            <ul className="mt-8 space-y-3 border-t border-border pt-7">
              {EARLY_ACCESS.features.map((f) => (
                <li key={f} className="flex items-start gap-3 text-[15px]">
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                  {f}
                </li>
              ))}
            </ul>
            <Cta href={EARLY_ACCESS.href} size="lg" arrow className="mt-9 w-full">
              Request early access
            </Cta>
          </article>
        </Reveal>
      </div>
    </section>
  );
}
