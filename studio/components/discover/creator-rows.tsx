"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowDown, ArrowUp, ChevronRight, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar } from "@/components/ui/avatar";
import { RiskDot } from "@/components/ui/risk";
import { Skeleton } from "@/components/ui/skeleton";
import type { CreatorRow } from "@/lib/types";
import { MIN_RELIABLE, cap, compact, costRange, pct } from "@/lib/format";
import { img } from "@/lib/api";
import { cn } from "@/lib/utils";

export type SortKey = "followers" | "er_median" | "views_median" | "cost" | "posts_per_week";
const GRID = "grid grid-cols-[28px_minmax(0,1fr)_88px] md:grid-cols-[28px_minmax(220px,2.4fr)_minmax(110px,1.3fr)_repeat(4,minmax(78px,1fr))_88px] items-center gap-x-4";

const cols: { key: SortKey; label: string }[] = [
  { key: "followers", label: "Followers" },
  { key: "er_median", label: "Engagement" },
  { key: "views_median", label: "Reel views" },
  { key: "cost", label: "Cost / reel" },
];

export function CreatorRows({ rows, loading, sort, dir, onSort, selected, onSelect, onRemove, empty }: {
  rows: CreatorRow[]; loading: boolean; sort?: SortKey; dir?: "asc" | "desc"; onSort?: (k: SortKey) => void;
  selected?: Set<string>; onSelect?: (u: string, on: boolean) => void; onRemove?: (u: string) => void; empty?: React.ReactNode;
}) {
  const allOn = !!selected && rows.length > 0 && rows.every((r) => selected.has(r.username));
  return (
    <div className="card-surface overflow-hidden">
      <div className={cn(GRID, "h-10 border-b border-line px-4 text-[12px] text-muted-foreground")}>
        {onSelect ? <Checkbox aria-label="Select all" checked={allOn} onCheckedChange={(c) => rows.forEach((r) => onSelect(r.username, !!c))} /> : <span />}
        <span>Creator</span>
        <span className="hidden md:block">Niche</span>
        {cols.map((c) => (
          <button key={c.key} type="button" disabled={!onSort} onClick={() => onSort?.(c.key)} aria-sort={sort === c.key ? (dir === "asc" ? "ascending" : "descending") : undefined}
            className={cn("hidden items-center justify-end gap-1 text-right transition-colors hover:text-ink md:inline-flex", sort === c.key && "text-ink")}>
            {c.label}{sort === c.key && (dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
          </button>
        ))}
        <span className="text-right">Risk</span>
      </div>

      {loading ? (
        <ul aria-busy>{Array.from({ length: 8 }, (_, i) => (
          <li key={i} className={cn(GRID, "h-[64px] border-b border-line px-4 last:border-0")}>
            <Skeleton className="size-4 rounded-[4px]" />
            <div className="flex items-center gap-3"><Skeleton className="size-9 rounded-full" /><div className="space-y-1.5"><Skeleton className="h-3 w-36" /><Skeleton className="h-3 w-24" /></div></div>
            <Skeleton className="hidden h-3 w-20 md:block" />
            {cols.map((c) => <Skeleton key={c.key} className="ml-auto hidden h-3 w-12 md:block" />)}
            <Skeleton className="ml-auto h-3 w-12" />
          </li>))}
        </ul>
      ) : rows.length === 0 ? (
        empty ?? <div className="px-6 py-16 text-center">
          <div className="text-[15px] font-medium text-ink">No creators match</div>
          <p className="mt-1 text-[13px] text-muted-foreground">Loosen a filter, or add handles from Add creators.</p>
        </div>
      ) : (
        <ul>
          {rows.map((r, i) => {
            const weak = r.followers < MIN_RELIABLE;
            const on = !!selected?.has(r.username);
            return (
              <motion.li key={r.username} layout="position" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: Math.min(i, 12) * 0.018, ease: [0.22, 1, 0.36, 1] }}
                className={cn("group relative border-b border-line last:border-0", on ? "bg-black/[.025]" : "hover:bg-black/[.018]")}>
                <div className={cn(GRID, "h-[64px] px-4")}>
                  {onSelect ? <Checkbox aria-label={`Select ${r.username}`} checked={on} onCheckedChange={(c) => onSelect(r.username, !!c)} className="relative z-[1]" />
                    : onRemove ? <button type="button" onClick={() => onRemove(r.username)} aria-label={`Remove ${r.username} from this list`} className="relative z-[1] -ml-1.5 grid size-7 place-items-center rounded-md text-faint transition-colors hover:bg-black/5 hover:text-bad"><X className="size-3.5" /></button> : <span />}
                  <Link href={`/creator/?u=${encodeURIComponent(r.username)}`} className="flex min-w-0 items-center gap-3 outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring">
                    <Avatar src={img(r.picture)} name={r.name || r.username} size={36} className="transition-transform duration-200 group-hover:scale-[1.04]" />
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-medium text-ink">{r.name || r.username}</span>
                      <span className="block truncate text-[12.5px] text-muted-foreground">@{r.username}{r.city?.tier1?.[0] || r.city?.tier2?.[0] ? " · " + cap(r.city.tier1[0] || r.city.tier2[0]) : ""}</span>
                    </span>
                  </Link>
                  <span className="hidden truncate text-[13px] text-ink-2 md:block">{r.niches.slice(0, 2).map(cap).join(", ") || "–"}</span>
                  <Num>{compact(r.followers)}</Num>
                  <Num muted={weak} title={weak ? "Under 1K followers: too few to compare fairly" : undefined}>{pct(r.er_median)}</Num>
                  <Num>{compact(r.views_median)}</Num>
                  <Num>{costRange(r.cost)}</Num>
                  <span className="flex items-center justify-end gap-2">
                    <RiskDot band={r.risk?.band} />
                    <ChevronRight className="-mr-1 size-4 text-faint opacity-0 transition-[opacity,transform] duration-200 group-hover:translate-x-0.5 group-hover:opacity-100" aria-hidden />
                  </span>
                </div>
              </motion.li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Num({ children, muted, title }: { children: React.ReactNode; muted?: boolean; title?: string }) {
  return <span title={title} className={cn("hidden text-right text-[13.5px] tnum md:block", muted ? "text-faint" : "text-ink")}>{children}</span>;
}
