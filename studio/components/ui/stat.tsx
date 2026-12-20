"use client";
import { motion } from "motion/react";
import { Sparkline } from "@/components/charts/viz";
import { InfoTip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface StatProps {
  label: string;
  value?: React.ReactNode;          // null/undefined + loading -> skeleton; null when loaded -> "–"
  change?: number | null;           // fraction: 0.12 = +12%
  changeLabel?: string;             // "vs prior 30 days"
  note?: React.ReactNode;           // shown when there is no change
  info?: React.ReactNode;           // plain-words explanation behind the (i)
  spark?: number[];
  tone?: "default" | "good" | "warn" | "bad";
  loading?: boolean;
  href?: string;
}

const TONE = { default: "text-ink", good: "text-emerald-700", warn: "text-amber-700", bad: "text-rose-700" };

/** One KPI cell. Lives inside <StatGrid>, which draws the hairlines. */
export function StatCard({ label, value, change, changeLabel = "vs before", note, info, spark, tone = "default", loading, href }: StatProps) {
  const up = (change ?? 0) >= 0;
  const empty = value == null || value === "";
  const body = (
    <>
      <div className="flex items-center gap-1.5">
        <span className="text-ui font-medium leading-tight text-muted-foreground">{label}</span>
        {info && <InfoTip>{info}</InfoTip>}
        {change != null && (
          <span className={cn("ml-auto rounded-full px-2 py-0.5 text-caption font-medium tnum", up ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700")}>
            {up ? "+" : ""}{(change * 100).toFixed(Math.abs(change) < 0.1 ? 1 : 0)}%
          </span>
        )}
      </div>
      {loading && empty
        ? <div aria-label="Loading" className="mt-2.5 h-7 w-24 animate-pulse rounded-md bg-surface-2" />
        : <div className={cn("mt-2 font-display text-kpi font-semibold tracking-[-0.03em] tnum md:text-h1", TONE[tone], empty && "text-faint")}>{empty ? "–" : value}</div>}
      {(change != null || note || (spark && spark.length > 1)) && (
        <div className="mt-1.5 flex min-h-6 items-end justify-between gap-3">
          <span className="text-caption text-muted-foreground">{change != null ? changeLabel : note}</span>
          {spark && spark.length > 1 && <div className="hidden w-24 shrink-0 sm:block"><Sparkline values={spark} className="h-6" /></div>}
        </div>
      )}
    </>
  );
  const cls = "flex min-w-0 flex-col p-4 shadow-[inset_-1px_-1px_0_var(--line)] md:p-5"; // right + bottom hairlines; the grid is 1px wider/taller so the outer ones are clipped
  return href
    ? <a href={href} className={cn(cls, "transition-colors hover:bg-surface-2/40")}>{body}</a>
    : <div className={cls}>{body}</div>;
}

/** Hairline grid of StatCards. 2 columns on phones (an odd last card spans both), `cols` from md up. */
export function StatGrid({ items, cols = 4, loading, className }: { items: StatProps[]; cols?: 3 | 4 | 5; loading?: boolean; className?: string }) {
  return (
    <motion.section initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={cn("overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_var(--line),var(--shadow-xs)]", className)}>
      <div className={cn("-mb-px -mr-px grid grid-cols-2",
        "[&>*:last-child:nth-child(odd)]:col-span-2 md:[&>*:last-child:nth-child(odd)]:col-span-1",
        cols === 3 ? "md:grid-cols-3" : cols === 5 ? "md:grid-cols-3 xl:grid-cols-5" : "md:grid-cols-2 xl:grid-cols-4")}>
        {items.map((s) => <StatCard key={s.label} loading={loading} {...s} />)}
      </div>
    </motion.section>
  );
}
