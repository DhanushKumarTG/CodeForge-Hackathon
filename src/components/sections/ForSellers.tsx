import { AnimatePresence, motion } from "motion/react";
import { useState, type ReactNode } from "react";

import { EASE, Reveal } from "@/components/motion/Reveal";
import { SectionHeading } from "@/components/motion/SectionHeading";
import { Segment } from "@/components/ui/segment";
import { distinctPipeline, formatMoney, GROUPS, OPPORTUNITIES, type Tally } from "@/lib/sample";
import { cn } from "@/lib/utils";

const TABS = ["Board", "Feedback", "Follow-up"] as const;
type Tab = (typeof TABS)[number];

const INTRO: Record<Tab, string> = {
  Board:
    "Every blocker a prospect confirms, with their words, the moment they said it and who owns the next step.",
  Feedback:
    "Blockers grouped into requirements, with the open pipeline behind each. A deal is never counted twice.",
  "Follow-up":
    "When a release fixes a blocker, MetaMate drafts the follow-up. The owner approves it before anything goes out.",
};

function Label({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn("font-mono text-xs tracking-widest text-muted-foreground uppercase", className)}
    >
      {children}
    </p>
  );
}

function money(t: Tally) {
  const parts = Object.entries(t.totals).map(([c, a]) => formatMoney(a, c));
  return parts.length ? parts.join(" + ") : "—";
}

function Board() {
  return (
    <div className="space-y-3">
      <article className="rounded-2xl border border-primary bg-elevated p-5 md:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm text-primary">B-101</span>
          <h4 className="font-medium">Approval before task completion</h4>
          <span className="ml-auto rounded-full bg-primary px-2.5 py-0.5 text-xs text-primary-foreground">
            Confirmed
          </span>
        </div>
        <blockquote className="mt-4 text-xl tracking-tight">
          “We can't proceed without it.”
        </blockquote>
        <dl className="mt-5 grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
          {[
            ["Said by", "Priya, Acme Dispatch"],
            ["At", "00:04:12"],
            ["Owner", "Product lead"],
            ["Deal", "O-101"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="mt-0.5 font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </article>
      <article className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-border px-5 py-4 text-sm">
        <span className="font-mono text-muted-foreground">Candidate</span>
        <span>ERP integration · Kite Logistics</span>
        <span className="ml-auto text-muted-foreground">Mentioned, not confirmed as a blocker</span>
      </article>
    </div>
  );
}

function Feedback() {
  const { groups, overall } = distinctPipeline(GROUPS, OPPORTUNITIES);
  const added = groups.reduce((sum, g) => sum + (g.totals["INR"] ?? 0), 0);
  return (
    <div className="space-y-3">
      <ul className="grid gap-3 md:grid-cols-2">
        {groups.map((g) => (
          <li key={g.name} className="rounded-2xl border border-border bg-background p-5">
            <h4 className="font-medium">{g.name}</h4>
            <p className="mt-4 text-3xl font-medium tracking-tight tabular-nums">{money(g)}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {g.deals} open deals{g.missing ? ` · ${g.missing} without an amount` : ""}
            </p>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-primary bg-elevated p-5">
        <div>
          <Label>Open pipeline behind these blockers</Label>
          <p className="mt-2 text-4xl font-medium tracking-tight tabular-nums">{money(overall)}</p>
        </div>
        <p className="max-w-xs text-sm text-muted-foreground">
          {overall.deals} distinct deals. Adding the groups would say {formatMoney(added, "INR")};
          O-101 sits in both. {overall.missing} deal has no amount yet and is not counted as zero.
        </p>
      </div>
    </div>
  );
}

function FollowUp() {
  const steps = [
    { k: "Release", v: "R-7 · Task completion approvals" },
    { k: "Matches", v: "Approval before task completion · Acme Dispatch, Northstar Ops" },
    { k: "Owner", v: "Product lead approved the draft" },
  ];
  return (
    <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <ol className="space-y-2">
        {steps.map((s, i) => (
          <li key={s.k} className="rounded-2xl border border-border bg-background px-5 py-4">
            <Label>
              {i + 1} · {s.k}
            </Label>
            <p className="mt-1.5 text-sm">{s.v}</p>
          </li>
        ))}
      </ol>
      <article className="rounded-2xl border border-border bg-background p-5">
        <div className="flex items-center justify-between">
          <Label>Draft · to Priya</Label>
          <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground">
            Not sent
          </span>
        </div>
        <p className="mt-4 font-medium">Manager approvals are now in TaskNest</p>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Hi Priya, on our call you said approval before completion was essential. It shipped today
          in R-7. Want a short demo of it? Here are three times that work for our product lead.
        </p>
      </article>
    </div>
  );
}

export function ForSellers() {
  const [tab, setTab] = useState<Tab>("Board");

  return (
    <section id="sellers" className="border-t border-border py-24 md:py-36">
      <div className="mx-auto max-w-[1400px] px-5 md:px-8">
        <SectionHeading
          index="05"
          label="For sellers"
          lines={[
            "Every buying blocker",
            <>
              gets a <span className="text-primary italic">next step</span>.
            </>,
          ]}
        >
          What prospects say on a call doesn't vanish into notes. It lands on a board your team
          works from.
        </SectionHeading>

        <Reveal className="mt-14">
          <div className="rounded-3xl border border-border bg-surface p-4 md:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <Segment label="Seller view" options={TABS} value={tab} onChange={setTab} />
              <span className="rounded-full border border-border px-3 py-1 font-mono text-xs tracking-widest text-muted-foreground uppercase">
                Sample data
              </span>
            </div>
            <div className="mt-6" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={tab}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.4, ease: EASE }}
                >
                  <p className="mb-5 max-w-2xl text-muted-foreground">{INTRO[tab]}</p>
                  {tab === "Board" ? <Board /> : tab === "Feedback" ? <Feedback /> : <FollowUp />}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
