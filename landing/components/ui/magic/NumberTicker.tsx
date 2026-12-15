"use client";

import { useReduce } from "@/components/motion/useReduce";
import { animate } from "motion/react";
import { useEffect, useRef, useState } from "react";

/**
 * Magic UI-style number ticker. Counts from the last shown value to `value`.
 * Writes textContent directly, so no re-render per frame. Reduced motion: jumps.
 * Decorative: pair it with your own aria-live text if the change should be announced.
 */
export function NumberTicker({ value, className = "" }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const [initial] = useState(value);
  const reduce = useReduce();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      el.textContent = String(value);
      shown.current = value;
      return;
    }
    const controls = animate(shown.current, value, {
      duration: 0.5,
      ease: [0.23, 1, 0.32, 1],
      onUpdate: (v) => {
        shown.current = v;
        el.textContent = String(Math.round(v));
      },
    });
    return () => controls.stop();
  }, [value, reduce]);

  return (
    <span ref={ref} className={`tabular ${className}`}>
      {initial}
    </span>
  );
}
