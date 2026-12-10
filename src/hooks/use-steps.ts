import { useEffect, useState } from "react";

/** Steps through 0..count-1 while `active`, waiting `ms(step)` on each step. Stops at the end unless `loop`. */
export function useSteps(
  count: number,
  ms: (step: number) => number,
  { active, loop = false }: { active: boolean; loop?: boolean },
) {
  const [step, setStep] = useState(0);
  const atEnd = step >= count - 1;

  useEffect(() => {
    if (!active || (atEnd && !loop)) return;
    const t = setTimeout(() => setStep((s) => (s + 1) % count), ms(step));
    return () => clearTimeout(t);
    // `ms` is a pure lookup; re-running on its identity would only restart the same timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, atEnd, loop, step, count]);

  return [step, setStep, atEnd] as const;
}
