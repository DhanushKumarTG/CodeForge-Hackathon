import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { useRef, useState } from "react";

import { Reveal } from "@/components/motion/Reveal";
import { SectionHeading } from "@/components/motion/SectionHeading";
import { PlayToggle } from "@/components/ui/play-toggle";
import { ProductScreen, type ScreenState } from "@/components/visuals/ProductScreen";
import { useSteps } from "@/hooks/use-steps";
import { cn } from "@/lib/utils";

type Line = { from: "agent" | "prospect" | "note"; text: string; screen?: ScreenState };

const SCRIPT: Line[] = [
  {
    from: "agent",
    text: "Hi Priya, I'm MetaMate, an AI assistant for TaskNest. I'll show you the product live.",
  },
  { from: "prospect", text: "We dispatch jobs to field crews. Can I see only my team's work?" },
  {
    from: "agent",
    text: "Here's the board, filtered to Dispatch.",
    screen: { filtered: true, spot: "filter" },
  },
  {
    from: "prospect",
    text: "Can a manager approve a task before it's marked done?",
    screen: { filtered: true, task: true, spot: "task" },
  },
  {
    from: "agent",
    text: "Today anyone on the team can complete a task. There's no approval step yet. Is that essential for you to buy?",
    screen: { filtered: true, task: true, spot: "complete" },
  },
  { from: "prospect", text: "Yes. We can't proceed without it." },
  { from: "note", text: "Blocker noted · Approval before task completion" },
  {
    from: "agent",
    text: "Thanks for telling me. Shall I bring in our product lead to talk it through?",
  },
  { from: "prospect", text: "Yes, please." },
  {
    from: "agent",
    text: "Our product lead is joining now, with a brief of this call.",
    screen: { filtered: true, task: true },
  },
];

/** The screen at line i is the last one any line up to i set. */
function screenAt(i: number): ScreenState {
  for (let k = i; k >= 0; k--) if (SCRIPT[k]?.screen) return SCRIPT[k]!.screen!;
  return {};
}

export function LiveDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const inView = useInView(ref, { amount: 0.4 });
  const [playing, setPlaying] = useState(true);
  const [step, setStep, done] = useSteps(
    SCRIPT.length,
    (s) => (SCRIPT[s + 1]?.from === "agent" ? 2000 : 1500),
    {
      active: inView && playing && !reduced,
    },
  );
  const shown = reduced ? SCRIPT.length - 1 : step;

  return (
    <section id="demo" className="border-t border-border py-24 md:py-36">
      <div className="mx-auto max-w-[1400px] px-5 md:px-8">
        <SectionHeading
          index="02"
          label="Live demo"
          lines={[
            "It shows the answer,",
            <>
              not a <span className="text-primary italic">slide</span> about it.
            </>,
          ]}
        >
          MetaMate says it's an AI, then works in your real product. Each answer is a screen the
          prospect can see, with the part that matters highlighted.
        </SectionHeading>

        <Reveal className="mt-14">
          <div ref={ref} className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="flex h-[560px] flex-col rounded-2xl border border-border bg-surface">
              <div className="flex items-center justify-between border-b border-border px-5 py-3">
                <p className="flex items-center gap-2 font-mono text-xs tracking-widest text-muted-foreground uppercase">
                  <span className="size-1.5 rounded-full bg-destructive" />
                  Call transcript
                </p>
                {reduced ? null : (
                  <PlayToggle
                    done={done}
                    playing={playing}
                    label="the transcript"
                    onClick={() => {
                      if (done) {
                        setStep(0);
                        setPlaying(true);
                      } else setPlaying((p) => !p);
                    }}
                  />
                )}
              </div>
              <div
                role="log"
                aria-label="Example call between MetaMate and Priya"
                className="flex flex-1 flex-col justify-end gap-2.5 overflow-hidden p-5 [mask-image:linear-gradient(to_bottom,transparent,black_4rem)]"
              >
                <AnimatePresence initial={false}>
                  {SCRIPT.slice(0, shown + 1).map((m, i) => (
                    <motion.p
                      key={i}
                      layout
                      initial={{ opacity: 0, y: 16, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ type: "spring", stiffness: 260, damping: 26 }}
                      className={cn(
                        "max-w-[88%] rounded-2xl px-4 py-2.5 text-[15px] leading-snug",
                        m.from === "prospect" &&
                          "self-end rounded-br-md bg-foreground text-background",
                        m.from === "agent" &&
                          "self-start rounded-bl-md border border-border bg-elevated",
                        m.from === "note" &&
                          "self-center rounded-full border border-primary/50 px-3 py-1 font-mono text-xs tracking-wide text-primary",
                      )}
                    >
                      {m.from === "agent" ? <span className="sr-only">MetaMate: </span> : null}
                      {m.from === "prospect" ? <span className="sr-only">Priya: </span> : null}
                      {m.text}
                    </motion.p>
                  ))}
                </AnimatePresence>
              </div>
            </div>

            <div className="flex flex-col justify-center rounded-2xl border border-border bg-surface p-3 md:p-5">
              <ProductScreen state={screenAt(shown)} className="rounded-xl" />
              <p className="mt-3 px-1 font-mono text-xs tracking-widest text-muted-foreground uppercase">
                Shared screen · TaskNest, a sample product
              </p>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
