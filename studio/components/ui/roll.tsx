"use client";
/* Roll: a value that changes rolls. The old text slides up and fades, the new one rises in (400 ms, one curve).
   Final on load: the first render never animates (dashboard-design: numbers are final on load). */
import { AnimatePresence, motion } from "motion/react";

export function Roll({ children, className }: { children: React.ReactNode; className?: string }) {
  const k = typeof children === "string" || typeof children === "number" ? String(children) : undefined;
  if (k === undefined) return <span className={className}>{children}</span>;
  return (
    <span className={className} style={{ display: "inline-grid", overflow: "hidden", verticalAlign: "bottom" }}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={k} style={{ gridArea: "1 / 1" }}
          initial={{ y: "70%", opacity: 0, filter: "blur(2px)" }}
          animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
          exit={{ y: "-70%", opacity: 0, filter: "blur(2px)" }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
          {k}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
