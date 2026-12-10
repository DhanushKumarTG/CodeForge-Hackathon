import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { Reveal } from "./Reveal";
import { TextReveal } from "./TextReveal";

export function SectionHeading({
  index,
  label,
  lines,
  children,
  className,
}: {
  index: string;
  label: string;
  lines: ReactNode[];
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("max-w-4xl", className)}>
      <Reveal y={12}>
        <p className="mb-6 flex items-center gap-3 font-mono text-xs tracking-widest text-muted-foreground uppercase">
          <span className="text-primary">{index}</span>
          <span className="h-px w-8 bg-border" />
          {label}
        </p>
      </Reveal>
      <h2 className="text-[clamp(2.4rem,6vw,5.25rem)] leading-[0.95] font-medium tracking-[-0.04em] text-balance">
        <TextReveal lines={lines} />
      </h2>
      {children ? (
        <Reveal delay={0.15}>
          <div className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
            {children}
          </div>
        </Reveal>
      ) : null}
    </div>
  );
}
