"use client";
import { Roll } from "@/components/ui/roll";
import { InfoTip } from "@/components/ui/tooltip";
import { compact, pctChange } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface StatProps {
  label: string;
  value?: React.ReactNode;          // null/undefined + loading -> skeleton; null when loaded -> "–"
  cur?: number | null;              // raw current value (paired with prev for pctChange)
  prev?: number | null;             // raw previous value; when < minBase shows "was N" in grey
  minBase?: number;                 // default 5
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
  minBase = 5,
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

  let deltaBadge: React.ReactNode = null;
  let hasDelta = false;

  if (cur != null && prev != null) {
    hasDelta = true;
    const pc = pctChange(cur, prev, minBase, 1);
    if (pc === null) {
      deltaBadge = (
        <span className="delta ml-auto shrink-0 whitespace-nowrap rounded-full bg-soft px-2 py-0.5 text-caption font-medium text-muted-foreground tnum">
          was {formatPrev(prev)}
        </span>
      );
    } else if (pc === 0) {
      deltaBadge = (
        <span className="delta ml-auto shrink-0 whitespace-nowrap rounded-full bg-soft px-2 py-0.5 text-caption font-medium text-muted-foreground tnum">
          ±0%
        </span>
      );
    } else {
      const good = lowerIsBetter ? pc < 0 : pc > 0;
      const text = Math.abs(pc) > 999 ? (pc > 0 ? "10×+" : "−99%") : `${pc > 0 ? "▲" : "▼"} ${Math.abs(pc).toFixed(1).replace(/\.0$/, "")}%`;
      deltaBadge = (
        <span
          className={cn(
            "delta ml-auto shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-caption font-medium tnum",
            neutralDelta ? "bg-soft text-muted-foreground" : good ? "bg-up/10 text-up" : "bg-down/10 text-down"
          )}
        >
          {text}
        </span>
      );
    }
  } else if (changePp != null) {
    hasDelta = true;
    const good = lowerIsBetter ? changePp < 0 : changePp > 0;
    const text = changePp === 0 ? "±0 pt" : `${changePp > 0 ? "▲" : "▼"} ${Math.abs(changePp).toFixed(1).replace(/\.0$/, "")} pt`;
    deltaBadge = (
      <span
        className={cn(
          "delta ml-auto shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-caption font-medium tnum",
          neutralDelta || changePp === 0 ? "bg-soft text-muted-foreground" : good ? "bg-up/10 text-up" : "bg-down/10 text-down"
        )}
      >
        {text}
      </span>
    );
  } else if (change != null) {
    hasDelta = true;
    if (prev != null && prev < minBase) {
      deltaBadge = (
        <span className="delta ml-auto shrink-0 whitespace-nowrap rounded-full bg-soft px-2 py-0.5 text-caption font-medium text-muted-foreground tnum">
          was {formatPrev(prev)}
        </span>
      );
    } else {
      const pc = Number((change * 100).toFixed(1));
      const good = lowerIsBetter ? pc < 0 : pc > 0;
      const text = pc === 0 ? "±0%" : Math.abs(pc) > 999 ? (pc > 0 ? "10×+" : "−99%") : `${pc > 0 ? "▲" : "▼"} ${Math.abs(pc).toFixed(1).replace(/\.0$/, "")}%`;
      deltaBadge = (
        <span
          className={cn(
            "delta ml-auto shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-caption font-medium tnum",
            neutralDelta || pc === 0 ? "bg-soft text-muted-foreground" : good ? "bg-up/10 text-up" : "bg-down/10 text-down"
          )}
        >
          {text}
        </span>
      );
    }
  }

  const body = (
    <>
      <div className="flex items-center gap-1.5">
        <span className={cn("text-ui font-medium leading-tight", hero ? "text-white/75" : "text-muted-foreground")}>{label}</span>
        {info && <InfoTip>{info}</InfoTip>}
        {deltaBadge}
      </div>
      {loading && empty
        ? <div aria-label="Loading" className={cn("mt-2.5 h-7 w-24 rounded-md", hero ? "bg-white/15" : "bg-soft")} />
        : <div className={cn("mt-2 font-display text-kpi font-medium tracking-[-0.02em] tnum md:text-h1", hero ? "text-white" : TONE[tone], empty && (hero ? "text-white/50" : "text-faint"))}><Roll>{empty ? "–" : value}</Roll></div>}
      {(hasDelta || note) && (
        <div className="mt-1.5 flex min-h-6 items-end">
          <span className={cn("text-caption", hero ? "text-white/65" : "text-muted-foreground")}>{hasDelta ? changeLabel : note}</span>
        </div>
      )}
    </>
  );
  const cls = cn("flex min-w-0 flex-col p-4 md:p-5",
    hero
      ? "cobalt-hero !shadow-none [&_.delta]:bg-white/15 [&_.delta]:text-white [&_button]:text-white/60"
      : "shadow-[inset_-1px_-1px_0_var(--line)]");
  return href
    ? <a href={href} className={cn(cls, hero ? "transition-[filter] hover:brightness-110" : "transition-colors hover:bg-soft/60")}>{body}</a>
    : <div className={cls}>{body}</div>;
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
