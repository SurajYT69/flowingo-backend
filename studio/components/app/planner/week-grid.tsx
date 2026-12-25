"use client";
/* Laptop: the week side by side, every post with its picture. */
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Thumb } from "@/components/ui/thumb";
import { dayName, istDay } from "@/lib/format";
import type { Festival, PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { byTime, lineOf, nameOf, openFestivals, pill, standOf } from "./words";

const ring = "outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** `small`: more than two posts on one day, so the pictures shrink and the day still fits the screen. */
function Tile({ x, small, onOpen }: { x: PlanItem; small: boolean; onOpen: (x: PlanItem) => void }) {
  const s = standOf(x);
  return (
    <button type="button" onClick={() => onOpen(x)} className={cn("group block w-full rounded-xl text-left", ring)}>
      <Thumb src={x.picture} kind={x.format} className={cn("w-full rounded-xl transition-[filter] group-hover:brightness-95", (small || !x.picture) && "aspect-[5/3]")} />
      <span className="mt-2 line-clamp-3 text-ui font-medium text-ink [overflow-wrap:anywhere]">{nameOf(x)}</span>
      <span className="mt-0.5 block text-caption text-muted-foreground">{lineOf(x)}</span>
      <Badge tone={s.tone} className={cn(pill(s.tone), "mt-1.5 px-2 max-[1380px]:text-micro")}>{s.word}</Badge>
    </button>
  );
}

export function WeekGrid({ days, items, fests, onOpen, onPlan }: { days: string[]; items: PlanItem[]; fests: Festival[]; onOpen: (x: PlanItem) => void; onPlan?: (day: string, occasion?: string) => void }) {
  const today = istDay(), bare = openFestivals(fests, items);
  return (
    <ol className="grid grid-cols-7 gap-3">
      {days.map((day) => {
        const [wd, n] = dayName(day).split(" "), now = day === today;
        const posts = items.filter((x) => x.date === day && x.status !== "skipped").sort(byTime);
        const empty = bare.filter((f) => f.date === day);
        return (
          <li key={day} aria-current={now ? "date" : undefined} className={cn("flex min-h-130 min-w-0 flex-col rounded-2xl bg-card p-3", now ? "shadow-[0_0_0_2px_var(--brand)]" : "shadow-[0_0_0_1px_var(--line),var(--shadow-xs)]")}>
            <h2 className="mb-2.5 flex items-baseline justify-between text-ui font-normal tracking-normal">
              <span className={now ? "text-brand" : "text-muted-foreground"}>{wd}</span>
              <span className={cn("text-body font-semibold tnum", now ? "text-brand" : "text-ink")}>{n}<span className="sr-only">{now ? ", today" : ""}</span></span>
            </h2>
            {fests.filter((f) => f.date === day && !empty.includes(f)).map((f) => <p key={f.name} className="mb-2 text-caption font-medium text-brand-ink">{f.name}</p>)}
            <div className="space-y-4">
              {posts.map((x) => <Tile key={x.id} x={x} small={posts.length > 2} onOpen={onOpen} />)}
              {empty.map((f) => {
                const inner = <><span className="block text-ui font-medium text-ink">{f.name}</span><span className="mt-0.5 block text-ui text-muted-foreground">Nothing planned</span>{onPlan && <span className="mt-2 block text-ui font-medium text-brand">Plan a post</span>}</>;
                const box = "block w-full rounded-xl border-[1.5px] border-dashed border-line-strong px-2 py-3.5 text-center";
                return onPlan ? <button key={f.name} type="button" onClick={() => onPlan(day, f.name)} className={cn(box, "transition-colors hover:bg-soft", ring)}>{inner}</button> : <div key={f.name} className={box}>{inner}</div>;
              })}
            </div>
            {onPlan && day >= today && !empty.length && (
              // Quiet on purpose. With posts above it only shows on hover: New post does the same.
              <button type="button" onClick={() => onPlan(day)} className={cn("mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl text-ui text-muted-foreground transition-[background-color,opacity] hover:bg-soft hover:text-ink", ring, posts.length > 0 && "opacity-0 hover:opacity-100 focus-visible:opacity-100")}>
                <Plus aria-hidden className="size-4.5" />Plan<span className="sr-only"> a post for {dayName(day)}</span>
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
