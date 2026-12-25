"use client";
// One bar split between your account (cobalt) and the accounts you follow (greys), with the numbers under it. Also part of the monthly report.
import type { Voice, VoiceKey } from "@/lib/clients";
import { compact } from "@/lib/format";
import { cn } from "@/lib/utils";

const GREY = ["bg-faint/75", "bg-faint/50", "bg-faint/35", "bg-faint/20"];
const UNIT: Record<VoiceKey, [string, string]> = { interactions: ["like or comment", "likes and comments"], posts: ["post", "posts"], views: ["reel view", "reel views"] };

export function VoiceBar({ data, by = "interactions" }: { data: Voice; by?: VoiceKey }) {
  const key = `${by}_share` as const, chg = `${by}_change` as const;
  const rows = [...data.accounts].sort((a, b) => b[by] - a[by]);
  if (!rows.some((r) => r[key] != null)) return <p className="text-body text-muted-foreground">Nobody posted in these days</p>;
  const others = rows.filter((r) => !r.own);
  const tone = (r: (typeof rows)[number]) => (r.own ? "bg-brand" : GREY[Math.min(others.indexOf(r), GREY.length - 1)]);
  return (
    <div>
      <div aria-hidden className="flex h-3 gap-0.5 overflow-hidden rounded-full">
        {rows.filter((r) => (r[key] || 0) > 0).map((r) => <span key={r.username} className={cn("h-full min-w-1 basis-0 transition-[flex-grow] duration-300 ease-(--ease-out)", tone(r))} style={{ flexGrow: r[key] || 0 }} />)}
      </div>
      <ul className="mt-3 divide-y divide-line">
        {rows.map((r) => (
          <li key={r.username} className="grid grid-cols-[10px_minmax(0,1fr)_auto] items-baseline gap-x-3 py-2.5">
            <span aria-hidden className={cn("size-2.5 rounded-full", tone(r))} />
            <span className="min-w-0"><span className={cn("block truncate text-body text-ink", r.own && "font-medium")}>{r.username}</span><span className="block text-ui text-muted-foreground tnum">{compact(r[by])} {UNIT[by][r[by] === 1 ? 0 : 1]}</span></span>
            <span className="text-right tnum">
              <span className="block text-body font-medium text-ink">{r.at_least && (r[key] || 0) > 0 && <span className="font-normal text-muted-foreground">over </span>}{r[key] ?? "–"}{r[key] != null && "%"}</span>
              {!!r[chg] && <span className={cn("block text-ui", r.own ? (r[chg]! > 0 ? "text-up" : "text-down") : "text-muted-foreground")}>{Math.abs(r[chg]!)} {Math.abs(r[chg]!) === 1 ? "point" : "points"} {r[chg]! > 0 ? "more" : "less"}</span>}
            </span>
          </li>
        ))}
      </ul>
      {data.notes.map((t) => <p key={t} className="mt-2 text-ui text-muted-foreground">{t.replace(/@([\w.]*\w)/g, "$1").replace("tracking began", "you added them")}</p>)}
    </div>
  );
}
