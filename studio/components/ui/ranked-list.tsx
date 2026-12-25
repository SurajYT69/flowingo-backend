"use client";
/* RankedList (dashboard-design: ranked breakdown). Rows sorted by value, a slim 3 px share bar along each row's
   bottom edge, the leader in cobalt and the rest grey. Bars grow from the left once (60 ms apart), then morph on change. */
import { motion } from "motion/react";
import { compact } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface RankedRow { key: string; label: React.ReactNode; value: number; href?: string; aside?: React.ReactNode }

export function RankedList({
  rows,
  format = compact,
  share = true,
  empty = "Nothing yet",
  className,
}: {
  rows: RankedRow[];
  format?: (v: number) => string;
  share?: boolean;
  empty?: React.ReactNode;
  className?: string;
}) {
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  const total = sorted.reduce((s, r) => s + r.value, 0);
  const max = Math.max(1, ...sorted.map((r) => r.value));
  if (!sorted.length) return <p className="py-6 text-center text-ui text-muted-foreground">{empty}</p>;
  return (
    <ul className={cn("divide-y divide-line", className)}>
      {sorted.map((r, i) => {
        const inner = (
          <>
            <span className="min-w-0 flex-1 truncate text-ink-2">{r.label}</span>
            {r.aside && <span className="shrink-0 text-caption text-muted-foreground">{r.aside}</span>}
            <span className="w-14 shrink-0 text-right font-medium text-ink tnum">{format(r.value)}</span>
            {share && <span className="w-11 shrink-0 text-right text-caption text-muted-foreground tnum">{!total ? "–" : r.value > 0 && r.value / total < 0.005 ? "<1%" : `${Math.round((r.value / total) * 100)}%`}</span>}
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] overflow-hidden rounded-full bg-soft">
              <motion.span className={cn("block h-full w-full origin-left rounded-full", i === 0 ? "bg-brand bg-(image:--cobalt-bar)" : "bg-ink/20")}
                initial={{ scaleX: 0 }} animate={{ scaleX: r.value / max }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.15 + i * 0.06 }} />
            </span>
          </>
        );
        const cls = "relative flex min-h-11 items-center gap-3 py-2.5 text-body transition-colors";
        return (
          <li key={r.key}>
            {r.href ? <a href={r.href} target="_blank" rel="noreferrer" className={cn(cls, "hover:text-ink [&:hover_.flex-1]:text-ink")}>{inner}</a> : <div className={cls}>{inner}</div>}
          </li>
        );
      })}
    </ul>
  );
}
