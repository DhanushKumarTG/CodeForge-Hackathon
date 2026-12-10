import { motion } from "motion/react";
import { useId } from "react";

import { cn } from "@/lib/utils";

/** Radio group drawn as a segmented control with a sliding highlight. */
export function Segment<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "inline-flex flex-wrap gap-1 rounded-full border border-border bg-surface p-1",
        className,
      )}
    >
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={o === value}
          onClick={() => onChange(o)}
          className={cn(
            "relative rounded-full px-3.5 py-1.5 text-sm transition-colors duration-300",
            o === value ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o === value ? (
            <motion.span
              layoutId={`segment-${id}`}
              className="absolute inset-0 rounded-full bg-primary"
              transition={{ type: "spring", stiffness: 340, damping: 30 }}
            />
          ) : null}
          <span className="relative">{o}</span>
        </button>
      ))}
    </div>
  );
}
