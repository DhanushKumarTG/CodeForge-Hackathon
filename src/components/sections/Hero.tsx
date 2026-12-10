import { motion, useInView, useReducedMotion } from "motion/react";
import { useRef } from "react";

import { EASE } from "@/components/motion/Reveal";
import { TextReveal } from "@/components/motion/TextReveal";
import { Cta } from "@/components/ui/cta";
import { CallWindow, type Speaker } from "@/components/visuals/CallWindow";
import type { ScreenState } from "@/components/visuals/ProductScreen";
import { useSteps } from "@/hooks/use-steps";
import { APP_URL } from "@/lib/site";

const LOOP: { state: ScreenState; speaker: Speaker; caption: string; joining?: boolean }[] = [
  {
    state: {},
    speaker: "agent",
    caption: "Hi Priya, I'm MetaMate, an AI assistant. Let's look at TaskNest together.",
  },
  {
    state: { filtered: true, spot: "filter" },
    speaker: "agent",
    caption: "Here's your board, filtered to the Dispatch team.",
  },
  {
    state: { filtered: true, task: true, spot: "complete" },
    speaker: "prospect",
    caption: "Can a manager approve this before it's done?",
  },
  {
    state: { filtered: true, task: true, spot: "complete" },
    speaker: "agent",
    caption: "Not today. Shall I bring in our product lead?",
  },
  {
    state: { filtered: true, task: true },
    speaker: "agent",
    caption: "Our product lead is joining now.",
    joining: true,
  },
];

function LiveCall() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const inView = useInView(ref, { amount: 0.3 });
  const [step] = useSteps(LOOP.length, (s) => (s === LOOP.length - 1 ? 4200 : 3200), {
    active: inView && !reduced,
    loop: true,
  });
  const frame = LOOP[reduced ? LOOP.length - 1 : step] ?? LOOP[0]!;

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 32, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: 0.3, duration: 0.9, ease: EASE }}
      className="shadow-[0_40px_80px_-40px_var(--color-background)]"
    >
      <CallWindow {...frame} />
      <p className="sr-only">
        Example call: MetaMate introduces itself as an AI, filters the TaskNest board for Priya, and
        brings in a product lead when Priya asks about manager approvals.
      </p>
    </motion.div>
  );
}

export function Hero() {
  return (
    <section id="top" className="relative overflow-hidden pt-28 pb-16 lg:min-h-svh lg:pt-36">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(var(--color-border)_1px,transparent_1px),linear-gradient(90deg,var(--color-border)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_70%_30%,black,transparent_65%)] bg-[size:72px_72px] opacity-40"
      />
      <div className="relative mx-auto grid max-w-[1400px] items-center gap-12 px-5 md:px-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14">
        <div>
          <h1 className="text-[12vw] leading-[0.92] font-medium tracking-[-0.04em] sm:text-7xl lg:text-[clamp(3.6rem,5.4vw,6rem)]">
            <TextReveal
              immediate
              delay={0.1}
              lines={[
                "Your product demo,",
                <>
                  <span className="text-primary italic">live</span> in seconds.
                </>,
              ]}
            />
          </h1>
          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45, duration: 0.7, ease: EASE }}
            className="mt-8 max-w-lg text-lg leading-relaxed text-muted-foreground md:text-xl"
          >
            MetaMate joins a video call, logs in to your real product and walks prospects through
            it, at any hour. When a question needs a person, it brings the right one in.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6, duration: 0.7, ease: EASE }}
            className="mt-9 flex flex-wrap items-center gap-3"
          >
            <Cta href={APP_URL} size="lg" arrow>
              See a live demo
            </Cta>
            <Cta href="#how-it-works" size="lg" variant="outline">
              How it works
            </Cta>
          </motion.div>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.9, duration: 0.6 }}
            className="mt-5 text-sm text-muted-foreground"
          >
            Free during early access.
          </motion.p>
        </div>
        <LiveCall />
      </div>
    </section>
  );
}
