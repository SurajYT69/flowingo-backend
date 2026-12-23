"use client";
// One bar split between the workspace's account (cobalt) and the accounts it tracks (greys), with the numbers under it.
import { motion } from "motion/react";
import type { Voice, VoiceKey } from "@/lib/clients";
import { compact } from "@/lib/format";
import { cn } from "@/lib/utils";

const GREY = ["bg-ink/45", "bg-ink/30", "bg-ink/20", "bg-ink/12"];
const UNIT: Record<VoiceKey, [string, string]> = { interactions: ["like or comment", "likes and comments"], posts: ["post", "posts"], views: ["reel view", "reel views"] };

export function VoiceBar({ data, by = "interactions" }: { data: Voice; by?: VoiceKey }) {
  const key = `${by}_share` as const, chg = `${by}_change` as const;
  const rows = [...data.accounts].sort((a, b) => b[by] - a[by]);
  if (!rows.some((r) => r[key] != null)) return <p className="text-ui text-muted-foreground">Nobody posted in these days</p>;
  let n = 0;
  const tone = new Map(rows.map((r) => [r.username, r.own ? "bg-brand bg-(image:--cobalt-bar)" : GREY[Math.min(n++, GREY.length - 1)]]));
  return (
    <div>
      <div aria-hidden className="flex h-3 gap-0.5 overflow-hidden rounded-full">
        {rows.filter((r) => (r[key] || 0) > 0).map((r) => (
          <motion.span key={r.username} className={cn("h-full min-w-1", tone.get(r.username))} initial={false} animate={{ flexGrow: r[key] || 0 }} style={{ flexBasis: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} />
        ))}
      </div>
      <ul className="mt-3 divide-y divide-line">
        {rows.map((r) => (
          <li key={r.username} className="grid grid-cols-[8px_minmax(0,1fr)_auto_64px] items-center gap-3 py-2 text-ui">
            <span aria-hidden className={cn("size-2 rounded-full", tone.get(r.username))} />
            <span className={cn("truncate", r.own ? "font-medium text-ink" : "text-ink-2")}>@{r.username}</span>
            <span className="text-caption text-muted-foreground tnum">{compact(r[by])} {UNIT[by][r[by] === 1 ? 0 : 1]}</span>
            <span className="text-right font-medium text-ink tnum">
              {r.at_least && (r[key] || 0) > 0 && <span className="text-caption font-normal text-muted-foreground">over </span>}{r[key] ?? "–"}{r[key] != null && "%"}
              {!!r[chg] && <span className={cn("block text-micro font-normal", r.own ? (r[chg]! > 0 ? "text-up" : "text-down") : "text-muted-foreground")}>{r[chg]! > 0 ? "+" : "−"}{Math.abs(r[chg]!)} pt</span>}
            </span>
          </li>
        ))}
      </ul>
      {data.notes.map((t) => <p key={t} className="mt-2 text-caption text-muted-foreground">{t}</p>)}
    </div>
  );
}
