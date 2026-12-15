"use client";

import { useReduce } from "@/components/motion/useReduce";
import { AnimatePresence, motion } from "motion/react";
import { Children, isValidElement, useEffect, useState, type Key, type ReactNode } from "react";

const ENTER = { type: "spring", duration: 0.35, bounce: 0.1 } as const;
const EXIT = { duration: 0.18, ease: [0.23, 1, 0.32, 1] } as const;

/**
 * Magic UI-style animated list, restyled. Each child needs a stable `key`.
 * New items enter one by one (opacity + 8px + scale 0.98, --spring-ui), the rest reflow
 * with a layout animation, and exits are faster than enters. Reduced motion: 200ms fade only.
 */
export function AnimatedList({ children, className = "" }: { children: ReactNode; className?: string }) {
  const reduce = useReduce();
  const items = Children.toArray(children).filter(isValidElement);
  // Keys already on screen: only new items stagger, and the stagger is capped.
  const [seen] = useState(() => new Set<Key | null>());
  useEffect(() => {
    seen.clear();
    for (const c of items) seen.add(c.key);
  });
  let fresh = 0;

  return (
    <ul className={className}>
      <AnimatePresence initial={false} mode="popLayout">
        {items.map((child) => {
          const newIndex = seen.has(child.key) ? 0 : fresh++;
          return (
            <motion.li
              key={child.key}
              layout={!reduce}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                transition: reduce ? { duration: 0.2 } : { ...ENTER, delay: Math.min(newIndex, 4) * 0.04 },
              }}
              exit={reduce ? { opacity: 0, transition: { duration: 0.15 } } : { opacity: 0, scale: 0.98, transition: EXIT }}
              transition={ENTER}
            >
              {child}
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
