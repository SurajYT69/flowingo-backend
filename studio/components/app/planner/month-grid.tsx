"use client";
/* Laptop: a whole month. On phones and tablets the month is small and the chosen day stands below it (mini-month.tsx), because seven columns cut every title. */
import { Plus } from "lucide-react";
import { btn } from "@/components/ui/kit";
import { Thumb } from "@/components/ui/thumb";
import { clock, dayName, istDay } from "@/lib/format";
import type { Festival, PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { useActs, Whose } from "./context";
import { DROP, grab, useDrop, useIsHeld } from "./drag";
import { byTime, DOT, lineOf, nameOf, standOf } from "./words";

const ring = "outline-none focus-visible:ring-2 focus-visible:ring-ring";
const FIT = 3; // posts per day, the rest is one tap away
type Plan = (day: string, occasion?: string) => void;

function Entry({ x, tight, onOpen }: { x: PlanItem; tight: boolean; onOpen: (x: PlanItem) => void }) {
  const s = standOf(x), acts = useActs(), held = useIsHeld(x.id), at = clock(x.time_ist);
  return (
    <button type="button" onClick={() => onOpen(x)} onDragStart={(e) => e.preventDefault()} onPointerDown={acts ? (e) => grab(e, x, acts.onDrop, acts.onStep) : undefined}
      className={cn("flex min-h-11 w-full select-none items-start gap-2 rounded-lg p-1.5 text-left transition-[background-color,opacity] hover:bg-soft", ring, acts && x.status !== "posted" && "cursor-grab", x.status === "skipped" && "opacity-60", held && "opacity-35")}>
      <Thumb src={x.picture} kind={x.format} className={cn("rounded-md [&_svg]:size-4", tight ? "w-6" : "w-7")} />
      <span className="min-w-0 flex-1">
        <span className={cn("text-caption font-medium text-ink [overflow-wrap:anywhere]", tight ? "line-clamp-1" : "line-clamp-2")}>{nameOf(x)}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-micro text-muted-foreground"><span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", DOT[s.tone])} /><span className={cn("min-w-0", tight && "truncate")}><span className="sr-only">{lineOf(x)}, </span>{x.status === "in_review" ? s.short : s.word}{at && !tight && <span aria-hidden className="max-[1500px]:hidden">, {at}</span>}</span></span>
        <Whose x={x} className="mt-0.5 text-micro" />
      </span>
    </button>
  );
}

function Day({ day, here, now, posts, fests, onOpen, onPlan, onDay }: { day: string; here: boolean; now: boolean; posts: PlanItem[]; fests: Festival[]; onOpen: (x: PlanItem) => void; onPlan?: Plan; onDay: (day: string) => void }) {
  const drop = useDrop(day), more = posts.length - FIT;
  return (
    <li data-day={day} aria-current={now ? "date" : undefined} className={cn("min-h-34 min-w-0 border-b border-r border-line p-1.5 transition-[background-color,box-shadow,opacity] duration-150", !here && "bg-soft/50", DROP[drop])}>
      <div className="flex h-11 items-center justify-between pl-1.5">
        <h2 className={cn("text-ui font-medium tracking-normal tnum", now ? "grid size-7 -translate-x-1 place-items-center rounded-full bg-brand text-white" : here ? "text-ink" : "text-muted-foreground")}>{+day.slice(8)}<span className="sr-only"> {dayName(day).split(" ")[2]}{now && ", today"}</span></h2>
        {onPlan && <button type="button" aria-label={`Plan a post for ${dayName(day)}`} onClick={() => onPlan(day)} className={cn(btn.icon, "text-faint")}><Plus /></button>}
      </div>
      <div className="space-y-1">
        {fests.map((f) => {
          const cls = "block w-full rounded-lg px-1.5 py-1 text-left text-caption font-medium text-brand-ink";
          return onPlan ? <button key={f.name} type="button" onClick={() => onPlan(day, f.name)} className={cn(cls, "min-h-11 transition-colors hover:bg-brand-soft", ring)}>{f.name}<span className="sr-only">, plan a post</span></button> : <p key={f.name} className={cls}>{f.name}</p>;
        })}
        {posts.slice(0, FIT).map((x) => <Entry key={x.id} x={x} tight={posts.length > 2} onOpen={onOpen} />)}
        {more > 0 && <button type="button" onClick={() => onDay(day)} className={cn("min-h-11 w-full rounded-lg px-1.5 text-left text-caption font-medium text-brand-ink transition-colors hover:bg-brand-soft", ring)}>+{more} more<span className="sr-only"> on {dayName(day)}</span></button>}
      </div>
    </li>
  );
}

export function MonthGrid({ days, month, items, fests, onOpen, onPlan, onDay }: { days: string[]; month: string; items: PlanItem[]; fests: Festival[]; onOpen: (x: PlanItem) => void; onPlan?: Plan; onDay: (day: string) => void }) {
  const today = istDay();
  return (
    <div className="overflow-hidden rounded-2xl bg-card shadow-[0_0_0_1px_var(--line),var(--shadow-xs)]">
      <div aria-hidden className="grid grid-cols-7 border-b border-line text-caption text-muted-foreground">{days.slice(0, 7).map((d) => <div key={d} className="px-3 py-2">{dayName(d).slice(0, 3)}</div>)}</div>
      <ol className="-mb-px -mr-px grid grid-cols-7">
        {days.map((day) => <Day key={day} day={day} here={day.slice(0, 7) === month} now={day === today} posts={items.filter((x) => x.date === day).sort(byTime)} fests={fests.filter((f) => f.date === day)} onOpen={onOpen} onPlan={day >= today ? onPlan : undefined} onDay={onDay} />)}
      </ol>
    </div>
  );
}
