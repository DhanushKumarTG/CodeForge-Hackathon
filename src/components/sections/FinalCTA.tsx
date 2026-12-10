import { useInView } from "motion/react";
import { useRef } from "react";

import { Reveal } from "@/components/motion/Reveal";
import { TextReveal } from "@/components/motion/TextReveal";
import { Cta } from "@/components/ui/cta";
import { APP_URL, CONTACT_EMAIL } from "@/lib/site";
import { cn } from "@/lib/utils";

// Questions a prospect might ask on a demo call, drifting behind the headline.
const ROWS = [
  [
    "Can I see only my team's work?",
    "Does it work on mobile?",
    "How do approvals work?",
    "Can I export a report?",
    "Who can see my tasks?",
    "Is there an API?",
  ],
  [
    "What does it cost for 40 users?",
    "Can it connect to our ERP?",
    "Show me the reports page.",
    "How do I invite my crew?",
    "Can a task repeat weekly?",
    "Where is my data stored?",
  ],
  [
    "Can a manager sign off first?",
    "Does it support single sign-on?",
    "How fast can we start?",
    "Can I talk to a person?",
    "What happens to overdue tasks?",
    "Can I filter by depot?",
  ],
];

export function FinalCTA() {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { margin: "200px 0px" });

  return (
    <section ref={ref} className="relative overflow-hidden border-t border-border py-32 md:py-48">
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 flex -rotate-3 scale-110 flex-col justify-center gap-6 opacity-50 [mask-image:radial-gradient(ellipse_at_center,transparent_20%,black_75%)]",
          !inView && "anim-paused",
        )}
      >
        {ROWS.map((row, r) => (
          <div
            key={r}
            className="flex w-max gap-4 pr-4"
            style={{
              animation: `marquee-x ${56 + r * 12}s linear infinite ${r % 2 ? "reverse" : "normal"}`,
            }}
          >
            {[...row, ...row].map((q, k) => (
              <span
                key={k}
                className={cn(
                  "shrink-0 rounded-full border px-5 py-3 text-base md:text-lg",
                  (k + r) % 5 === 0
                    ? "border-primary/60 text-primary"
                    : "border-border text-muted-foreground",
                )}
              >
                {q}
              </span>
            ))}
          </div>
        ))}
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-background/55" />

      <div className="relative mx-auto max-w-[1400px] px-5 text-center md:px-8">
        <h2 className="text-[clamp(2.8rem,8vw,7.5rem)] leading-[0.92] font-medium tracking-[-0.045em]">
          <TextReveal
            lines={[
              "Your next demo",
              <>
                can start <span className="text-primary italic">now</span>.
              </>,
            ]}
          />
        </h2>
        <Reveal delay={0.2}>
          <p className="mx-auto mt-8 max-w-md text-lg text-muted-foreground md:text-xl">
            Whatever they ask, MetaMate shows them. Your team steps in when it counts.
          </p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Cta href={APP_URL} size="lg" arrow>
              See a live demo
            </Cta>
            <Cta
              href={`mailto:${CONTACT_EMAIL}`}
              size="lg"
              variant="outline"
              className="bg-background/60 backdrop-blur"
            >
              Talk to the team
            </Cta>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
