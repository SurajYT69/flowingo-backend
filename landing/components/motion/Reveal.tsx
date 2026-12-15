"use client";

import { motion, useInView } from "motion/react";
import { useRef, type ReactNode } from "react";
import { useReduce } from "./useReduce";


/**
 * Clip-path reveal for images and panels entering the viewport (DESIGN.md §6, moment 5).
 * The observer sits on an unclipped outer wrapper: Chrome treats a fully clip-pathed target as
 * not intersecting, so observing the clipped element itself can leave it hidden forever.
 * Insets are negative so the final state never cuts shadows or tilted edges.
 * `initial` is identical on server and client (no hydration mismatch); reduced motion only
 * changes the transition: an instant unclip plus a 200ms fade.
 */
export function Reveal({
  children,
  className,
  delay = 0,
  from = "bottom",
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  from?: "bottom" | "left";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-100px" });
  const reduce = useReduce();
  const hidden =
    from === "left" ? "inset(-48px 100% -48px -48px round 16px)" : "inset(-48px -48px 100% -48px round 16px)";
  return (
    <div ref={ref} className={className}>
      <motion.div
        className="h-full"
        initial={{ clipPath: hidden, opacity: reduce ? 0 : 0.4 }}
        animate={inView ? { clipPath: "inset(-48px -48px -48px -48px round 16px)", opacity: 1 } : undefined}
        transition={
          reduce
            ? { clipPath: { duration: 0 }, opacity: { duration: 0.2 } }
            : { duration: 0.7, ease: [0.23, 1, 0.32, 1], delay }
        }
      >
        {children}
      </motion.div>
    </div>
  );
}
