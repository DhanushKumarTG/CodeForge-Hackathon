import {
  BarChart3,
  Check,
  LayoutGrid,
  ListChecks,
  Search,
  Settings,
  SlidersHorizontal,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

import { cn } from "@/lib/utils";

export type Spot = "filter" | "task" | "complete" | null;
export type ScreenState = { filtered?: boolean; task?: boolean; spot?: Spot };

type Task = { title: string; team: string; dot: string; focus?: boolean };

const COLUMNS: { name: string; tasks: Task[] }[] = [
  {
    name: "To do",
    tasks: [
      { title: "Reroute van 12", team: "Dispatch", dot: "bg-violet" },
      { title: "Quote for Kite Logistics", team: "Sales", dot: "bg-orange" },
      { title: "Load bay safety check", team: "Dispatch", dot: "bg-pink" },
    ],
  },
  {
    name: "In progress",
    tasks: [
      { title: "Deliver to Whitefield depot", team: "Dispatch", dot: "bg-blue", focus: true },
      { title: "Supplier invoice", team: "Finance", dot: "bg-orange" },
    ],
  },
  {
    name: "Done",
    tasks: [
      { title: "Morning crew briefing", team: "Dispatch", dot: "bg-violet" },
      { title: "Onboard two drivers", team: "Ops", dot: "bg-pink" },
    ],
  },
];

const NAV = [
  { label: "Board", icon: LayoutGrid },
  { label: "My tasks", icon: ListChecks },
  { label: "Reports", icon: BarChart3 },
  { label: "Settings", icon: Settings },
];

// Where the presenter's cursor rests for each highlighted element, in % of the screen.
const CURSOR: Record<Exclude<Spot, null> | "idle", { left: string; top: string }> = {
  idle: { left: "78%", top: "82%" },
  filter: { left: "50%", top: "13%" },
  task: { left: "60%", top: "36%" },
  complete: { left: "86%", top: "80%" },
};

const spring = { type: "spring", stiffness: 140, damping: 22 } as const;

/** The fictional TaskNest app that MetaMate demos, drawn in code and sized in cqw. */
export function ProductScreen({ state, className }: { state: ScreenState; className?: string }) {
  const { filtered = false, task = false, spot = null } = state;
  const ring = (on: boolean) =>
    on ? "ring-[0.3cqw] ring-primary ring-offset-[0.4cqw] ring-offset-background" : "";

  return (
    <div
      aria-hidden
      className={cn(
        "@container relative aspect-[16/10] w-full overflow-hidden bg-background text-foreground select-none",
        className,
      )}
    >
      <div className="flex h-full">
        <div className="flex w-[17cqw] shrink-0 flex-col gap-[0.6cqw] border-r border-border bg-surface p-[1.6cqw]">
          <p className="mb-[1.4cqw] flex items-center gap-[0.8cqw] text-[1.7cqw] font-semibold tracking-tight">
            <span className="grid size-[2.4cqw] place-items-center rounded-[0.5cqw] bg-primary text-[1.3cqw] text-primary-foreground">
              T
            </span>
            TaskNest
          </p>
          {NAV.map(({ label, icon: Icon }, i) => (
            <p
              key={label}
              className={cn(
                "flex items-center gap-[0.8cqw] rounded-[0.6cqw] px-[0.8cqw] py-[0.6cqw] text-[1.3cqw]",
                i === 0 ? "bg-elevated text-foreground" : "text-muted-foreground",
              )}
            >
              <Icon className="size-[1.5cqw]" />
              {label}
            </p>
          ))}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-[1.6cqw] p-[2cqw]">
          <div className="flex items-center gap-[1cqw]">
            <p className="mr-auto text-[2.2cqw] font-medium tracking-tight">Board</p>
            <p
              className={cn(
                "flex items-center gap-[0.6cqw] rounded-full border px-[1.1cqw] py-[0.5cqw] text-[1.25cqw] transition-colors duration-500",
                filtered ? "border-primary text-foreground" : "border-border text-muted-foreground",
                ring(spot === "filter"),
              )}
            >
              <SlidersHorizontal className="size-[1.3cqw]" />
              Team: {filtered ? "Dispatch" : "All"}
            </p>
            <p className="flex w-[16cqw] items-center gap-[0.6cqw] rounded-full border border-border px-[1.1cqw] py-[0.5cqw] text-[1.25cqw] text-muted-foreground">
              <Search className="size-[1.3cqw]" />
              Search
            </p>
          </div>

          <div className="grid flex-1 grid-cols-3 gap-[1.2cqw]">
            {COLUMNS.map((col) => {
              const tasks = filtered ? col.tasks.filter((t) => t.team === "Dispatch") : col.tasks;
              return (
                <div
                  key={col.name}
                  className="flex flex-col gap-[0.9cqw] rounded-[1cqw] bg-surface p-[1cqw]"
                >
                  <p className="flex justify-between text-[1.2cqw] text-muted-foreground">
                    {col.name}
                    <span className="tabular-nums">{tasks.length}</span>
                  </p>
                  <AnimatePresence initial={false} mode="popLayout">
                    {tasks.map((t) => (
                      <motion.div
                        key={t.title}
                        layout
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ duration: 0.35 }}
                        className={cn(
                          "rounded-[0.8cqw] border border-border bg-elevated p-[1cqw] transition-shadow duration-500",
                          t.focus && ring(spot === "task" || task),
                        )}
                      >
                        <p className="text-[1.3cqw] leading-tight">{t.title}</p>
                        <p className="mt-[0.8cqw] flex items-center justify-between text-[1.05cqw] text-muted-foreground">
                          {t.team}
                          <span className={cn("size-[1.5cqw] rounded-full", t.dot)} />
                        </p>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {task ? (
          <motion.div
            key="panel"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-y-0 right-0 flex w-[38cqw] flex-col gap-[1.4cqw] border-l border-border bg-surface p-[2cqw] shadow-[-1cqw_0_3cqw_-1cqw_var(--color-background)]"
          >
            <p className="text-[1.1cqw] text-muted-foreground">In progress · Dispatch</p>
            <p className="text-[2cqw] leading-tight font-medium tracking-tight">
              Deliver to Whitefield depot
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-[1.4cqw] gap-y-[0.7cqw] text-[1.2cqw]">
              <dt className="text-muted-foreground">Assignee</dt>
              <dd>Crew 4</dd>
              <dt className="text-muted-foreground">Due</dt>
              <dd>Today, 17:00</dd>
            </dl>
            <ul className="space-y-[0.7cqw] text-[1.2cqw]">
              {["Load pallets", "Driver checklist", "Proof of delivery"].map((s, i) => (
                <li key={s} className="flex items-center gap-[0.8cqw]">
                  <span
                    className={cn(
                      "grid size-[1.6cqw] place-items-center rounded-[0.4cqw] border",
                      i < 2 ? "border-primary bg-primary text-primary-foreground" : "border-border",
                    )}
                  >
                    {i < 2 ? <Check className="size-[1.1cqw]" /> : null}
                  </span>
                  {s}
                </li>
              ))}
            </ul>
            <p
              className={cn(
                "mt-auto rounded-full bg-primary py-[0.9cqw] text-center text-[1.3cqw] font-medium text-primary-foreground",
                ring(spot === "complete"),
              )}
            >
              Complete task
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <motion.svg
        viewBox="0 0 24 24"
        className="absolute z-10 size-[2.8cqw] drop-shadow-[0_0.3cqw_0.6cqw_var(--color-background)]"
        initial={false}
        animate={CURSOR[spot ?? "idle"]}
        transition={spring}
      >
        <path
          d="M4 2l16 9.5-7 1.6L9.5 21z"
          className="fill-foreground stroke-background"
          strokeWidth={1.5}
        />
      </motion.svg>
    </div>
  );
}
