import { CalendarCheck, Check, Mail } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { EASE, Reveal } from "@/components/motion/Reveal";
import { SectionHeading } from "@/components/motion/SectionHeading";
import { Segment } from "@/components/ui/segment";
import { cn } from "@/lib/utils";

const MODES = ["Someone's free", "Nobody's free"] as const;
type Mode = (typeof MODES)[number];

const ROUTES = [
  { topic: "Pricing and terms", person: "Sales lead" },
  { topic: "A missing feature", person: "Product lead", active: true },
  { topic: "Integrations", person: "Business analyst" },
  { topic: "An existing account", person: "Account manager" },
];

const SLOTS = [
  { time: "Thu 10:00", who: "Product lead", state: "Busy" },
  { time: "Thu 14:30", who: "Product lead", state: "Booked" },
  { time: "Fri 11:00", who: "Product lead", state: "Free" },
] as const;

function FreeState() {
  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-primary bg-elevated p-5">
        <p className="font-mono text-xs tracking-widest text-primary uppercase">
          Brief · sent to the product lead
        </p>
        <dl className="mt-4 space-y-2.5 text-sm">
          {[
            ["Prospect", "Priya, Acme Dispatch"],
            ["Asked", "Can a manager approve a task before it's done?"],
            ["Said", "\u201cWe can't proceed without it.\u201d"],
            ["Shown so far", "Team filter, task panel"],
          ].map(([k, v]) => (
            <div key={k} className="grid grid-cols-[7.5rem_1fr] gap-3">
              <dt className="text-muted-foreground">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-5 py-4 text-sm">
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
          <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
        </span>
        Product lead is joining the call
      </p>
    </div>
  );
}

function BusyState() {
  return (
    <div className="space-y-3">
      <ul aria-label="Product lead's calendar" className="space-y-2">
        {SLOTS.map((s) => (
          <li
            key={s.time}
            className={cn(
              "flex items-center justify-between rounded-2xl border px-5 py-4 text-sm",
              s.state === "Booked" ? "border-primary bg-elevated" : "border-border bg-surface",
              s.state === "Busy" && "text-muted-foreground",
            )}
          >
            <span className="font-mono">{s.time}</span>
            <span>{s.who}</span>
            <span
              className={cn(
                "flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs",
                s.state === "Booked"
                  ? "bg-primary text-primary-foreground"
                  : "border border-border",
              )}
            >
              {s.state === "Booked" ? <Check aria-hidden className="size-3" /> : null}
              {s.state}
            </span>
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-5 py-4 text-sm">
        <Mail aria-hidden className="size-4 text-primary" />
        Invite sent to Priya, with the join link and the brief.
      </p>
    </div>
  );
}

export function Handoff() {
  const [mode, setMode] = useState<Mode>(MODES[0]);

  return (
    <section id="handoff" className="border-t border-border py-24 md:py-36">
      <div className="mx-auto max-w-[1400px] px-5 md:px-8">
        <SectionHeading
          index="03"
          label="Handoff"
          lines={[
            "It asks first.",
            <>
              Then it brings in the <span className="text-primary italic">right</span> person.
            </>,
          ]}
        >
          MetaMate never pulls someone in unannounced. Once the prospect says yes, it routes by
          topic and checks who is free. If nobody is, it books the next slot.
        </SectionHeading>

        <Reveal className="mt-14">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
            <div>
              <h3 className="font-mono text-xs tracking-widest text-muted-foreground uppercase">
                Who joins, by topic
              </h3>
              <ul className="mt-4 divide-y divide-border border-y border-border">
                {ROUTES.map((r) => (
                  <li key={r.topic} className="flex items-center justify-between gap-4 py-4">
                    <span className={r.active ? "text-foreground" : "text-muted-foreground"}>
                      {r.topic}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-3 py-1 text-sm",
                        r.active ? "bg-primary text-primary-foreground" : "border border-border",
                      )}
                    >
                      {r.person}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
                <CalendarCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
                Free or busy comes from each teammate's calendar.
              </p>
            </div>

            <div className="rounded-3xl border border-border bg-surface p-4 md:p-8">
              <Segment
                label="Is the product lead free?"
                options={MODES}
                value={mode}
                onChange={setMode}
              />
              <div className="mt-6" aria-live="polite">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={mode}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.4, ease: EASE }}
                  >
                    {mode === MODES[0] ? <FreeState /> : <BusyState />}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
