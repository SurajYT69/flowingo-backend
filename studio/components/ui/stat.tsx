"use client";
import { Roll } from "@/components/ui/roll";
import { Tip } from "@/components/ui/tooltip";
import { compact, pctChange } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface StatProps {
  label: string;
  value?: React.ReactNode;          // null/undefined + loading -> skeleton; null when loaded -> "–"
  cur?: number | null;              // raw current value (paired with prev for pctChange)
  prev?: number | null;             // raw previous value; when < minBase shows "was N" in grey
  minBase?: number;                 // default 100: below it the delta is a plain difference in grey
  formatPrev?: (n: number) => string;
  change?: number | null;           // fallback fraction: 0.12 = +12%
  changePp?: number | null;         // percentage-point delta (e.g. +0.7 pt)
  lowerIsBetter?: boolean;
  neutralDelta?: boolean;
  changeLabel?: string;             // "vs prior 30d"
  note?: React.ReactNode;           // shown when there is no change
  info?: React.ReactNode;           // plain-words explanation behind the (i)
  spark?: number[];                 // ignored: stat cards are numbers (unslop), kept so callers compile
  hero?: boolean;                   // the one cobalt tile on a screen
  tone?: "default" | "good" | "warn" | "bad";
  loading?: boolean;
  href?: string;
}

const TONE = { default: "text-ink", good: "text-good", warn: "text-warn", bad: "text-bad" };

/** One KPI cell. Lives inside <StatGrid>, which draws the hairlines. */
export function StatCard({
  label,
  value,
  cur,
  prev,
  minBase = 100,
  formatPrev = compact,
  change,
  changePp,
  lowerIsBetter = false,
  neutralDelta = false,
  changeLabel = "vs before",
  note,
  info,
  hero,
  tone = "default",
  loading,
  href,
}: StatProps) {
  const empty = value == null || value === "";
  const d = deltaOf({ cur, prev, minBase, formatPrev, change, changePp, lowerIsBetter, neutralDelta });
  const tint = d && (hero
    ? d.tone === "up" ? "text-[#8FF5C4]" : d.tone === "down" ? "text-[#FFC2C2]" : "text-white"
    : d.tone === "up" ? "text-up" : d.tone === "down" ? "text-down" : "text-ink-2");

  // Label carries its explanation as a hover tip (dotted underline), not an (i) icon on every card.
  const labelEl = <span className={cn("text-ui font-medium leading-tight", hero ? "text-white/75" : "text-muted-foreground",
    info && "cursor-help underline decoration-dotted decoration-1 underline-offset-4", info && (hero ? "decoration-white/35" : "decoration-line-strong"))}>{label}</span>;
  const body = (
    <>
      {info ? <Tip content={info}>{labelEl}</Tip> : labelEl}
      {loading && empty
        ? <div aria-label="Loading" className={cn("mt-3 h-8 w-24 rounded-md", hero ? "bg-white/15" : "bg-soft")} />
        : empty
          // No value: say why in words at body size, never a giant dash.
          ? <div className={cn("mt-3 flex min-h-10 items-center text-body", hero ? "text-white/70" : "text-muted-foreground")}>{note || "No data yet"}</div>
          : <div className={cn("mt-2 font-display text-kpi font-medium tracking-[-0.02em] tnum md:text-h1", hero ? "text-white" : TONE[tone])}><Roll>{value as string}</Roll></div>}
      {!empty && (d || note) && (
        <div className="mt-1 flex min-h-5 items-baseline gap-1.5 text-caption tnum">
          {d && <span className={cn("font-medium", tint)}>{d.text}</span>}
          <span className={hero ? "text-white/65" : "text-muted-foreground"}>{d ? changeLabel : note}</span>
        </div>
      )}
    </>
  );
  const cls = cn("flex min-w-0 flex-col p-4 md:p-5",
    hero ? "cobalt-hero !shadow-none" : "shadow-[inset_-1px_-1px_0_var(--line)]");
  return href
    ? <a href={href} className={cn(cls, hero ? "transition-[filter] hover:brightness-110" : "transition-colors hover:bg-soft/60")}>{body}</a>
    : <div className={cls}>{body}</div>;
}

/** Delta in words. Small bases (previous under minBase, default 100) show the plain difference in grey ("+1", "14 fewer"),
    never a coloured percentage: +2.6% on 38 followers is one person. Larger bases get ▲/▼ percent coloured by meaning. */
function deltaOf({ cur, prev, minBase, formatPrev, change, changePp, lowerIsBetter, neutralDelta }:
  { cur?: number | null; prev?: number | null; minBase: number; formatPrev: (n: number) => string; change?: number | null; changePp?: number | null; lowerIsBetter: boolean; neutralDelta: boolean }): { text: string; tone: "up" | "down" | "flat" } | null {
  const toneOf = (x: number) => (neutralDelta || x === 0 ? "flat" : (lowerIsBetter ? x < 0 : x > 0) ? "up" : "down") as "up" | "down" | "flat";
  if (cur != null && prev != null) {
    const diff = cur - prev;
    if (diff === 0) return { text: "No change", tone: "flat" };
    if (prev < minBase) return { text: diff > 0 ? `+${formatPrev(diff)}` : `${formatPrev(-diff)} fewer`, tone: "flat" };
    const pc = pctChange(cur, prev, 1, 1) ?? 0;
    return { text: Math.abs(pc) > 999 ? (pc > 0 ? "10×+" : "−99%") : `${pc > 0 ? "▲" : "▼"} ${Math.abs(pc).toFixed(1).replace(/\.0$/, "")}%`, tone: toneOf(pc) };
  }
  if (changePp != null) return { text: changePp === 0 ? "±0 pt" : `${changePp > 0 ? "▲" : "▼"} ${Math.abs(changePp).toFixed(1).replace(/\.0$/, "")} pt`, tone: toneOf(changePp) };
  if (change != null) {
    if (prev != null && prev < minBase) return { text: `was ${formatPrev(prev)}`, tone: "flat" };
    const pc = Number((change * 100).toFixed(1));
    return { text: pc === 0 ? "±0%" : `${pc > 0 ? "▲" : "▼"} ${Math.abs(pc).toFixed(1).replace(/\.0$/, "")}%`, tone: toneOf(pc) };
  }
  return null;
}

/** Hairline grid of StatCards. 2 columns on phones (an odd last card spans both), `cols` from md up. */
export function StatGrid({ items, cols = 4, loading, className }: { items: StatProps[]; cols?: 3 | 4 | 5; loading?: boolean; className?: string }) {
  return (
    <section className={cn("overflow-hidden rounded-2xl bg-card shadow-[0_0_0_1px_var(--line),var(--shadow-xs)]", className)}>
      <div className={cn("-mb-px -mr-px grid grid-cols-2",
        "[&>*:last-child:nth-child(odd)]:col-span-2 md:[&>*:last-child:nth-child(odd)]:col-span-1",
        cols === 3 ? "md:grid-cols-3" : cols === 5 ? "md:grid-cols-3 xl:grid-cols-5" : "md:grid-cols-2 xl:grid-cols-4")}>
        {items.map((s) => <StatCard key={s.label} loading={loading} {...s} />)}
      </div>
    </section>
  );
}
