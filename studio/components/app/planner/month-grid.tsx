"use client";
/* Laptop: a whole month. On phones and tablets the month is a list (day-list.tsx), because seven columns cut every title. */
import { Plus } from "lucide-react";
import { Thumb } from "@/components/ui/thumb";
import { btn } from "@/components/ui/kit";
import { dayName, istDay } from "@/lib/format";
import type { Festival, PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { byTime, lineOf, nameOf, standOf } from "./words";

const ring = "outline-none focus-visible:ring-2 focus-visible:ring-ring";
const DOT = { neutral: "bg-line-strong", muted: "bg-line-strong", warn: "bg-warn", bad: "bg-bad", brand: "bg-brand", good: "bg-good", dark: "bg-ink", outline: "bg-line-strong" };
const FIT = 3; // posts per day that fit without making the row twice as high

export function MonthGrid({ days, month, items, fests, onOpen, onPlan, onDay }: { days: string[]; month: string; items: PlanItem[]; fests: Festival[]; onOpen: (x: PlanItem) => void; onPlan?: (day: string, occasion?: string) => void; onDay: (day: string) => void }) {
  const today = istDay();
  return (
    <div className="overflow-hidden rounded-2xl bg-card shadow-[0_0_0_1px_var(--line),var(--shadow-xs)]">
      <div aria-hidden className="grid grid-cols-7 border-b border-line text-caption text-muted-foreground">{days.slice(0, 7).map((d) => <div key={d} className="px-3 py-2">{dayName(d).slice(0, 3)}</div>)}</div>
      <ol className="-mb-px -mr-px grid grid-cols-7">
        {days.map((day) => {
          const here = day.slice(0, 7) === month, now = day === today, posts = items.filter((x) => x.date === day).sort(byTime);
          const fit = posts.length > FIT ? FIT - 1 : FIT;
          return (
            <li key={day} aria-current={now ? "date" : undefined} className={cn("min-h-34 min-w-0 border-b border-r border-line p-1.5", !here && "bg-soft/50")}>
              <div className="flex h-11 items-center justify-between pl-1.5">
                <h2 className={cn("text-ui font-medium tracking-normal tnum", now ? "grid size-7 -translate-x-1 place-items-center rounded-full bg-brand text-white" : here ? "text-ink" : "text-muted-foreground")}>{+day.slice(8)}<span className="sr-only"> {dayName(day).split(" ")[2]}{now && ", today"}</span></h2>
                {onPlan && day >= today && <button type="button" aria-label={`Plan a post for ${dayName(day)}`} onClick={() => onPlan(day)} className={cn(btn.icon, "text-faint")}><Plus /></button>}
              </div>
              <div className="space-y-1">
                {fests.filter((f) => f.date === day).map((f) => {
                  const cls = "block w-full rounded-lg px-1.5 py-1 text-left text-caption font-medium text-brand-ink";
                  return onPlan && day >= today ? <button key={f.name} type="button" onClick={() => onPlan(day, f.name)} className={cn(cls, "min-h-11 transition-colors hover:bg-brand-soft", ring)}>{f.name}<span className="sr-only">, plan a post</span></button> : <p key={f.name} className={cls}>{f.name}</p>;
                })}
                {posts.slice(0, fit).map((x) => {
                  const s = standOf(x);
                  return (
                    <button key={x.id} type="button" onClick={() => onOpen(x)} className={cn("flex min-h-11 w-full items-start gap-2 rounded-lg p-1.5 text-left transition-colors hover:bg-soft", ring, x.status === "skipped" && "opacity-60")}>
                      <Thumb src={x.picture} kind={x.format} className="w-7 rounded-md [&_svg]:size-4" />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-caption font-medium text-ink [overflow-wrap:anywhere]">{nameOf(x)}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-micro text-muted-foreground"><span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", DOT[s.tone])} />{s.word}<span className="sr-only">, {lineOf(x)}</span></span>
                      </span>
                    </button>
                  );
                })}
                {posts.length > fit && <button type="button" onClick={() => onDay(day)} className={cn("min-h-11 w-full rounded-lg px-1.5 text-left text-caption font-medium text-brand-ink transition-colors hover:bg-brand-soft", ring)}>{posts.length - fit} more<span className="sr-only"> on {dayName(day)}, see the week</span></button>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
