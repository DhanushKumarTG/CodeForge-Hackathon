import { CalendarCheck, FileText, MonitorPlay, UserPlus } from "lucide-react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { useRef, useState, type ReactNode } from "react";

import { EASE, Reveal } from "@/components/motion/Reveal";
import { SectionHeading } from "@/components/motion/SectionHeading";
import { PlayToggle } from "@/components/ui/play-toggle";
import { ProductScreen } from "@/components/visuals/ProductScreen";
import { useSteps } from "@/hooks/use-steps";
import { cn } from "@/lib/utils";

const STEPS: { icon: typeof CalendarCheck; title: string; body: string; stage: () => ReactNode }[] =
  [
    {
      icon: CalendarCheck,
      title: "Ask for a demo",
      body: "Start one now, or book a time with a team member. MetaMate checks calendars and picks who is free.",
      stage: () => <RequestStage />,
    },
    {
      icon: MonitorPlay,
      title: "See the real product",
      body: "MetaMate logs in with a demo account, shares its screen and shows the answer to each question on screen.",
      stage: () => <ProductScreen state={{ filtered: true, spot: "filter" }} />,
    },
    {
      icon: UserPlus,
      title: "A person joins when it counts",
      body: "When a question needs a person, MetaMate asks first. After a yes, the right teammate joins with a brief.",
      stage: () => <JoinStage />,
    },
    {
      icon: FileText,
      title: "A report after every call",
      body: "The seller gets what was shown, what was asked and which blockers came up, with the moment each was said.",
      stage: () => <ReportStage />,
    },
  ];

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl border border-border bg-background p-5 md:p-7", className)}>
      {children}
    </div>
  );
}

function RequestStage() {
  return (
    <Panel className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-primary bg-elevated p-5">
        <p className="text-sm font-medium">Demo now</p>
        <p className="mt-1 text-sm text-muted-foreground">MetaMate joins in seconds.</p>
        <span className="mt-6 inline-flex rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
          Start the call
        </span>
      </div>
      <div className="rounded-xl border border-border bg-surface p-5">
        <p className="text-sm font-medium">Book with a team member</p>
        <ul className="mt-3 space-y-1.5 font-mono text-xs text-muted-foreground">
          <li>Thu 10:00 · Product lead</li>
          <li className="text-foreground">Thu 14:30 · Sales lead</li>
          <li>Fri 11:00 · Product lead</li>
        </ul>
      </div>
    </Panel>
  );
}

function JoinStage() {
  return (
    <Panel className="space-y-3">
      <p className="rounded-xl border border-border bg-surface px-4 py-3 text-[15px]">
        <span className="text-muted-foreground">MetaMate: </span>Shall I bring in our product lead?
      </p>
      <p className="ml-auto w-fit rounded-xl bg-foreground px-4 py-3 text-[15px] text-background">
        Yes, please.
      </p>
      <div className="rounded-xl border border-primary bg-elevated px-4 py-3">
        <p className="font-mono text-xs tracking-widest text-primary uppercase">
          Brief for the product lead
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Priya, Acme Dispatch. Needs manager approval before a task is marked done. Says it blocks
          the purchase.
        </p>
      </div>
    </Panel>
  );
}

function ReportStage() {
  const rows = [
    ["Shown", "Team filter, task panel"],
    ["Asked", "Manager approval before completion"],
    ["Blocker", "B-101 · at 00:04:12"],
    ["Next step", "Product lead joined the call"],
  ];
  return (
    <Panel>
      <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">
        Call report · Acme Dispatch
      </p>
      <dl className="mt-4 divide-y divide-border">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2.5 text-sm">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-right">{v}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const inView = useInView(ref, { amount: 0.4 });
  const [playing, setPlaying] = useState(true);
  const [step, setStep] = useSteps(STEPS.length, () => 4200, {
    active: inView && playing && !reduced,
    loop: true,
  });
  const current = STEPS[step] ?? STEPS[0]!;

  return (
    <section id="how-it-works" className="border-t border-border py-24 md:py-36">
      <div className="mx-auto max-w-[1400px] px-5 md:px-8">
        <SectionHeading
          index="01"
          label="How it works"
          lines={["A demo when they ask.", "A person when it counts."]}
        >
          Prospects don't wait for a slot on someone's calendar. Your team only joins the calls that
          need them.
        </SectionHeading>

        <Reveal className="mt-14">
          <div
            ref={ref}
            className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10"
          >
            <div>
              <ol className="space-y-1">
                {STEPS.map((s, i) => (
                  <li key={s.title}>
                    <button
                      type="button"
                      aria-current={i === step ? "step" : undefined}
                      onClick={() => {
                        setStep(i);
                        setPlaying(false);
                      }}
                      className={cn(
                        "group flex w-full gap-4 rounded-2xl p-4 text-left transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        i === step ? "bg-surface" : "hover:bg-surface/60",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-9 shrink-0 place-items-center rounded-full border transition-colors duration-300",
                          i === step
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border text-muted-foreground",
                        )}
                      >
                        <s.icon aria-hidden className="size-4" />
                      </span>
                      <span>
                        <span className="block text-lg font-medium tracking-tight">{s.title}</span>
                        <span
                          className={cn(
                            "mt-1 block leading-relaxed text-muted-foreground transition-opacity duration-300",
                            i === step || reduced ? "opacity-100" : "opacity-50",
                          )}
                        >
                          {s.body}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              {reduced ? null : (
                <div className="mt-4 pl-4">
                  <PlayToggle
                    done={false}
                    playing={playing}
                    onClick={() => setPlaying((p) => !p)}
                    label="the steps"
                  />
                </div>
              )}
            </div>

            <div className="grid min-h-[340px] place-items-center rounded-3xl border border-border bg-surface p-4 md:p-8">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={step}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.45, ease: EASE }}
                  className="w-full"
                >
                  {current.stage()}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
