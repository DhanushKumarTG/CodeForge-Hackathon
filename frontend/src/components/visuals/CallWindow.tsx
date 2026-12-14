import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { ProductScreen, type ScreenState } from "./ProductScreen";

export type Speaker = "agent" | "prospect" | "teammate";

function Bars({ on }: { on: boolean }) {
  return (
    <span className="flex h-[2.2cqw] items-center gap-[0.3cqw]">
      {[0, 1, 2, 3].map((k) => (
        <span
          key={k}
          className={cn(
            "h-full w-[0.4cqw] origin-center rounded-full",
            on ? "bg-primary" : "bg-border",
          )}
          style={
            on
              ? { animation: `wave ${0.6 + k * 0.12}s ease-in-out ${-k * 0.1}s infinite` }
              : { transform: "scaleY(0.35)" }
          }
        />
      ))}
    </span>
  );
}

function Tile({
  children,
  label,
  speaking,
  className,
}: {
  children: ReactNode;
  label: string;
  speaking: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative flex aspect-[4/3] flex-col items-center justify-center gap-[1cqw] rounded-[1.2cqw] border bg-elevated transition-colors duration-500",
        speaking ? "border-primary" : "border-border",
        className,
      )}
    >
      {children}
      <p className="absolute inset-x-[1cqw] bottom-[0.8cqw] flex items-center justify-between gap-[0.6cqw] text-[1.5cqw]">
        <span className="truncate">{label}</span>
        <Bars on={speaking} />
      </p>
    </div>
  );
}

/** A live MetaMate call: the shared product screen, both participants and live captions. */
export function CallWindow({
  state,
  speaker,
  caption,
  joining = false,
  teammateJoined = false,
  joinLabel = "Product lead",
  joinInitials = "PL",
  className,
}: {
  state: ScreenState;
  speaker: Speaker;
  caption: string;
  joining?: boolean;
  /** Solid teammate tile after they have joined (not the dashed “joining” state). */
  teammateJoined?: boolean;
  joinLabel?: string;
  joinInitials?: string;
  className?: string;
}) {
  const captionWho =
    speaker === "agent" ? "MetaMate" : speaker === "teammate" ? joinLabel.split(" · ")[0] : "Priya";
  const captionTone =
    speaker === "agent"
      ? "text-primary"
      : speaker === "teammate"
        ? "text-orange"
        : "text-pink";
  return (
    <div
      aria-hidden
      className={cn(
        "@container overflow-hidden rounded-2xl border border-border bg-surface select-none",
        className,
      )}
    >
      <div className="flex items-center justify-between border-b border-border px-[2.4cqw] py-[1.4cqw] text-[1.6cqw]">
        <p className="flex items-center gap-[1cqw]">
          <span className="relative flex size-[1.2cqw]">
            <span className="absolute inset-0 animate-ping rounded-full bg-destructive/60" />
            <span className="relative size-full rounded-full bg-destructive" />
          </span>
          Live demo · Acme Dispatch
        </p>
        <p className="text-muted-foreground tabular-nums">Sharing TaskNest</p>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_20cqw] gap-[1.6cqw] p-[1.6cqw]">
        <div className="relative overflow-hidden rounded-[1.2cqw] border border-border">
          <ProductScreen state={state} />
          <div className="absolute inset-x-[2cqw] bottom-[7cqw] flex justify-center">
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={caption}
                initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -6, filter: "blur(4px)" }}
                transition={{ duration: 0.35 }}
                className="max-w-[90%] rounded-[1cqw] bg-background/90 px-[1.6cqw] py-[1cqw] text-center text-[1.75cqw] leading-snug shadow-[0_0.6cqw_2cqw_-0.4cqw_var(--color-background)]"
              >
                <span className={captionTone}>{captionWho}:</span> {caption}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>

        <div className="flex flex-col gap-[1.2cqw]">
          <Tile label="MetaMate · AI" speaking={speaker === "agent"}>
            <span className="grid size-[5cqw] place-items-center rounded-[1.2cqw] bg-primary text-[2.6cqw] font-bold text-primary-foreground">
              M
            </span>
          </Tile>
          <Tile label="Priya" speaking={speaker === "prospect"}>
            <span className="grid size-[5cqw] place-items-center rounded-full bg-violet text-[2cqw] font-medium">
              P
            </span>
          </Tile>
          <AnimatePresence>
            {joining && !teammateJoined ? (
              <motion.div
                key="joining"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: "spring", stiffness: 220, damping: 22 }}
              >
                <Tile label={joinLabel} speaking={false} className="border-dashed">
                  <span className="grid size-[5cqw] place-items-center rounded-full bg-orange text-[2cqw] font-medium text-background">
                    {joinInitials}
                  </span>
                  <span className="text-[1.4cqw] text-muted-foreground">Joining…</span>
                </Tile>
              </motion.div>
            ) : null}
            {teammateJoined ? (
              <motion.div
                key="joined"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 220, damping: 22 }}
              >
                <Tile label={joinLabel} speaking={speaker === "teammate"}>
                  <span className="grid size-[5cqw] place-items-center rounded-full bg-orange text-[2cqw] font-medium text-background">
                    {joinInitials}
                  </span>
                </Tile>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
