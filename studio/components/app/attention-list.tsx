"use client";
/* AttentionList: what needs the owner, from GET /api/attention. Status by shape, not only colour
   (square = broken, triangle = needs a look), with the action beside each row. Shared by Home and the top-bar bell. */
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, CheckCircle2, Square } from "lucide-react";
import type { AttentionItem } from "@/lib/types";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

export function SeverityShape({ severity }: { severity: AttentionItem["severity"] }) {
  return severity === "bad" ? (
    <span aria-label="Broken" className="grid size-6 shrink-0 place-items-center rounded-md bg-down/15 text-down"><Square className="size-3.5 fill-current" /></span>
  ) : (
    <span aria-label="Needs a look" className="grid size-6 shrink-0 place-items-center rounded-md bg-warn/15 text-warn"><AlertTriangle className="size-3.5" /></span>
  );
}

export function AttentionList({ items, loading, className, dense }: { items: AttentionItem[]; loading?: boolean; className?: string; dense?: boolean }) {
  if (loading) {
    return (
      <ul className={cn("divide-y divide-line", className)}>
        {[0, 1, 2].map((i) => <li key={i} className="flex items-center gap-3 py-3"><span className="size-6 animate-pulse rounded-md bg-soft" /><span className="h-4 flex-1 animate-pulse rounded bg-soft" /></li>)}
      </ul>
    );
  }
  if (!items.length) {
    return (
      <div className={cn("flex items-center gap-2.5 py-5 text-ui text-ink-2", className)}>
        <CheckCircle2 className="size-4 shrink-0 text-good" />All clear
      </div>
    );
  }
  return (
    <ul className={cn("divide-y divide-line", className)}>
      {/* A fixed problem slides out and the rows close the gap; a new one fades in. Nothing moves on first paint. */}
      <AnimatePresence initial={false}>
        {items.map((it) => (
          <motion.li key={it.id} layout="position"
            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 24, transition: { duration: 0.2 } }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className={cn("group flex items-center gap-3", dense ? "px-4 py-3" : "py-3")}>
            <SeverityShape severity={it.severity} />
            <span className="min-w-0 flex-1 text-ui font-medium leading-snug text-ink">{it.title}</span>
            <Link href={it.action.href} className={cn(btn.secondary, btn.sm, "shrink-0 group-hover:border-ink/25")}>{it.action.label}</Link>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
