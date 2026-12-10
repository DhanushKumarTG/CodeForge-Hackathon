import { motion } from "motion/react";
import type { ReactNode } from "react";

import { EASE } from "./Reveal";

const line = {
  hidden: { y: "115%" },
  shown: (delay: number) => ({ y: 0, transition: { duration: 0.8, delay, ease: EASE } }),
};

/**
 * Masked line-by-line reveal. Put it inside the heading element.
 * The mask (not the moving line) watches the viewport: a line pushed outside its mask never counts as visible.
 */
export function TextReveal({
  lines,
  immediate = false,
  delay = 0,
}: {
  lines: ReactNode[];
  immediate?: boolean;
  delay?: number;
}) {
  return (
    <>
      {lines.map((content, i) => (
        <motion.span
          key={i}
          className="-mb-[0.14em] block overflow-hidden pb-[0.14em]"
          initial="hidden"
          {...(immediate
            ? { animate: "shown" }
            : { whileInView: "shown", viewport: { once: true, margin: "0px 0px -10% 0px" } })}
        >
          <motion.span className="block" variants={line} custom={delay + i * 0.09}>
            {content}
          </motion.span>
        </motion.span>
      ))}
    </>
  );
}
