"use client";
/* A small month to tap a day in: the month on phones and tablets, and the day picker of a move. Dots say what is planned. */
import { dayName, istDay } from "@/lib/format";
import type { Festival, PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { daysFrom, DOT, monthStart, plusDays, standOf, weekdayOf } from "./words";

export function MiniMonth({ month, value, items, fests, future, onPick }: { month: string; value?: string; items: PlanItem[]; fests: Festival[]; future?: boolean; onPick: (day: string) => void }) {
  const first = monthStart(month), days = daysFrom(first, plusDays(monthStart(month, 1), -1)), today = istDay();
  /** Arrow keys walk through the days. */
  const walk = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[e.key], at = days.indexOf((e.target as HTMLElement).dataset.pick || "");
    if (!by || at < 0) return;
    e.preventDefault();
    e.currentTarget.querySelector<HTMLElement>(`[data-pick="${days[at + by]}"]:enabled`)?.focus();
  };
  return (
    <div role="group" aria-label="Pick a day" onKeyDown={walk}>
      <div aria-hidden className="grid grid-cols-7 pb-1 text-center text-caption text-muted-foreground">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}</div>
      <div className="grid grid-cols-7">
        {days.map((day, i) => {
          const posts = items.filter((x) => x.date === day), on = day === value, now = day === today, fest = fests.find((f) => f.date === day);
          return (
            <button key={day} type="button" data-pick={day} disabled={future && day < today} aria-pressed={on} aria-current={now ? "date" : undefined} onClick={() => onPick(day)}
              aria-label={[dayName(day), now && "today", posts.length && `${posts.length} ${posts.length === 1 ? "post" : "posts"}`, fest?.name].filter(Boolean).join(", ")}
              style={i ? undefined : { gridColumnStart: weekdayOf(first) + 1 }}
              className="group flex h-13 flex-col items-center justify-center gap-1 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40">
              <span className={cn("grid size-8 place-items-center rounded-full text-body tnum transition-colors", on ? "bg-brand font-semibold text-white" : now ? "font-semibold text-brand ring-[1.5px] ring-brand" : "text-ink group-enabled:group-hover:bg-soft", fest && !on && !now && "bg-brand-soft font-medium text-brand-ink")}>{+day.slice(8)}</span>
              <span className="flex h-1.5 gap-0.5">{posts.slice(0, 3).map((x) => <span key={x.id} className={cn("size-1.5 rounded-full", DOT[standOf(x).tone])} />)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
