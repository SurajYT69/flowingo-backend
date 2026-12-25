"use client";
/* You and the others on one number: one switch, one list with bars, your own row in blue. Used by Competitors and by a profile check. */
import Link from "next/link";
import { motion } from "motion/react";
import { ChevronRight } from "lucide-react";
import { IgAvatar } from "@/components/shell/account-bar";
import { Segment } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { about, METRICS, type Metric, type Row } from "./words";

export function MetricSwitch({ value, onChange, metrics }: { value: Metric; onChange: (m: Metric) => void; metrics: Metric[] }) {
  return (
    <Segment value={value} onChange={onChange} items={metrics.map((m) => ({ value: m, label: METRICS[m].label }))}
      className="-mx-4 flex max-w-[calc(100%+32px)] gap-2 rounded-none border-0 bg-transparent px-4 py-0.5 text-body shadow-none md:mx-0 md:max-w-full md:px-0 md:max-lg:gap-1.5 md:max-lg:text-ui xl:flex-wrap [&>button]:border [&>button]:border-line-strong [&>button]:bg-card md:[&>button]:px-2.5" />
  );
}

/** `mark`: how the blue row is called. `bare`: inside another card. */
export function CompareList({ rows, metric, onOpen, ownHref, bare, mark = "You" }: { rows: Row[]; metric: Metric; onOpen?: (u: string) => void; ownHref?: string; bare?: boolean; mark?: string }) {
  const { show } = METRICS[metric];
  const sorted = [...rows].sort((a, b) => Number(a[metric] == null) - Number(b[metric] == null) || (b[metric] ?? 0) - (a[metric] ?? 0));
  const top = Math.max(...rows.map((r) => Math.abs(r[metric] ?? 0)), 0) || 1;
  const cls = "grid w-full grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-3.5 text-left outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-ring md:grid-cols-[44px_minmax(0,15.5rem)_minmax(64px,1fr)_auto_20px] md:gap-y-0 md:py-4";
  return (
    <ol className={cn("divide-y divide-line", bare ? "-mb-3" : "card-surface rounded-2xl px-4 md:px-5")}>
      {sorted.map((r) => {
        const v = r[metric];
        const inner = (
          <>
            <IgAvatar src={r.picture} name={r.username} className="row-span-2 size-9 md:row-span-1 md:size-11" />
            <span className="col-start-2 row-start-1 min-w-0">
              <span className="flex items-baseline gap-2"><span className="truncate text-lead font-medium text-ink">{r.username}</span>{r.own && <span className="shrink-0 text-ui text-muted-foreground md:hidden">{mark}</span>}</span>
              <span className="hidden text-ui text-muted-foreground md:block">{r.own ? mark : about(r)}</span>
            </span>
            <span aria-hidden className="col-span-2 col-start-2 row-start-2 h-2 overflow-hidden rounded-full bg-soft md:col-span-1 md:col-start-3 md:row-start-1">
              <span className={cn("block h-full rounded-full transition-[width] duration-300 ease-(--ease-out)", (v ?? 0) < 0 ? "bg-down/45" : r.own ? "bg-brand" : "bg-faint/60")} style={{ width: v ? `${Math.max(2, (Math.abs(v) / top) * 100)}%` : 0 }} />
            </span>
            <span className={cn("col-start-3 row-start-1 min-w-14 text-right text-body tnum md:col-start-4", v == null ? "text-muted-foreground" : "font-semibold text-ink")}>{v == null ? "–" : show(v)}</span>
            {(r.own ? ownHref : onOpen) && <ChevronRight className="hidden size-5 text-muted-foreground md:block" aria-hidden />}
          </>
        );
        return (
          <motion.li key={r.username} layout="position">
            {r.own && ownHref ? <Link href={ownHref} className={cls}>{inner}</Link>
              : !r.own && onOpen ? <button type="button" className={cls} onClick={() => onOpen(r.username)}>{inner}</button>
              : <div className={cls}>{inner}</div>}
          </motion.li>
        );
      })}
    </ol>
  );
}
