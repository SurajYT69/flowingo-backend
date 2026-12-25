"use client";
/* The answer comes first: did more people see you? One sentence, one number, and the days with the posts under them.
   Touch a day (or use the arrow keys) and the number becomes that day. */
import { useState } from "react";
import { TimeChart } from "@/components/charts/time-chart";
import { compact, dayName } from "@/lib/format";
import { story } from "@/lib/story";
import type { Post } from "@/lib/v2";
import { cn } from "@/lib/utils";
import type { PeriodPosts, Results } from "./data";
import { useWide } from "./media";

export const firstWords = (p: { caption?: string; kind: string }) => p.caption?.trim().split("\n")[0].trim() || `${p.kind.charAt(0).toUpperCase() + p.kind.slice(1)} without a caption`;

export function Answer({ r, posts, waiting, compare, onOpen }: { r: Results; posts?: PeriodPosts; waiting: boolean; compare: boolean; onOpen: (p: Post) => void }) {
  const wide = useWide();
  const [at, setAt] = useState<number | null>(null);
  const day = at == null ? undefined : r.chart[at], people = r.unit === "people";
  const s = story({ value: r.value, previous: compare ? r.before : null, unit: r.unit, than: r.than });
  const pins = posts?.pins || [], shown = pins.filter((p) => r.chart.some((d) => d.date.slice(0, 10) === p.date.slice(0, 10)));
  if (!s) return null;

  const that = day ? shown.filter((p) => p.date.slice(0, 10) === day.date.slice(0, 10)) : [];
  const unit = day?.value === 1 ? (people ? "person" : "view") : people ? "people" : "views";
  const open = (id: string) => { const p = posts?.posts.find((x) => x.id === id), url = pins.find((x) => x.id === id)?.url; if (p) onOpen(p); else if (url) window.open(url, "_blank", "noopener"); };
  return (
    <section className="cobalt-hero flex min-w-0 flex-col rounded-2xl p-5 pb-3.5 md:p-6">
      <h2 className="text-title font-semibold tracking-[-0.02em] text-white">{day ? dayName(day.date, true) : s.title}</h2>
      <p className="mt-1 text-h1 font-semibold tracking-[-0.035em] text-white tnum">{day ? (day.value == null ? "No number" : `${compact(day.value)} ${unit}`) : s.big}</p>
      {/* One line in both states, so nothing jumps while a finger moves over the days. */}
      <p className={cn("text-ui text-white/82 first-letter:uppercase empty:hidden", day && "truncate")}>
        {day ? (that.length > 1 ? `You posted ${that.length} times` : that.length ? `You posted “${firstWords({ caption: that[0].label, kind: that[0].kind || "post" })}”` : "No post on this day")
          : compare && <>{s.change && <span className={cn("font-medium", s.dir === "up" ? "text-[#9FF0CB]" : "text-[#FFC9C9]")}>{s.change} </span>}{s.dir == null ? r.noCompare ?? s.rest : s.rest}</>}
      </p>
      {r.note && <p className={cn("mt-0.5 text-caption text-white/82", day && "invisible")}>{r.note}</p>}
      <div className="mt-auto pt-3.5 md:pt-6">
        <TimeChart bare tone="hero" height={wide ? 176 : 78} pinWidth={wide ? 32 : 20} data={r.chart} pins={shown} label={people ? "People reached" : "Views"} onScrub={setAt} onPin={open} />
        {waiting && <div className="h-[62px] md:h-[77px]" />}
        {shown.length > 0 && <p className="mt-1.5 text-caption text-white/82">{shown.length === 1 ? "The" : "Each"} {shown.some((p) => p.thumb) ? "picture" : "mark"} is a post on the day it went out</p>}
      </div>
    </section>
  );
}
