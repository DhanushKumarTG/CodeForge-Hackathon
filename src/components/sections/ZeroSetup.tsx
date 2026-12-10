import { Clock, Globe, KeyRound } from "lucide-react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { useRef } from "react";

import { Reveal } from "@/components/motion/Reveal";
import { SectionHeading } from "@/components/motion/SectionHeading";
import { PlayToggle } from "@/components/ui/play-toggle";
import { useSteps } from "@/hooks/use-steps";
import { cn } from "@/lib/utils";

const URL = "app.tasknest.example";
// Page map: x and y are percentages of the map area; the first node is the root.
const PAGES = [
  { name: "Login", x: 50, y: 12 },
  { name: "Board", x: 50, y: 42 },
  { name: "Team filter", x: 16, y: 62 },
  { name: "Task panel", x: 84, y: 62 },
  { name: "Reports", x: 22, y: 88 },
  { name: "Members", x: 50, y: 74 },
  { name: "Settings", x: 78, y: 88 },
];
const PARENT = [null, 0, 1, 1, 1, 1, 5] as const;

const NOTES = [
  { icon: Globe, text: "Public pages, or a demo account you add." },
  { icon: KeyRound, text: "Logins are encrypted and never sent to the AI." },
  { icon: Clock, text: "Learning is time-boxed, then it stops." },
];

export function ZeroSetup() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const inView = useInView(ref, { amount: 0.4 });
  const total = URL.length + PAGES.length;
  const [step, setStep, done] = useSteps(total + 1, (s) => (s < URL.length ? 70 : 650), {
    active: inView && !reduced,
  });
  const at = reduced ? total : step;
  const typed = URL.slice(0, Math.min(at, URL.length));
  const seen = Math.max(0, at - URL.length);

  return (
    <section id="learn" className="border-t border-border py-24 md:py-36">
      <div className="mx-auto max-w-[1400px] px-5 md:px-8">
        <SectionHeading
          index="04"
          label="Zero setup"
          lines={[
            "Give it a URL.",
            <>
              It <span className="text-primary italic">learns</span> the product.
            </>,
          ]}
        >
          MetaMate explores your product and maps its pages before the first call. No scripts to
          write, no tour to record.
        </SectionHeading>

        <Reveal className="mt-14">
          <div ref={ref} className="rounded-3xl border border-border bg-surface p-4 md:p-8">
            <div className="flex flex-wrap items-center gap-3">
              <p className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-border bg-background px-4 py-2.5 font-mono text-sm">
                <Globe aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">
                  https://{typed}
                  {!reduced && typed.length < URL.length ? (
                    <span
                      aria-hidden
                      className="ml-px inline-block h-4 w-px translate-y-0.5 animate-pulse bg-primary"
                    />
                  ) : null}
                </span>
              </p>
              <p className="font-mono text-sm tabular-nums" aria-live="polite">
                <span className="text-primary">{seen}</span>
                <span className="text-muted-foreground"> / {PAGES.length} pages observed</span>
              </p>
              {!reduced && done ? (
                <PlayToggle done playing={false} label="the map" onClick={() => setStep(0)} />
              ) : null}
            </div>

            <div aria-hidden className="relative mt-6 aspect-[16/9] w-full md:aspect-[21/8]">
              <svg
                className="absolute inset-0 size-full"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                {PAGES.map((p, i) => {
                  const parent = PARENT[i];
                  if (parent == null) return null;
                  const from = PAGES[parent]!;
                  return (
                    <motion.line
                      key={p.name}
                      x1={from.x}
                      y1={from.y}
                      x2={p.x}
                      y2={p.y}
                      vectorEffect="non-scaling-stroke"
                      className="stroke-border"
                      strokeWidth={1.5}
                      initial={false}
                      animate={{ pathLength: i < seen ? 1 : 0, opacity: i < seen ? 1 : 0 }}
                      transition={{ duration: 0.5 }}
                    />
                  );
                })}
              </svg>
              {PAGES.map((p, i) => (
                <motion.span
                  key={p.name}
                  initial={false}
                  animate={{ opacity: i < seen ? 1 : 0, scale: i < seen ? 1 : 0.7 }}
                  transition={{ type: "spring", stiffness: 260, damping: 22 }}
                  style={{ left: `${p.x}%`, top: `${p.y}%` }}
                  className={cn(
                    "absolute -translate-x-1/2 -translate-y-1/2 rounded-full border px-3 py-1.5 text-xs whitespace-nowrap md:text-sm",
                    i === seen - 1
                      ? "border-primary bg-elevated text-foreground"
                      : "border-border bg-background",
                  )}
                >
                  {p.name}
                </motion.span>
              ))}
            </div>
            <p className="sr-only">
              Example: MetaMate maps {PAGES.length} pages of TaskNest:{" "}
              {PAGES.map((p) => p.name).join(", ")}.
            </p>
          </div>
        </Reveal>

        <ul className="mt-8 grid gap-x-10 gap-y-4 md:grid-cols-3">
          {NOTES.map((n) => (
            <li key={n.text} className="flex items-start gap-3 text-muted-foreground">
              <n.icon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
              {n.text}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
